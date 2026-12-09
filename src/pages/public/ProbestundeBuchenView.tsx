import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import { IconArrowLeft, IconLoader2, IconMusic } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { tx } from '@/i18n';
import { fieldText, type JourneyRecord } from '@/lib/journey';
import { useProbestundeBuchenPage } from '@/lib/journey/pages/ProbestundeBuchen';
import { Bound } from '@/components/blocks/Bound';
import { ChoiceGroup } from '@/components/blocks/ChoiceGroup';
import { Field } from '@/components/blocks/Field';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessCard } from '@/components/blocks/SuccessStep';
import { PublicShell } from '@/components/PublicShell';
import { CustomSlot } from '@/components/public/CustomSlot';

const SLUG = 'probestunde-buchen';

export default function ProbestundeBuchenView() {
  const page = useProbestundeBuchenPage();
  const e = page.entry;
  const thanksRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (page.state === 'sent') thanksRef.current?.focus?.();
  }, [page.state]);

  if (page.state === 'loading') return <PublicShell loading />;
  if (page.state === 'unavailable') {
    return (
      <PublicShell>
        <div className="flex flex-col items-start gap-3" role="alert">
          <p className="text-sm">{tx('Die Seite konnte gerade nicht geladen werden.')}</p>
          <Button type="button" variant="outline" className="min-h-11" onClick={page.retry}>{tx('Erneut versuchen')}</Button>
        </div>
      </PublicShell>
    );
  }
  if (page.state === 'missing-link') {
    return (
      <PublicShell>
        <p className="text-sm" role="alert" data-public-link-invalid="">
          {tx('Dieser Link ist unvollständig. Bitte öffne den Link, den du bekommen hast.')}
        </p>
      </PublicShell>
    );
  }

  const titleOf = (r: JourneyRecord): string => fieldText(r, 'instrument_name') || '—';
  const ferien = page.lists.ferien_und_feiertage?.records ?? [];

  const instrumentChoice = (): ReactNode => {
    if (!e.needsPick) return null;
    const open = e.tried && !e.subject;
    return (
      <div className="flex flex-col gap-2">
        <p className="text-base font-medium" id="instrument-label">{tx('Welches Instrument möchtest du ausprobieren?')}</p>
        <div
          role="radiogroup"
          aria-labelledby="instrument-label"
          aria-required="true"
          aria-invalid={open || undefined}
          className={`grid gap-2 sm:grid-cols-2 ${open ? 'rounded-2xl ring-2 ring-destructive/40 ring-offset-2 ring-offset-background' : ''}`}
          data-entry-subjects=""
        >
          {e.subjectNote ? <p className="text-sm text-[var(--text-subtle)] sm:col-span-2" data-entry-subject-note="">{e.subjectNote}</p> : null}
          {e.subjects.map(r => {
            const on = e.picked === r.id;
            return (
              <button
                key={r.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => e.pick(r.id)}
                className={`flex min-h-11 items-center gap-3 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  on ? 'border-primary bg-accent' : 'border-border bg-card hover:border-foreground/40'
                }`}
              >
                <IconMusic size={20} stroke={1.5} className="shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 font-semibold leading-snug">{titleOf(r)}</span>
              </button>
            );
          })}
        </div>
        {open ? <p role="alert" className="text-sm text-destructive">{tx('Bitte wähle zuerst ein Instrument aus.')}</p> : null}
      </div>
    );
  };

  const fieldGrid = (keys: string[]): ReactNode => (keys.length > 0 ? (
    <div className="grid gap-3 sm:grid-cols-2" data-entry-fields="">
      {keys.map(k => {
        if (!e.fields.includes(k)) return null;
        const fb = e.fieldBlock(k);
        const pk = e.pickOf(k);
        const drawn = ((): ReactNode => {
          if (pk) {
            return (
              <Field key={k} form={e.form} name={k} className="sm:col-span-2">
                <ChoiceGroup id={pk.id} value={pk.value} onChange={pk.onChange} invalid={pk.invalid} options={pk.options} required={pk.required ?? true} />
                {pk.note ? <p className="mt-1 text-sm text-[var(--text-subtle)]" data-entry-pick-note={k}>{pk.note}</p> : null}
              </Field>
            );
          }
          const kind = e.form.rules[k]?.kind;
          const wide = kind === 'textarea' || kind === 'lookup' || kind === 'bool' || k === 'termin';
          return <Bound key={k} form={e.form} name={k} className={wide ? 'sm:col-span-2' : undefined} rows={4} />;
        })();
        return fb ? <div key={k} className="sm:col-span-2"><CustomSlot slot={`${SLUG}/${fb.id}`} contract={fb} fallback={drawn} /></div> : <Fragment key={k}>{drawn}</Fragment>;
      })}
    </div>
  ) : null);

  const displayBlocks = e.displayBlocks.map(d => (
    <CustomSlot key={d.contract.id} slot={`${SLUG}/${d.contract.id}`} contract={d.contract} fallback={null} />
  ));
  const before = e.displayBlocks.map((d, i) => (d.place === 'before' ? displayBlocks[i] : null));
  const after = e.displayBlocks.map((d, i) => (d.place === 'after' ? displayBlocks[i] : null));

  let body: ReactNode;
  if (e.uncertain && page.state !== 'sent') {
    body = (
      <div className="flex flex-col items-start gap-3" role="alert">
        <p className="text-sm">{e.uncertain}</p>
        <Button type="button" variant="outline" className="min-h-11" onClick={page.retry}>{tx('Neu laden')}</Button>
      </div>
    );
  } else if (page.state === 'empty') {
    body = (
      <div className="flex flex-col items-start gap-3" data-entry-state="empty">
        <p className="text-sm text-muted-foreground">{tx('Gerade gibt es keine Probestunden zur Auswahl. Schau später noch einmal vorbei.')}</p>
        <Button type="button" variant="outline" className="min-h-11" onClick={page.retry}>{tx('Neu laden')}</Button>
      </div>
    );
  } else if (page.state === 'sent') {
    body = (
      <div className="flex flex-col gap-4" data-entry-state="done">
        <SuccessCard focusRef={thanksRef} tabIndex={-1} className="outline-none" role="status"
          heading={e.waiting ? tx('Danke — du stehst auf der Warteliste.') : tx('Danke — deine Probestunde ist angefragt.')}
          rows={[...(e.subject ? [{ key: 'subject', label: tx('Instrument'), value: titleOf(e.subject) }] : []),
            ...e.sent.map(row => ({ key: row.key, label: row.label, value: row.value }))]} rowsProps={{ 'data-entry-sent': '' }}
          actions={(
            <Button type="button" variant="outline" className="min-h-11" onClick={e.another} data-journey-again="">
              {tx('Weitere Probestunde buchen')}
            </Button>
          )} />
      </div>
    );
  } else if (e.wizard) {
    const W = e.wizard;
    body = (
      <div className="flex flex-col gap-6">
        {before}
        <IntentWizardShell currentStep={W.step} onStepChange={W.go} forms={[e.form]} draftKey={W.draftKey} back={false} surface="plain"
          answers={e.needsPick && e.subject ? [{ key: 'subject', label: tx('Instrument'), value: titleOf(e.subject), step: W.pickStep }] : undefined}>
          {W.steps.map((keys, i) => {
            const n = i + 1;
            return (
              <WizardStep key={`step-${n}`} label={n === 1 ? tx('Instrument & Termin') : n === 2 ? tx('Deine Angaben') : tx('Schritt {n}').replace('{n}', String(n))}>
                <form
                  onSubmit={ev => {
                    ev.preventDefault();
                    ev.currentTarget.querySelector<HTMLButtonElement>('[data-journey-next]')?.click();
                  }}
                  noValidate
                  className="flex flex-col gap-4"
                  data-entry-state="form"
                  data-entry-step={n}
                >
                  {n === W.pickStep ? instrumentChoice() : null}
                  {fieldGrid(keys)}
                  <StepNav onNext={W.check} nextStepLabel={n === W.steps.length ? tx('Prüfen') : undefined} />
                </form>
              </WizardStep>
            );
          })}
          <WizardStep key="review" label={tx('Prüfen')}>
            <div className="flex flex-col gap-4">
              <SummaryStep
                forms={[e.form]}
                submit={e.submit}
                variants={[{ id: 'send', label: tx('Probestunde anfragen'), confirm: () => e.send() }]}
                items={e.subject ? [{ key: 'subject', label: tx('Instrument'), value: titleOf(e.subject), ...(e.needsPick ? { step: W.pickStep } : {}) }] : []}
              />
              {e.blocked ? <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive" data-entry-blocked="">{e.blocked}</p> : null}
              {e.submit.error ? <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{e.submit.error.message}</p> : null}
              <div>
                <Button type="button" variant="ghost" className="min-h-11 gap-1.5" onClick={() => W.go(W.steps.length)} data-journey-back="">
                  <IconArrowLeft size={16} aria-hidden="true" />{tx('Zurück')}
                </Button>
              </div>
            </div>
          </WizardStep>
        </IntentWizardShell>
        {after}
        {ferien.length > 0 ? (
          <details className="rounded-2xl border border-border p-4 text-sm">
            <summary className="min-h-11 cursor-pointer py-2 font-medium">{tx('Ferien und Feiertage')}</summary>
            <ul className="mt-2 flex flex-col gap-1">
              {ferien.map(r => (
                <li key={r.id} className="flex flex-wrap justify-between gap-2">
                  <span>{page.lists.ferien_und_feiertage.text(r, 'bezeichnung')}</span>
                  <span className="text-[var(--text-subtle)]">
                    {page.lists.ferien_und_feiertage.text(r, 'startdatum')} – {page.lists.ferien_und_feiertage.text(r, 'enddatum')}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
    );
  } else {
    body = null;
  }

  return (
    <PublicShell title={page.heading} description={page.lead || undefined}>
      {body}
    </PublicShell>
  );
}
