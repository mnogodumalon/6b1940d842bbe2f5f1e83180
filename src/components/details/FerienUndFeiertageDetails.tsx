import type { FerienUndFeiertage } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { usePermissions } from '@/lib/permissions';

export interface FerienUndFeiertageDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: FerienUndFeiertage;
}

export function FerienUndFeiertageDetails({
  record,
}: FerienUndFeiertageDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('ferien_und_feiertage', 'bezeichnung')} value={record.fields.bezeichnung} format="text" />
        <RecordField label={fieldLabel('ferien_und_feiertage', 'startdatum')} value={record.fields.startdatum} format="date" />
        <RecordField label={fieldLabel('ferien_und_feiertage', 'enddatum')} value={record.fields.enddatum} format="date" />
      </RecordSection>

      <RecordAttachments appId={APP_IDS.FERIEN_UND_FEIERTAGE} recordId={record.record_id} readOnly={!perms.canWrite('ferien_und_feiertage')} />
    </>
  );
}
