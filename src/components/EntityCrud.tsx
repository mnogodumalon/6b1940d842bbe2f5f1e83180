/**
 * EntityCrud — pre-generated CRUD + overlay plumbing for the dashboard.
 * Compose it; NEVER re-roll dialog state, submit handlers, an overlay stack
 * or a RecordOverlayHost in the page — this file owns all of it.
 *
 * API at a glance:
 *   const data = useDashboardData();
 *   const crud = useEntityCrud(data, {
 *     // optional — the ONE semantic slot on the overlay: the record's next
 *     // workflow step. Return undefined for types without one.
 *     footer: (top) => top.type === 'instrumente'
 *       ? { label: …, onClick: () => … }
 *       : undefined,
 *   });
 *
 *   `top.type` is the SAME camelCase key as `crud.<entity>` — one spelling
 *   per entity, everywhere in this API.
 *   …
 *   crud.instrumente.openCreate({ …defaults })   // create dialog, prefilled — defaults are
 *                                       // shape-tolerant: bare lookup keys / record ids are fine
 *   crud.instrumente.openEdit(record)            // edit dialog (recordId + defaults wired)
 *   crud.instrumente.openDetail(record)          // record overlay — pass the RAW record,
 *                                       // enrichment is resolved inside
 *   crud.overlay                         // RecordOverlayStack<OverlayItem> for drills:
 *                                       // push / pop / replace / close
 *   crud.enriched.instrumente              // the display-ready array for EVERY entity —
 *                                       // Enriched* where relations exist, the raw array
 *                                       // otherwise. Reuse these; never call enrich*()
 *                                       // in the page, and never guess which entity has
 *                                       // one: they all do.
 *   {crud.surfaces}                      // render ONCE at the end of the page JSX:
 *                                       // all entity dialogs + the overlay host
 *
 * Built in (do NOT re-implement): optimistic update + Rückgängig counter-write
 * on edit, fetchAll-on-error, edit-from-overlay, and per-entity overlay bodies
 * (RecordHeader + <{Entity}Details> with every relation reachable and the
 * contextual "+" prefilled; list-field back-references additionally get a
 * "choose existing" picker that links an EXISTING record — built in, do not
 * re-roll). Drag writes (onEventDrop/onCardMove) stay YOURS:
 * optimistic setter first, PATCH in background, undoToast with counter-write.
 *
 * Overlay content per entity (the host renders these — you never compose
 * Details blocks yourself):
 *   instrumente: instrument_name, mindestalter, dauer_minuten  ·  ← lehrkraefte (list + contextual + + choose existing) · ← probestunden_buchen (list + contextual +)
 *   lehrkraefte: lehrkraft_vorname, lehrkraft_nachname, lehrkraft_email, lehrkraft_telefon, unterrichtete_instrumente, aktiv  ·  → instrumente · ← probestundenzeiten (list + contextual +) · ← probestunden_buchen (list + contextual +)
 *   probestundenzeiten: lehrkraft, wochentag, beginn, ende  ·  → lehrkraefte
 *   ferien_und_feiertage: bezeichnung, startdatum, enddatum
 *   probestunden_buchen: instrument, lehrkraft, termin, schueler_vorname, schueler_nachname, geburtsdatum, vorkenntnisse, bisher_gespielt, …  ·  → instrumente · → lehrkraefte
 */
import { useState, useMemo, type ReactNode } from 'react';
import type { Instrumente, Lehrkraefte, Probestundenzeiten, FerienUndFeiertage, ProbestundenBuchen } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { LivingAppsService, createRecordUrl, extractRecordIds } from '@/services/livingAppsService';
import { enrichLehrkraefte, enrichProbestundenzeiten, enrichProbestundenBuchen } from '@/lib/enrich';
import type { EnrichedLehrkraefte, EnrichedProbestundenzeiten, EnrichedProbestundenBuchen } from '@/types/enriched';
import { useDashboardData } from '@/hooks/useDashboardData';
import {
  useRecordOverlayStack, RecordOverlayHost, RecordHeader,
  type RecordOverlayStack,
} from '@/components/widgets/RecordView';
import { InstrumenteDialog, type InstrumenteDialogDefaults } from '@/components/dialogs/InstrumenteDialog';
import { InstrumenteDetails } from '@/components/details/InstrumenteDetails';
import { LehrkraefteDialog, type LehrkraefteDialogDefaults } from '@/components/dialogs/LehrkraefteDialog';
import { LehrkraefteDetails } from '@/components/details/LehrkraefteDetails';
import { ProbestundenzeitenDialog, type ProbestundenzeitenDialogDefaults } from '@/components/dialogs/ProbestundenzeitenDialog';
import { ProbestundenzeitenDetails } from '@/components/details/ProbestundenzeitenDetails';
import { FerienUndFeiertageDialog, type FerienUndFeiertageDialogDefaults } from '@/components/dialogs/FerienUndFeiertageDialog';
import { FerienUndFeiertageDetails } from '@/components/details/FerienUndFeiertageDetails';
import { ProbestundenBuchenDialog, type ProbestundenBuchenDialogDefaults } from '@/components/dialogs/ProbestundenBuchenDialog';
import { ProbestundenBuchenDetails } from '@/components/details/ProbestundenBuchenDetails';
import { PickExistingDialog } from '@/components/PickExistingDialog';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import { t, appLabel } from '@/i18n';
import { undoToast } from '@/lib/polish';
import { usePermissions } from '@/lib/permissions';
import { toast } from 'sonner';
import { syncDoorsAfterWrite } from '@/lib/publicDoors';
import { displayNameOf, displayPart } from '@/lib/journey/rules';
import { formatDate } from '@/lib/formatters';

// The overlay union — one branch per entity, `record` typed the way the data
// flows: Enriched* where enrichment exists, the raw record type otherwise.
// The host resolves enrichment itself; pages pass raw records everywhere.
export type OverlayItem =
  | { type: 'instrumente'; record: Instrumente }
  | { type: 'lehrkraefte'; record: EnrichedLehrkraefte }
  | { type: 'probestundenzeiten'; record: EnrichedProbestundenzeiten }
  | { type: 'ferienUndFeiertage'; record: FerienUndFeiertage }
  | { type: 'probestundenBuchen'; record: EnrichedProbestundenBuchen };

/** The useDashboardData() return — pass it in, never re-fetch inside. */
export type EntityCrudData = ReturnType<typeof useDashboardData>;

export interface EntityCrudOptions {
  /** Per-type overlay footer — the record's next workflow step. */
  /** The action may return a sentence — the reason the step was NOT taken; the overlay shows it under the button. */
  footer?: (top: OverlayItem) => ReactNode | { label: ReactNode; onClick: () => void | string | Promise<void | string> } | undefined;
  placement?: 'side' | 'center';
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export interface EntityCrudApi<TRecord, TDefaults> {
  /** Open the create dialog, optionally prefilled (shape-tolerant defaults). */
  openCreate: (defaults?: TDefaults) => void;
  /** Open the edit dialog for a record (recordId + defaults are wired). */
  openEdit: (record: TRecord) => void;
  /** Open the record overlay (raw record is fine — enrichment resolved inside). */
  openDetail: (record: TRecord) => void;
  /** May the signed-in user create/change records of this list? (the
   *  platform's rights — show a „+ Neu“ only when true; openCreate/openEdit
   *  refuse with a notice otherwise). */
  canWrite: boolean;
}

export interface EntityCrud {
  /** The overlay stack for drills: push / pop / replace / close. */
  overlay: RecordOverlayStack<OverlayItem>;
  /** Render ONCE at the end of the page JSX — all dialogs + the overlay host. */
  surfaces: ReactNode;
  instrumente: EntityCrudApi<Instrumente, InstrumenteDialogDefaults>;
  lehrkraefte: EntityCrudApi<Lehrkraefte, LehrkraefteDialogDefaults>;
  probestundenzeiten: EntityCrudApi<Probestundenzeiten, ProbestundenzeitenDialogDefaults>;
  ferienUndFeiertage: EntityCrudApi<FerienUndFeiertage, FerienUndFeiertageDialogDefaults>;
  probestundenBuchen: EntityCrudApi<ProbestundenBuchen, ProbestundenBuchenDialogDefaults>;
  /** The display-ready array per entity: Enriched* where an enrich function
   *  exists, the raw array otherwise. One key per entity so no page has to
   *  know which is which. Reuse these; never re-enrich in the page. */
  enriched: { instrumente: Instrumente[]; lehrkraefte: EnrichedLehrkraefte[]; probestundenzeiten: EnrichedProbestundenzeiten[]; ferienUndFeiertage: FerienUndFeiertage[]; probestundenBuchen: EnrichedProbestundenBuchen[] };
}

export function useEntityCrud(data: EntityCrudData, options?: EntityCrudOptions): EntityCrud {
  const overlay = useRecordOverlayStack<OverlayItem>();
  // the platform's rights of the signed-in user (lib/permissions.ts) — unknown = allowed
  const perms = usePermissions();
  const refuse = () => { toast.error(t('perm_denied_title'), { description: t('perm_denied_desc') }); };
  const [instrumenteDialog, setInstrumenteDialog] = useState<{ defaults?: InstrumenteDialogDefaults; editing?: Instrumente } | null>(null);
  const [lehrkraefteDialog, setLehrkraefteDialog] = useState<{ defaults?: LehrkraefteDialogDefaults; editing?: Lehrkraefte } | null>(null);
  const [probestundenzeitenDialog, setProbestundenzeitenDialog] = useState<{ defaults?: ProbestundenzeitenDialogDefaults; editing?: Probestundenzeiten } | null>(null);
  const [ferienUndFeiertageDialog, setFerienUndFeiertageDialog] = useState<{ defaults?: FerienUndFeiertageDialogDefaults; editing?: FerienUndFeiertage } | null>(null);
  const [probestundenBuchenDialog, setProbestundenBuchenDialog] = useState<{ defaults?: ProbestundenBuchenDialogDefaults; editing?: ProbestundenBuchen } | null>(null);
  // „Vorhandene wählen" für den Listenfeld-Rückbezug lehrkraefte.unterrichtete_instrumente → instrumente: hält die Hub-record_id.
  const [pickInstrumenteLehrkraefte, setPickInstrumenteLehrkraefte] = useState<string | null>(null);
  const enrichedLehrkraefte = useMemo(() => enrichLehrkraefte(data.lehrkraefte, { instrumenteMap: data.instrumenteMap }), [data.lehrkraefte, data.instrumenteMap]);
  const enrichedProbestundenzeiten = useMemo(() => enrichProbestundenzeiten(data.probestundenzeiten, { lehrkraefteMap: data.lehrkraefteMap }), [data.probestundenzeiten, data.lehrkraefteMap]);
  const enrichedProbestundenBuchen = useMemo(() => enrichProbestundenBuchen(data.probestundenBuchen, { instrumenteMap: data.instrumenteMap, lehrkraefteMap: data.lehrkraefteMap }), [data.probestundenBuchen, data.instrumenteMap, data.lehrkraefteMap]);

  function detailInstrumente(record: Instrumente, push = false) {
    const item: OverlayItem = { type: 'instrumente', record };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitInstrumente(fields: Instrumente['fields']) {
    const editing = instrumenteDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setInstrumente(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateInstrumenteEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('instrumente')} — ${t('crud_updated')}`, async () => {
        data.setInstrumente(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateInstrumenteEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('instrumente', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createInstrumenteEntry(fields);
      undoToast(`${appLabel('instrumente')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('instrumente', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  // Link an EXISTING Lehrkraefte to the Instrumente hub: append the hub URL to the
  // source's list field. Optimistic setter first, PATCH, undoToast counter-write.
  async function linkInstrumenteLehrkraefte(sourceId: string) {
    const hub = pickInstrumenteLehrkraefte;
    const src = data.lehrkraefte.find(r => r.record_id === sourceId);
    if (!hub || !src) return;
    const ids = extractRecordIds(src.fields.unterrichtete_instrumente);
    if (ids.includes(hub)) return;
    const next = [...ids, hub].map(id => createRecordUrl(APP_IDS.INSTRUMENTE, id));
    data.setLehrkraefte(list => list.map(r => (r.record_id === sourceId ? { ...r, fields: { ...r.fields, unterrichtete_instrumente: next } } : r)));
    try {
      await LivingAppsService.updateLehrkraefteEntry(sourceId, { unterrichtete_instrumente: next });
    } catch (err) {
      data.fetchAll();
      throw err;
    }
    undoToast(`${appLabel('lehrkraefte')} — ${t('pick_linked')}`, async () => {
      data.setLehrkraefte(list => list.map(r => (r.record_id === sourceId ? src : r)));
      try { await LivingAppsService.updateLehrkraefteEntry(sourceId, { unterrichtete_instrumente: src.fields.unterrichtete_instrumente }); } catch { data.fetchAll(); }
    });
  }

  function detailLehrkraefte(record: Lehrkraefte, push = false) {
    const rec = enrichedLehrkraefte.find(r => r.record_id === record.record_id);
    if (!rec) return;
    const item: OverlayItem = { type: 'lehrkraefte', record: rec };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitLehrkraefte(fields: Lehrkraefte['fields']) {
    const editing = lehrkraefteDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setLehrkraefte(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateLehrkraefteEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('lehrkraefte')} — ${t('crud_updated')}`, async () => {
        data.setLehrkraefte(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateLehrkraefteEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('lehrkraefte', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createLehrkraefteEntry(fields);
      undoToast(`${appLabel('lehrkraefte')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('lehrkraefte', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  function detailProbestundenzeiten(record: Probestundenzeiten, push = false) {
    const rec = enrichedProbestundenzeiten.find(r => r.record_id === record.record_id);
    if (!rec) return;
    const item: OverlayItem = { type: 'probestundenzeiten', record: rec };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitProbestundenzeiten(fields: Probestundenzeiten['fields']) {
    const editing = probestundenzeitenDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setProbestundenzeiten(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateProbestundenzeitenEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('probestundenzeiten')} — ${t('crud_updated')}`, async () => {
        data.setProbestundenzeiten(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateProbestundenzeitenEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('probestundenzeiten', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createProbestundenzeitenEntry(fields);
      undoToast(`${appLabel('probestundenzeiten')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('probestundenzeiten', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  function detailFerienUndFeiertage(record: FerienUndFeiertage, push = false) {
    const item: OverlayItem = { type: 'ferienUndFeiertage', record };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitFerienUndFeiertage(fields: FerienUndFeiertage['fields']) {
    const editing = ferienUndFeiertageDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setFerienUndFeiertage(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateFerienUndFeiertageEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('ferien_und_feiertage')} — ${t('crud_updated')}`, async () => {
        data.setFerienUndFeiertage(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateFerienUndFeiertageEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('ferien_und_feiertage', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createFerienUndFeiertageEntry(fields);
      undoToast(`${appLabel('ferien_und_feiertage')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('ferien_und_feiertage', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  function detailProbestundenBuchen(record: ProbestundenBuchen, push = false) {
    const rec = enrichedProbestundenBuchen.find(r => r.record_id === record.record_id);
    if (!rec) return;
    const item: OverlayItem = { type: 'probestundenBuchen', record: rec };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitProbestundenBuchen(fields: ProbestundenBuchen['fields']) {
    const editing = probestundenBuchenDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setProbestundenBuchen(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateProbestundenBuchenEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('probestunden_buchen')} — ${t('crud_updated')}`, async () => {
        data.setProbestundenBuchen(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateProbestundenBuchenEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('probestunden_buchen', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createProbestundenBuchenEntry(fields);
      undoToast(`${appLabel('probestunden_buchen')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('probestunden_buchen', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  const surfaces = (
    <>
      <InstrumenteDialog
        open={instrumenteDialog !== null}
        onClose={() => setInstrumenteDialog(null)}
        onSubmit={submitInstrumente}
        defaultValues={instrumenteDialog?.defaults}
        recordId={instrumenteDialog?.editing?.record_id}
        enablePhotoScan={AI_PHOTO_SCAN['Instrumente']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Instrumente']}
      />
      <LehrkraefteDialog
        open={lehrkraefteDialog !== null}
        onClose={() => setLehrkraefteDialog(null)}
        onSubmit={submitLehrkraefte}
        defaultValues={lehrkraefteDialog?.defaults}
        recordId={lehrkraefteDialog?.editing?.record_id}
        instrumenteList={data.instrumente}
        enablePhotoScan={AI_PHOTO_SCAN['Lehrkraefte']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Lehrkraefte']}
      />
      <ProbestundenzeitenDialog
        open={probestundenzeitenDialog !== null}
        onClose={() => setProbestundenzeitenDialog(null)}
        onSubmit={submitProbestundenzeiten}
        defaultValues={probestundenzeitenDialog?.defaults}
        recordId={probestundenzeitenDialog?.editing?.record_id}
        lehrkraefteList={data.lehrkraefte}
        enablePhotoScan={AI_PHOTO_SCAN['Probestundenzeiten']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Probestundenzeiten']}
      />
      <FerienUndFeiertageDialog
        open={ferienUndFeiertageDialog !== null}
        onClose={() => setFerienUndFeiertageDialog(null)}
        onSubmit={submitFerienUndFeiertage}
        defaultValues={ferienUndFeiertageDialog?.defaults}
        recordId={ferienUndFeiertageDialog?.editing?.record_id}
        enablePhotoScan={AI_PHOTO_SCAN['FerienUndFeiertage']}
        enablePhotoLocation={AI_PHOTO_LOCATION['FerienUndFeiertage']}
      />
      <ProbestundenBuchenDialog
        open={probestundenBuchenDialog !== null}
        onClose={() => setProbestundenBuchenDialog(null)}
        onSubmit={submitProbestundenBuchen}
        defaultValues={probestundenBuchenDialog?.defaults}
        recordId={probestundenBuchenDialog?.editing?.record_id}
        instrumenteList={data.instrumente}
        lehrkraefteList={data.lehrkraefte}
        enablePhotoScan={AI_PHOTO_SCAN['ProbestundenBuchen']}
        enablePhotoLocation={AI_PHOTO_LOCATION['ProbestundenBuchen']}
      />
      <PickExistingDialog
        open={pickInstrumenteLehrkraefte !== null}
        onClose={() => setPickInstrumenteLehrkraefte(null)}
        title={t('pick_title', { title: appLabel('lehrkraefte') })}
        items={data.lehrkraefte
          .filter(r => !extractRecordIds(r.fields.unterrichtete_instrumente).includes(pickInstrumenteLehrkraefte ?? ''))
          .map(r => ({ id: r.record_id, label: String(displayNameOf('lehrkraefte', r.fields as Record<string, unknown>) || appLabel('lehrkraefte')) }))}
        onPick={linkInstrumenteLehrkraefte}
      />
      <RecordOverlayHost
        overlay={overlay}
        placement={options?.placement}
        size={options?.size}
        footer={options?.footer}
        render={(top) => {
          if (top.type === 'instrumente') {
            return (
              <>
                <RecordHeader title={displayNameOf('instrumente', top.record.fields as Record<string, unknown>) || appLabel('instrumente')} subtitle={undefined} />
                <InstrumenteDetails
                  record={top.record}
                  lehrkraefteList={data.lehrkraefte}
                  onOpenLehrkraefte={(r) => detailLehrkraefte(r, true)}
                  onAddLehrkraefte={perms.canWrite('lehrkraefte') ? () => setLehrkraefteDialog({ defaults: { unterrichtete_instrumente: [createRecordUrl(APP_IDS.INSTRUMENTE, top.record.record_id)] } }) : undefined}
                  onPickLehrkraefte={perms.canWrite('lehrkraefte') ? () => setPickInstrumenteLehrkraefte(top.record.record_id) : undefined}
                  probestundenBuchenList={data.probestundenBuchen}
                  onOpenProbestundenBuchen={(r) => detailProbestundenBuchen(r, true)}
                  onAddProbestundenBuchen={perms.canWrite('probestunden_buchen') ? () => setProbestundenBuchenDialog({ defaults: { instrument: createRecordUrl(APP_IDS.INSTRUMENTE, top.record.record_id) } }) : undefined}
                />
              </>
            );
          }
          if (top.type === 'lehrkraefte') {
            return (
              <>
                <RecordHeader title={displayNameOf('lehrkraefte', top.record.fields as Record<string, unknown>) || appLabel('lehrkraefte')} subtitle={undefined} />
                <LehrkraefteDetails
                  record={top.record}
                  instrumenteList={data.instrumente}
                  probestundenzeitenList={data.probestundenzeiten}
                  onOpenProbestundenzeiten={(r) => detailProbestundenzeiten(r, true)}
                  onAddProbestundenzeiten={perms.canWrite('probestundenzeiten') ? () => setProbestundenzeitenDialog({ defaults: { lehrkraft: createRecordUrl(APP_IDS.LEHRKRAEFTE, top.record.record_id) } }) : undefined}
                  probestundenBuchenList={data.probestundenBuchen}
                  onOpenProbestundenBuchen={(r) => detailProbestundenBuchen(r, true)}
                  onAddProbestundenBuchen={perms.canWrite('probestunden_buchen') ? () => setProbestundenBuchenDialog({ defaults: { lehrkraft: createRecordUrl(APP_IDS.LEHRKRAEFTE, top.record.record_id) } }) : undefined}
                />
              </>
            );
          }
          if (top.type === 'probestundenzeiten') {
            return (
              <>
                <RecordHeader title={displayNameOf('probestundenzeiten', top.record.fields as Record<string, unknown>) || appLabel('probestundenzeiten')} subtitle={undefined} />
                <ProbestundenzeitenDetails
                  record={top.record}
                  lehrkraefteList={data.lehrkraefte}
                  onOpenLehrkraefte={(r) => detailLehrkraefte(r, true)}
                />
              </>
            );
          }
          if (top.type === 'ferienUndFeiertage') {
            return (
              <>
                <RecordHeader title={displayNameOf('ferien_und_feiertage', top.record.fields as Record<string, unknown>) || appLabel('ferien_und_feiertage')} subtitle={top.record.fields.startdatum ? formatDate(top.record.fields.startdatum) : undefined} />
                <FerienUndFeiertageDetails
                  record={top.record}
                />
              </>
            );
          }
          if (top.type === 'probestundenBuchen') {
            return (
              <>
                <RecordHeader title={displayNameOf('probestunden_buchen', top.record.fields as Record<string, unknown>) || appLabel('probestunden_buchen')} subtitle={top.record.fields.termin ? formatDate(top.record.fields.termin) : undefined} />
                <ProbestundenBuchenDetails
                  record={top.record}
                  instrumenteList={data.instrumente}
                  onOpenInstrumente={(r) => detailInstrumente(r, true)}
                  lehrkraefteList={data.lehrkraefte}
                  onOpenLehrkraefte={(r) => detailLehrkraefte(r, true)}
                />
              </>
            );
          }
          return null;
        }}
        canEdit={(top) => {
          if (top.type === 'instrumente') return perms.canWrite('instrumente');
          if (top.type === 'lehrkraefte') return perms.canWrite('lehrkraefte');
          if (top.type === 'probestundenzeiten') return perms.canWrite('probestundenzeiten');
          if (top.type === 'ferienUndFeiertage') return perms.canWrite('ferien_und_feiertage');
          if (top.type === 'probestundenBuchen') return perms.canWrite('probestunden_buchen');
          return true;
        }}
        onEdit={(top) => {
          overlay.close();
          if (top.type === 'instrumente') setInstrumenteDialog({ editing: top.record, defaults: top.record.fields });
          if (top.type === 'lehrkraefte') setLehrkraefteDialog({ editing: top.record, defaults: top.record.fields });
          if (top.type === 'probestundenzeiten') setProbestundenzeitenDialog({ editing: top.record, defaults: top.record.fields });
          if (top.type === 'ferienUndFeiertage') setFerienUndFeiertageDialog({ editing: top.record, defaults: top.record.fields });
          if (top.type === 'probestundenBuchen') setProbestundenBuchenDialog({ editing: top.record, defaults: top.record.fields });
        }}
      />
    </>
  );

  return {
    overlay,
    surfaces,
    instrumente: {
      openCreate: (defaults?: InstrumenteDialogDefaults) => (perms.canWrite('instrumente') ? setInstrumenteDialog({ defaults }) : refuse()),
      openEdit: (record: Instrumente) => (perms.canWrite('instrumente') ? setInstrumenteDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Instrumente) => detailInstrumente(record, false),
      canWrite: perms.canWrite('instrumente'),
    },
    lehrkraefte: {
      openCreate: (defaults?: LehrkraefteDialogDefaults) => (perms.canWrite('lehrkraefte') ? setLehrkraefteDialog({ defaults }) : refuse()),
      openEdit: (record: Lehrkraefte) => (perms.canWrite('lehrkraefte') ? setLehrkraefteDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Lehrkraefte) => detailLehrkraefte(record, false),
      canWrite: perms.canWrite('lehrkraefte'),
    },
    probestundenzeiten: {
      openCreate: (defaults?: ProbestundenzeitenDialogDefaults) => (perms.canWrite('probestundenzeiten') ? setProbestundenzeitenDialog({ defaults }) : refuse()),
      openEdit: (record: Probestundenzeiten) => (perms.canWrite('probestundenzeiten') ? setProbestundenzeitenDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Probestundenzeiten) => detailProbestundenzeiten(record, false),
      canWrite: perms.canWrite('probestundenzeiten'),
    },
    ferienUndFeiertage: {
      openCreate: (defaults?: FerienUndFeiertageDialogDefaults) => (perms.canWrite('ferien_und_feiertage') ? setFerienUndFeiertageDialog({ defaults }) : refuse()),
      openEdit: (record: FerienUndFeiertage) => (perms.canWrite('ferien_und_feiertage') ? setFerienUndFeiertageDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: FerienUndFeiertage) => detailFerienUndFeiertage(record, false),
      canWrite: perms.canWrite('ferien_und_feiertage'),
    },
    probestundenBuchen: {
      openCreate: (defaults?: ProbestundenBuchenDialogDefaults) => (perms.canWrite('probestunden_buchen') ? setProbestundenBuchenDialog({ defaults }) : refuse()),
      openEdit: (record: ProbestundenBuchen) => (perms.canWrite('probestunden_buchen') ? setProbestundenBuchenDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: ProbestundenBuchen) => detailProbestundenBuchen(record, false),
      canWrite: perms.canWrite('probestunden_buchen'),
    },
    enriched: { instrumente: data.instrumente, lehrkraefte: enrichedLehrkraefte, probestundenzeiten: enrichedProbestundenzeiten, ferienUndFeiertage: data.ferienUndFeiertage, probestundenBuchen: enrichedProbestundenBuchen },
  };
}
