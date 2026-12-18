import { qualityReps, reps, seconds, sets, single, slot, superset } from './programBuilders.ts';

// Built-in program templates besides ABC. They are immutable code constants: never stored, never
// edited. A user duplicates one into a personal program and changes that. Their content is
// documented for review in docs/program-templates.md; change both together, and increase `version`
// whenever the content of a template changes.
//
// Nothing here prescribes a weekly schedule: the user picks the day to train, as with ABC.

const PLANK_NOTE = 'אפשר לדלג אם הבטן עייפה.';
const QUALITY_NOTE = 'השאר 1–2 חזרות ברזרבה.';

export const abProgramSource = {
  schemaVersion: 1,
  id: 'ab',
  version: 1,
  name: { he: 'אימון AB', en: 'AB training (upper / lower)' },
  guidance: [
    'שני אימונים לסירוגין: A לפלג גוף עליון ו־B לפלג גוף תחתון ובטן.',
    'בוחרים בכל פעם את האימון שמתאים, בלי סדר או לוח זמנים קבועים.',
    'בסופר־סט עוברים בין שני התרגילים ללא מנוחה מתוכננת, ואז נחים 60–90 שניות.',
    'בצע חימום לפני האימון ושמור על טכניקה; השאר בדרך כלל 1–2 חזרות ברזרבה.',
  ],
  days: [
    {
      id: 'a',
      label: 'A',
      title: 'פלג גוף עליון',
      focus: 'חזה, גב, כתפיים וידיים',
      guidance: [],
      groups: [
        single('a1', slot('machine-chest-press', sets(3, reps(8, 12), { optional: 1 }))),
        single(
          'a2',
          slot('pull-up-or-lat-pulldown', sets(3, qualityReps, { optional: 1 }), {
            notes: [QUALITY_NOTE],
          }),
        ),
        superset(
          'a3',
          slot('dumbbell-shoulder-press', sets(3, reps(10, 12))),
          slot('seated-cable-row', sets(3, reps(10, 12))),
        ),
        single('a4', slot('dumbbell-lateral-raise', sets(3, reps(12, 15)))),
        superset(
          'a5',
          slot('cable-rope-triceps-pushdown', sets(3, reps(10, 12))),
          slot('dumbbell-hammer-curl', sets(3, reps(10, 12))),
        ),
      ],
    },
    {
      id: 'b',
      label: 'B',
      title: 'פלג גוף תחתון ובטן',
      focus: 'רגליים, ישבן ובטן',
      guidance: [],
      groups: [
        single('b1', slot('dumbbell-squat', sets(3, reps(10, 12)))),
        single('b2', slot('dumbbell-romanian-deadlift', sets(3, reps(10, 12)))),
        superset(
          'b3',
          slot('seated-leg-extension', sets(3, reps(12, 15))),
          slot('seated-leg-curl', sets(3, reps(12, 15))),
        ),
        superset(
          'b4',
          slot('hip-adduction-machine', sets(3, reps(15))),
          slot('hip-abduction-machine', sets(3, reps(15))),
        ),
        superset(
          'b5',
          slot('standing-calf-raise', sets(3, reps(15, 20))),
          slot('weighted-crunch', sets(3, reps(12, 15))),
        ),
        single(
          'b6',
          slot('forearm-plank', sets(3, seconds(45)), { optional: true, notes: [PLANK_NOTE] }),
        ),
      ],
    },
  ],
};

/** One full-body workout that can be repeated. It is workout A of the three-day variation. */
const fullBodyA = {
  id: 'a',
  label: 'A',
  title: 'דגש סקוואט',
  focus: 'כל הגוף',
  guidance: [],
  groups: [
    single('a1', slot('dumbbell-squat', sets(3, reps(8, 12)))),
    superset(
      'a2',
      slot('machine-chest-press', sets(3, reps(8, 12))),
      slot('seated-cable-row', sets(3, reps(8, 12))),
    ),
    superset(
      'a3',
      slot('dumbbell-lateral-raise', sets(3, reps(12, 15))),
      slot('seated-leg-curl', sets(3, reps(12, 15))),
    ),
    superset(
      'a4',
      slot('cable-rope-triceps-pushdown', sets(3, reps(10, 12))),
      slot('standing-cable-biceps-curl', sets(3, reps(10, 12))),
    ),
    single('a5', slot('weighted-crunch', sets(3, reps(12, 15)))),
  ],
};

export const fullBodyProgramSource = {
  schemaVersion: 1,
  id: 'full-body',
  version: 1,
  name: { he: 'גוף מלא', en: 'Full body (single workout)' },
  guidance: [
    'אימון אחד שעובד על כל הגוף ואפשר לחזור עליו בכל פעם.',
    'בסופר־סט עוברים בין שני התרגילים ללא מנוחה מתוכננת, ואז נחים 60–90 שניות.',
    'בצע חימום לפני האימון ושמור על טכניקה; השאר בדרך כלל 1–2 חזרות ברזרבה.',
  ],
  days: [{ ...fullBodyA, title: 'כל הגוף' }],
};

export const fullBodyAbcProgramSource = {
  schemaVersion: 1,
  id: 'full-body-abc',
  version: 1,
  name: { he: 'גוף מלא A/B/C', en: 'Full body A/B/C' },
  guidance: [
    'שלושה אימוני גוף מלא שונים. כל אחד עובד על כל הגוף, בדגש אחר.',
    'בוחרים בכל פעם את האימון שמתאים, בלי סדר או לוח זמנים קבועים.',
    'בסופר־סט עוברים בין שני התרגילים ללא מנוחה מתוכננת, ואז נחים 60–90 שניות.',
    'בצע חימום לפני האימון ושמור על טכניקה; השאר בדרך כלל 1–2 חזרות ברזרבה.',
  ],
  days: [
    fullBodyA,
    {
      id: 'b',
      label: 'B',
      title: 'דגש ציר ירך ודחיפה ומשיכה אנכיות',
      focus: 'כל הגוף',
      guidance: [],
      groups: [
        single('b1', slot('dumbbell-romanian-deadlift', sets(3, reps(8, 12)))),
        superset(
          'b2',
          slot('dumbbell-shoulder-press', sets(3, reps(8, 12))),
          slot('pull-up-or-lat-pulldown', sets(3, qualityReps), { notes: [QUALITY_NOTE] }),
        ),
        superset(
          'b3',
          slot('seated-leg-extension', sets(3, reps(12, 15))),
          slot('pec-deck-fly', sets(3, reps(12, 15))),
        ),
        single('b4', slot('dumbbell-hammer-curl', sets(3, reps(10, 12)))),
        single('b5', slot('standing-calf-raise', sets(3, reps(15, 20)))),
        single('b6', slot('forearm-plank', sets(3, seconds(45)))),
      ],
    },
    {
      id: 'c',
      label: 'C',
      title: 'דגש רגל אחת ושיפוע',
      focus: 'כל הגוף',
      guidance: [],
      groups: [
        single('c1', slot('dumbbell-forward-lunge', sets(3, reps(10, 12)), { perSide: 'leg' })),
        superset(
          'c2',
          slot('incline-dumbbell-press', sets(3, reps(8, 12))),
          slot('one-arm-dumbbell-rear-delt-row', sets(3, reps(10, 12)), { perSide: 'side' }),
        ),
        superset(
          'c3',
          slot('hip-adduction-machine', sets(3, reps(15))),
          slot('hip-abduction-machine', sets(3, reps(15))),
        ),
        superset(
          'c4',
          slot('straight-arm-cable-pulldown', sets(3, reps(10, 12))),
          slot('dumbbell-lateral-raise', sets(3, reps(10, 12))),
        ),
        single('c5', slot('weighted-crunch', sets(3, reps(12, 15)))),
      ],
    },
  ],
};
