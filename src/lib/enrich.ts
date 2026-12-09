import type { EnrichedLehrkraefte, EnrichedProbestundenBuchen, EnrichedProbestundenzeiten } from '@/types/enriched';
import type { Instrumente, Lehrkraefte, ProbestundenBuchen, Probestundenzeiten } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import { displayPart } from '@/lib/journey/rules';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveDisplay(url: unknown, map: Map<string, any>, ...fields: string[]): string {
  if (!url) return '';
  const id = extractRecordId(url);
  if (!id) return '';
  const r = map.get(id);
  if (!r) return '';
  return fields.map(f => displayPart(r.fields[f])).filter(Boolean).join(' ').trim();
}

interface LehrkraefteMaps {
  instrumenteMap: Map<string, Instrumente>;
}

export function enrichLehrkraefte(
  lehrkraefte: Lehrkraefte[],
  maps: LehrkraefteMaps
): EnrichedLehrkraefte[] {
  return lehrkraefte.map(r => ({
    ...r,
    unterrichtete_instrumenteName: resolveDisplay(r.fields.unterrichtete_instrumente, maps.instrumenteMap, 'instrument_name'),
  }));
}

interface ProbestundenzeitenMaps {
  lehrkraefteMap: Map<string, Lehrkraefte>;
}

export function enrichProbestundenzeiten(
  probestundenzeiten: Probestundenzeiten[],
  maps: ProbestundenzeitenMaps
): EnrichedProbestundenzeiten[] {
  return probestundenzeiten.map(r => ({
    ...r,
    lehrkraftName: resolveDisplay(r.fields.lehrkraft, maps.lehrkraefteMap, 'lehrkraft_vorname'),
  }));
}

interface ProbestundenBuchenMaps {
  instrumenteMap: Map<string, Instrumente>;
  lehrkraefteMap: Map<string, Lehrkraefte>;
}

export function enrichProbestundenBuchen(
  probestundenBuchen: ProbestundenBuchen[],
  maps: ProbestundenBuchenMaps
): EnrichedProbestundenBuchen[] {
  return probestundenBuchen.map(r => ({
    ...r,
    instrumentName: resolveDisplay(r.fields.instrument, maps.instrumenteMap, 'instrument_name'),
    lehrkraftName: resolveDisplay(r.fields.lehrkraft, maps.lehrkraefteMap, 'lehrkraft_vorname'),
  }));
}
