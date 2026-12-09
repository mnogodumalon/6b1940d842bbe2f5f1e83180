import type { Instrumente, Lehrkraefte, ProbestundenBuchen } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { SatelliteSection } from '@/components/SatelliteSection';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf, displayPart } from '@/lib/journey/rules';

export interface InstrumenteDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Instrumente;
  /** 1:N „Lehrkräfte" (unterrichtete_instrumente): VOLLE Liste — der Block filtert auf diesen Record. */
  lehrkraefteList: Lehrkraefte[];
  /** Zeilen-Klick → overlay.push auf das Lehrkraefte-Detail (nie der Edit-Dialog). */
  onOpenLehrkraefte: (record: Lehrkraefte) => void;
  /** Kontextuelles „+": öffnet den Lehrkraefte-Dialog mit diesem Record vorgesetzt. */
  onAddLehrkraefte?: () => void;
  /** „Vorhandene wählen": Listenfeld-Rückbezug — hängt diesen Record an einen bestehenden Lehrkraefte-Datensatz. */
  onPickLehrkraefte?: () => void;
  /** 1:N „Probestunden buchen" (instrument): VOLLE Liste — der Block filtert auf diesen Record. */
  probestundenBuchenList: ProbestundenBuchen[];
  /** Zeilen-Klick → overlay.push auf das ProbestundenBuchen-Detail (nie der Edit-Dialog). */
  onOpenProbestundenBuchen: (record: ProbestundenBuchen) => void;
  /** Kontextuelles „+": öffnet den ProbestundenBuchen-Dialog mit diesem Record vorgesetzt. */
  onAddProbestundenBuchen?: () => void;
}

export function InstrumenteDetails({
  record,
  lehrkraefteList,
  onOpenLehrkraefte,
  onAddLehrkraefte,
  onPickLehrkraefte,
  probestundenBuchenList,
  onOpenProbestundenBuchen,
  onAddProbestundenBuchen,
}: InstrumenteDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('instrumente', 'instrument_name')} value={record.fields.instrument_name} format="text" />
        <RecordField label={fieldLabel('instrumente', 'mindestalter')} value={record.fields.mindestalter} format="text" />
        <RecordField label={fieldLabel('instrumente', 'dauer_minuten')} value={record.fields.dauer_minuten} format="text" />
      </RecordSection>

      <SatelliteSection
        title={appLabel('lehrkraefte')}
        items={lehrkraefteList.filter(r => Array.isArray(r.fields.unterrichtete_instrumente) && r.fields.unterrichtete_instrumente.some((u: unknown) => extractRecordId(u) === record.record_id))}
        map={r => ({ name: displayNameOf('lehrkraefte', r.fields as Record<string, unknown>) || appLabel('lehrkraefte'), meta: undefined })}
        onOpen={onOpenLehrkraefte}
        onAdd={onAddLehrkraefte}
        onPick={onPickLehrkraefte}
        getKey={r => r.record_id}
      />

      <SatelliteSection
        title={appLabel('probestunden_buchen')}
        items={probestundenBuchenList.filter(r => extractRecordId(r.fields.instrument) === record.record_id)}
        map={r => ({ name: displayNameOf('probestunden_buchen', r.fields as Record<string, unknown>) || appLabel('probestunden_buchen'), meta: displayPart(r.fields.termin) })}
        onOpen={onOpenProbestundenBuchen}
        onAdd={onAddProbestundenBuchen}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.INSTRUMENTE} recordId={record.record_id} readOnly={!perms.canWrite('instrumente')} />
    </>
  );
}
