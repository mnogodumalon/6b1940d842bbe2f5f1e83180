// Auto-generated. Per-entity form-enhancements config for "Lehrkräfte".
// Written by the backend form polish (app/services/form_polish.py) from the
// generator's manifest; scripts/parse-formulas.mjs expands the formula strings.
// Schema: see ./types.ts.

import type { FormEnhancements } from './types';

export const formEnhancements: FormEnhancements = {
  fieldOrder: [{"row": ["lehrkraft_vorname", "lehrkraft_nachname"]}, "unterrichtete_instrumente", "lehrkraft_email", "lehrkraft_telefon", "aktiv"],
  defaults: {
    'aktiv': { kind: 'literal', value: true },
  },
  computed: {},
};

export const computedDeps: Record<string, string[]> = {};
export const computedApplookupRefs: Record<string, {lookupKey: string}[]> = {};
