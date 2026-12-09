import type { Lehrkraefte, ProbestundenBuchen, Probestundenzeiten } from './app';

export type EnrichedLehrkraefte = Lehrkraefte & {
  unterrichtete_instrumenteName: string;
};

export type EnrichedProbestundenzeiten = Probestundenzeiten & {
  lehrkraftName: string;
};

export type EnrichedProbestundenBuchen = ProbestundenBuchen & {
  instrumentName: string;
  lehrkraftName: string;
};
