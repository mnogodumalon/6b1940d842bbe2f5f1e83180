/**
 * pages — the plan's DESIGNED public pages as data: ONE spec per page (`orchestrator/pagespec.py`), generated
 * from plan + structure. Its parts are in the plural (sources with their role, creates, selections,
 * counters, previews, extras); `src/config/entries.ts` and `src/config/lists.ts` are VIEWS of it.
 */
import type { PageSpec } from '@/lib/journey/pageSpec';

/** slug → the page's spec. Empty when the plan has no designed page shape. */
export const PAGES: Record<string, PageSpec> = {
  "probestunde-buchen": {
    "slug": "probestunde-buchen",
    "shape": "entry",
    "frame": {
      "link": null
    },
    "sources": [
      {
        "role": "subject",
        "entity": "instrumente",
        "parentRef": null,
        "mode": "all",
        "conditions": [],
        "maxRecords": null,
        "title": "instrument_name",
        "body": [
          "mindestalter",
          "dauer_minuten"
        ],
        "scopedByDoor": false
      },
      {
        "role": "entries",
        "entity": "probestunden_buchen",
        "columns": [
          "termin"
        ],
        "by": "shown",
        "ref": "instrument"
      },
      {
        "role": "display",
        "entity": "probestundenzeiten",
        "columns": [
          "lehrkraft",
          "wochentag",
          "beginn",
          "ende"
        ],
        "title": "beginn",
        "sort": null,
        "refs": {
          "lehrkraft": {
            "entity": "lehrkraefte",
            "title": "lehrkraft_nachname"
          }
        },
        "by": {
          "via": "lehrkraft",
          "on": "lehrkraft",
          "label": "Lehrkraft"
        }
      },
      {
        "role": "display",
        "entity": "ferien_und_feiertage",
        "columns": [
          "bezeichnung",
          "startdatum",
          "enddatum"
        ],
        "title": "bezeichnung",
        "sort": "startdatum"
      }
    ],
    "creates": [
      {
        "role": "main",
        "entity": "probestunden_buchen",
        "fields": [
          {
            "key": "lehrkraft",
            "required": true,
            "pick": {
              "entity": "lehrkraefte",
              "title": "lehrkraft_nachname"
            }
          },
          {
            "key": "termin",
            "required": true,
            "taken": {
              "with": [
                "lehrkraft",
                "instrument"
              ]
            },
            "window": {
              "earliestHours": 48,
              "latestDays": 42
            }
          },
          {
            "key": "schueler_vorname",
            "required": true
          },
          {
            "key": "schueler_nachname",
            "required": true
          },
          {
            "key": "geburtsdatum",
            "required": true
          },
          {
            "key": "vorkenntnisse",
            "required": true
          },
          {
            "key": "bisher_gespielt",
            "required": false,
            "when": {
              "field": "vorkenntnisse",
              "values": [
                "fortgeschritten"
              ],
              "op": "in"
            }
          },
          {
            "key": "email",
            "required": true
          },
          {
            "key": "telefon",
            "required": true
          },
          {
            "key": "erziehungsberechtigter_vorname",
            "required": false,
            "when": {
              "field": "geburtsdatum",
              "values": [
                "18"
              ],
              "op": "lt"
            }
          },
          {
            "key": "erziehungsberechtigter_nachname",
            "required": false,
            "when": {
              "field": "geburtsdatum",
              "values": [
                "18"
              ],
              "op": "lt"
            }
          },
          {
            "key": "einverstaendnis",
            "required": false,
            "when": {
              "field": "geburtsdatum",
              "values": [
                "18"
              ],
              "op": "lt"
            }
          }
        ],
        "systemFields": [],
        "deviceFields": [],
        "keyField": null,
        "linkRef": null,
        "shownRef": "instrument"
      }
    ],
    "selections": [
      {
        "kind": "one",
        "field": "instrument",
        "source": "instrumente"
      }
    ],
    "counters": [],
    "previews": [],
    "extras": [],
    "reads": {
      "lehrkraefte": [
        "lehrkraft_nachname",
        "unterrichtete_instrumente"
      ],
      "instrumente": [],
      "probestunden_buchen": [
        "instrument",
        "termin",
        "lehrkraft"
      ],
      "probestundenzeiten": [
        "lehrkraft"
      ]
    },
    "choices": [
      {
        "id": "pick:lehrkraft",
        "on": {
          "part": "main",
          "field": "lehrkraft"
        },
        "source": {
          "kind": "records",
          "entity": "lehrkraefte",
          "title": "lehrkraft_nachname",
          "narrow": {
            "via": "unterrichtete_instrumente",
            "on": "subject"
          }
        },
        "taken": null,
        "max": {
          "each": null,
          "stock": null,
          "perSend": null
        }
      }
    ]
  }
};
