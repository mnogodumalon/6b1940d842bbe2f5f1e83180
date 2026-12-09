import type { Lehrkraefte, Instrumente, Probestundenzeiten, ProbestundenBuchen } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { SatelliteSection } from '@/components/SatelliteSection';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf, displayPart } from '@/lib/journey/rules';

export interface LehrkraefteDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Lehrkraefte;
  /** N:1-Ziel „Instrumente": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  instrumenteList: Instrumente[];
  /** Reserviert — Instrumente ist hier nur über ein Mehrfach-Feld verknüpft (Text-Join, keine Einzel-Relation); Übergabe erlaubt, aber ohne Wirkung. */
  onOpenInstrumente?: (record: Instrumente) => void;
  /** 1:N „Probestundenzeiten" (lehrkraft): VOLLE Liste — der Block filtert auf diesen Record. */
  probestundenzeitenList: Probestundenzeiten[];
  /** Zeilen-Klick → overlay.push auf das Probestundenzeiten-Detail (nie der Edit-Dialog). */
  onOpenProbestundenzeiten: (record: Probestundenzeiten) => void;
  /** Kontextuelles „+": öffnet den Probestundenzeiten-Dialog mit diesem Record vorgesetzt. */
  onAddProbestundenzeiten?: () => void;
  /** 1:N „Probestunden buchen" (lehrkraft): VOLLE Liste — der Block filtert auf diesen Record. */
  probestundenBuchenList: ProbestundenBuchen[];
  /** Zeilen-Klick → overlay.push auf das ProbestundenBuchen-Detail (nie der Edit-Dialog). */
  onOpenProbestundenBuchen: (record: ProbestundenBuchen) => void;
  /** Kontextuelles „+": öffnet den ProbestundenBuchen-Dialog mit diesem Record vorgesetzt. */
  onAddProbestundenBuchen?: () => void;
}

export function LehrkraefteDetails({
  record,
  instrumenteList,
  probestundenzeitenList,
  onOpenProbestundenzeiten,
  onAddProbestundenzeiten,
  probestundenBuchenList,
  onOpenProbestundenBuchen,
  onAddProbestundenBuchen,
}: LehrkraefteDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('lehrkraefte', 'lehrkraft_vorname')} value={record.fields.lehrkraft_vorname} format="text" />
        <RecordField label={fieldLabel('lehrkraefte', 'lehrkraft_nachname')} value={record.fields.lehrkraft_nachname} format="text" />
        <RecordField label={fieldLabel('lehrkraefte', 'lehrkraft_email')} value={record.fields.lehrkraft_email} format="email" />
        <RecordField label={fieldLabel('lehrkraefte', 'lehrkraft_telefon')} value={record.fields.lehrkraft_telefon} format="text" />
        <RecordField label={fieldLabel('lehrkraefte', 'unterrichtete_instrumente')} value={Array.isArray(record.fields.unterrichtete_instrumente) ? record.fields.unterrichtete_instrumente.map((u: unknown) => instrumenteList.find(t => t.record_id === extractRecordId(u))?.fields.instrument_name ?? '—').join(', ') : null} format="text" />
        <RecordField label={fieldLabel('lehrkraefte', 'aktiv')} value={record.fields.aktiv} format="bool" />
      </RecordSection>

      <SatelliteSection
        title={appLabel('probestundenzeiten')}
        items={probestundenzeitenList.filter(r => extractRecordId(r.fields.lehrkraft) === record.record_id)}
        map={r => ({ name: displayNameOf('probestundenzeiten', r.fields as Record<string, unknown>) || appLabel('probestundenzeiten'), meta: undefined })}
        onOpen={onOpenProbestundenzeiten}
        onAdd={onAddProbestundenzeiten}
        getKey={r => r.record_id}
      />

      <SatelliteSection
        title={appLabel('probestunden_buchen')}
        items={probestundenBuchenList.filter(r => extractRecordId(r.fields.lehrkraft) === record.record_id)}
        map={r => ({ name: displayNameOf('probestunden_buchen', r.fields as Record<string, unknown>) || appLabel('probestunden_buchen'), meta: displayPart(r.fields.termin) })}
        onOpen={onOpenProbestundenBuchen}
        onAdd={onAddProbestundenBuchen}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.LEHRKRAEFTE} recordId={record.record_id} readOnly={!perms.canWrite('lehrkraefte')} />
    </>
  );
}
