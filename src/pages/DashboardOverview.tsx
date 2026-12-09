import { useMemo, useState } from 'react';
import { addMinutes, format, isSameDay, parseISO } from 'date-fns';
import { IconAlertTriangle, IconCalendarPlus, IconCalendarOff, IconClock, IconUserPlus, IconCheck } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import type { EnrichedProbestundenBuchen } from '@/types/enriched';
import { LivingAppsService } from '@/services/livingAppsService';
import { formatDateTime } from '@/lib/formatters';
import { dateFnsLocale, tx, appLabel } from '@/i18n';
import { gruss, namen, undoToast, useClock } from '@/lib/polish';
import { DashboardGrid } from '@/components/DashboardGrid';
import { HeroBanner } from '@/components/HeroBanner';
import { WorkList } from '@/components/WorkList';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { Button } from '@/components/ui/button';
import { CalendarWidget, useCalendar, type CalendarEvent } from '@/components/widgets/CalendarWidget';
import { ChartWidget, type ChartRow } from '@/components/widgets/ChartWidget';

type Patch = { stattgefunden?: boolean; vertrag_abgeschlossen?: boolean };

// Probestunden der Musikschule: Wochenkalender als Arbeitsfläche, Büro markiert direkt an der Probestunde.
export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { probestundenBuchen, setProbestundenBuchen, fetchAll } = data;
  const clock = useClock();
  const cal = useCalendar({ initialView: 'week' });
  const [filter, setFilter] = useState<'all' | 'ohneVertrag'>('all');

  // Eine Schreibstelle für Hero, Listen und Overlay-Footer: optimistisch + Rückgängig
  const mark = (r: EnrichedProbestundenBuchen, patch: Patch, msg: string) => {
    const before: Patch = { stattgefunden: r.fields.stattgefunden, vertrag_abgeschlossen: r.fields.vertrag_abgeschlossen };
    const apply = (p: Patch) =>
      setProbestundenBuchen(prev => prev.map(x => (x.record_id === r.record_id ? { ...x, fields: { ...x.fields, ...p } } : x)));
    apply(patch);
    LivingAppsService.updateProbestundenBuchenEntry(r.record_id, patch).catch(() => { void fetchAll(); });
    undoToast(msg, () => {
      apply(before);
      LivingAppsService.updateProbestundenBuchenEntry(r.record_id, { stattgefunden: !!before.stattgefunden, vertrag_abgeschlossen: !!before.vertrag_abgeschlossen }).catch(() => { void fetchAll(); });
    });
  };

  const crud = useEntityCrud(data, {
    footer: top => {
      if (top.type !== 'probestundenBuchen') return undefined;
      const r = top.record;
      if (!r.fields.stattgefunden) return { label: tx('Probestunde hat stattgefunden'), onClick: () => mark(r, { stattgefunden: true }, tx('Als stattgefunden markiert')) };
      if (!r.fields.vertrag_abgeschlossen) return { label: tx('Vertrag abgeschlossen'), onClick: () => mark(r, { vertrag_abgeschlossen: true }, tx('Vertrag eingetragen')) };
      return undefined;
    },
  });
  const buchungen = crud.enriched.probestundenBuchen;

  const nowKey = format(clock, "yyyy-MM-dd'T'HH:mm");
  const studentName = (r: EnrichedProbestundenBuchen) =>
    [r.fields.schueler_vorname, r.fields.schueler_nachname].filter(Boolean).join(' ') || tx('Ohne Namen');
  const byTermin = (a: EnrichedProbestundenBuchen, b: EnrichedProbestundenBuchen) => (a.fields.termin ?? '').localeCompare(b.fields.termin ?? '');

  const unmarked = useMemo(
    () => buchungen.filter(r => r.fields.termin && r.fields.termin < nowKey && !r.fields.stattgefunden).sort(byTermin),
    [buchungen, nowKey],
  );
  const ohneVertrag = useMemo(
    () => buchungen.filter(r => r.fields.stattgefunden && !r.fields.vertrag_abgeschlossen).sort(byTermin),
    [buchungen],
  );
  const kommende = useMemo(
    () => buchungen.filter(r => r.fields.termin && r.fields.termin >= nowKey).sort(byTermin),
    [buchungen, nowKey],
  );
  const heute = kommende.filter(r => r.fields.termin && isSameDay(parseISO(r.fields.termin), clock));
  const stattgefunden = buchungen.filter(r => r.fields.stattgefunden);
  const mitVertrag = stattgefunden.filter(r => r.fields.vertrag_abgeschlossen);
  const quote = stattgefunden.length > 0 ? Math.round((mitVertrag.length / stattgefunden.length) * 100) : 0;

  // Nächster Schritt je Probestunde — derselbe Schreibweg für Hero, Listen und Overlay
  const advance = (r: EnrichedProbestundenBuchen): string | undefined => {
    if (!r.fields.stattgefunden) { mark(r, { stattgefunden: true }, tx`${studentName(r)} — Probestunde hat stattgefunden`); return undefined; }
    if (!r.fields.vertrag_abgeschlossen) { mark(r, { vertrag_abgeschlossen: true }, tx`${studentName(r)} — Vertrag abgeschlossen`); return undefined; }
    return undefined;
  };

  const events = useMemo<CalendarEvent[]>(
    () =>
      buchungen
        .filter(r => !!r.fields.termin)
        .filter(r => filter === 'all' || (r.fields.stattgefunden && !r.fields.vertrag_abgeschlossen))
        .map(r => ({
          id: `probe:${r.record_id}`,
          start: r.fields.termin!,
          end: format(addMinutes(parseISO(r.fields.termin!), 30), "yyyy-MM-dd'T'HH:mm"),
          title: studentName(r),
          subtitle: [r.lehrkraftName, r.instrumentName].filter(Boolean).join(' · '),
          tone: r.fields.vertrag_abgeschlossen ? 'success' : r.fields.stattgefunden ? 'primary' : 'default',
        })),
    [buchungen, filter],
  );

  const chartRows = useMemo<ChartRow<EnrichedProbestundenBuchen>[]>(
    () => buchungen.map(r => ({ id: `probe:${r.record_id}`, data: r })),
    [buchungen],
  );

  const openById = (id: string) => {
    const r = buchungen.find(x => x.record_id === id.split(':').pop());
    if (r) crud.probestundenBuchen.openDetail(r);
  };

  const context = unmarked.length > 0
    ? tx`${namen(unmarked.map(studentName))} — Probestunde war schon, bitte noch markieren.`
    : heute.length > 0
      ? tx`Heute kommen ${namen(heute.map(studentName))} zur Probestunde.`
      : kommende.length > 0
        ? tx`Als Nächstes: ${studentName(kommende[0])} bei ${kommende[0].lehrkraftName} am ${formatDateTime(kommende[0].fields.termin)}.`
        : tx`Noch keine Probestunde gebucht — der Buchungslink wartet auf die ersten Interessierten.`;

  const lehrkraefteEmpty = crud.lehrkraefte.canWrite;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{gruss(clock)}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{context}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {crud.probestundenBuchen.canWrite && (
            <Button size="sm" onClick={() => crud.probestundenBuchen.openCreate({})}>
              <IconCalendarPlus size={16} className="shrink-0" />
              <span>{tx('Probestunde eintragen')}</span>
            </Button>
          )}
          {lehrkraefteEmpty && (
            <Button size="sm" variant="outline" onClick={() => crud.lehrkraefte.openCreate({ aktiv: true })}>
              <IconUserPlus size={16} className="shrink-0" />
              <span>{tx('Lehrkraft')}</span>
            </Button>
          )}
          {crud.probestundenzeiten.canWrite && (
            <Button size="sm" variant="outline" onClick={() => crud.probestundenzeiten.openCreate({})}>
              <IconClock size={16} className="shrink-0" />
              <span>{appLabel('probestundenzeiten')}</span>
            </Button>
          )}
          {crud.ferienUndFeiertage.canWrite && (
            <Button size="sm" variant="outline" onClick={() => crud.ferienUndFeiertage.openCreate({})}>
              <IconCalendarOff size={16} className="shrink-0" />
              <span>{tx('Ferien eintragen')}</span>
            </Button>
          )}
        </div>
      </div>

      <DashboardGrid
        variant="wide"
        hero={
          unmarked.length > 0 && (
            <HeroBanner
              icon={<IconAlertTriangle size={18} />}
              action={{ label: tx('Hat stattgefunden'), onClick: () => advance(unmarked[0]) }}
            >
              <b>{namen(unmarked.map(studentName))}</b>{' '}
              {unmarked.length === 1
                ? tx`— Probestunde bei ${unmarked[0].lehrkraftName} am ${formatDateTime(unmarked[0].fields.termin)} ist vorbei und noch nicht markiert.`
                : tx`— Probestunden sind vorbei und noch nicht markiert, zuerst am ${formatDateTime(unmarked[0].fields.termin)}.`}
            </HeroBanner>
          )
        }
        kpis={
          <StatStrip>
            <StatStripItem
              title={tx('Kommende Probestunden')}
              value={kommende.length}
              icon={<IconClock size={16} className="text-muted-foreground" />}
            />
            <StatStripItem
              title={tx('Stattgefunden, ohne Vertrag')}
              value={ohneVertrag.length}
              tone={ohneVertrag.length > 0 ? 'warning' : 'default'}
              icon={<IconCheck size={16} className="text-muted-foreground" />}
              onClick={() => setFilter(f => (f === 'ohneVertrag' ? 'all' : 'ohneVertrag'))}
              active={filter === 'ohneVertrag'}
            />
            <StatStripItem
              title={tx('Vertragsquote')}
              value={stattgefunden.length > 0 ? `${quote} %` : '–'}
              tone={quote >= 50 ? 'success' : 'default'}
            />
          </StatStrip>
        }
        primary={
          <CalendarWidget
            events={events}
            view={cal.view}
            referenceDate={cal.cursor}
            locale={dateFnsLocale()}
            onViewChange={cal.setView}
            onCursorChange={cal.setCursor}
            weekDays={7}
            onEventClick={ev => openById(ev.id)}
            onEmptyClick={crud.probestundenBuchen.canWrite ? date => crud.probestundenBuchen.openCreate({ termin: format(date, "yyyy-MM-dd'T'HH:mm") }) : undefined}
          />
        }
        aside={
          <>
            <WorkList
              title={tx('Stattgefunden, ohne Vertrag')}
              icon={<IconCheck size={14} />}
              items={ohneVertrag.map(r => ({
                id: r.record_id,
                title: studentName(r),
                secondLine: (
                  <>
                    <span className="font-medium text-amber-600">{tx('Vertrag offen')}</span>
                    <span className="text-muted-foreground"> · {r.lehrkraftName} · {r.instrumentName}</span>
                  </>
                ),
                action: { label: tx('✓ Vertrag'), onClick: () => advance(r) },
              }))}
              onItemClick={id => openById(id)}
              empty={{ text: tx('Alle Probestunden sind nachverfolgt — kein Vertrag offen.') }}
            />
            <WorkList
              title={tx('Kommende Probestunden')}
              icon={<IconClock size={14} />}
              items={kommende.map(r => ({
                id: r.record_id,
                title: studentName(r),
                secondLine: (
                  <>
                    <span className="font-medium text-primary">{formatDateTime(r.fields.termin)}</span>
                    <span className="text-muted-foreground"> · {r.lehrkraftName} · {r.instrumentName}</span>
                  </>
                ),
              }))}
              onItemClick={id => openById(id)}
              empty={{
                text: tx('Keine kommende Probestunde gebucht.'),
                action: crud.probestundenBuchen.canWrite ? { label: tx('Probestunde eintragen'), onClick: () => crud.probestundenBuchen.openCreate({}) } : undefined,
              }}
            />
            <ChartWidget<EnrichedProbestundenBuchen>
              title={tx('Probestunden je Lehrkraft')}
              rows={chartRows}
              dimension={{ kind: 'category', accessor: r => r.data.lehrkraftName, label: tx('Lehrkraft') }}
              interaction={{ mode: 'drill', onSegmentClick: seg => { const r = buchungen.find(x => `probe:${x.record_id}` === seg.rowIds[0]); if (r) crud.probestundenBuchen.openDetail(r); } }}
            />
          </>
        }
      />
      {crud.surfaces}
    </div>
  );
}
