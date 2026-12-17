import type { SetPrescription } from '../domain/program.ts';

// The fixed ABC program, transcribed from the owner's original workout page. Prescriptions and
// Hebrew guidance are preserved; behaviour that the page encoded in display text ("optional",
// "drop", "per side") is expressed as typed fields. Increase `version` when the content changes.

const range = (count: number) => Array.from({ length: count }, (_, index) => index + 1);

type SetTarget = SetPrescription['target'];

/** Builds `required` sets followed by `optional` ones. `dropOnLast` marks the last required set. */
function sets(
  required: number,
  target: SetTarget,
  { optional = 0, dropOnLast = false }: { optional?: number; dropOnLast?: boolean } = {},
): SetPrescription[] {
  return range(required + optional).map((position) => ({
    id: `set-${position}`,
    target,
    optional: position > required,
    drop: dropOnLast && position === required,
  }));
}

const reps = (min: number, max = min): SetTarget => ({ kind: 'reps', min, max });
const qualityReps: SetTarget = { kind: 'quality-reps' };
const seconds = (value: number): SetTarget => ({ kind: 'duration', seconds: value });

type SlotOptions = { optional?: boolean; perSide?: 'side' | 'leg'; notes?: string[] };

const slot = (exerciseId: string, prescription: SetPrescription[], options: SlotOptions = {}) => ({
  slotId: exerciseId,
  exerciseId,
  optional: options.optional ?? false,
  perSide: options.perSide ?? 'none',
  notes: options.notes ?? [],
  sets: prescription,
});

const SUPERSET_REST = { minSeconds: 60, maxSeconds: 90 };

export const abcProgramSource = {
  schemaVersion: 1,
  id: 'abc',
  version: 1,
  name: { he: 'אימון ABC', en: 'ABC training (push / pull / legs)' },
  guidance: [
    'שלושה ימי אימון לפי הסדר A, אחריו B ואחריו C. יעד משוער: 45–55 דקות.',
    'בסופר־סט עוברים בין שני התרגילים ללא מנוחה מתוכננת, ואז נחים 60–90 שניות.',
    'בתרגילים כבדים אפשר לנוח 2–3 דקות לפי הצורך.',
    'בצע חימום לפני האימון ושמור על טכניקה; השאר בדרך כלל 1–2 חזרות ברזרבה.',
    'בצע A, B ו־C בשלושה ימים רצופים פעם אחת בשבוע, ולאחריהם ארבעה ימי התאוששות.',
    'אם שלושה ימים רצופים פוגעים בהתאוששות, הוסף יום מנוחה.',
  ],
  days: [
    {
      id: 'a',
      label: 'A',
      title: 'דחיפה',
      focus: 'חזה, כתפיים, יד אחורית',
      guidance: [],
      groups: [
        {
          id: 'a1',
          kind: 'single',
          rest: null,
          exercises: [slot('machine-chest-press', sets(3, reps(8, 12), { optional: 1 }))],
        },
        {
          id: 'a2',
          kind: 'superset',
          rest: SUPERSET_REST,
          exercises: [
            slot('incline-machine-chest-press', sets(3, reps(10, 12))),
            slot('dumbbell-lateral-raise', sets(3, reps(10, 12))),
          ],
        },
        {
          id: 'a3',
          kind: 'single',
          rest: null,
          exercises: [slot('pec-deck-fly', sets(3, reps(12, 15)))],
        },
        {
          id: 'a4',
          kind: 'drop-set',
          rest: null,
          exercises: [
            slot('cable-rope-triceps-pushdown', sets(3, reps(10, 12), { dropOnLast: true }), {
              notes: ['בסט האחרון הפחת משקל מיד והמשך בשליטה.'],
            }),
          ],
        },
      ],
    },
    {
      id: 'b',
      label: 'B',
      title: 'משיכה',
      focus: 'גב, כתף אחורית, יד קדמית ובטן',
      guidance: [
        'בסופר־סט של שתי החתירות השתמש במשקל מתון בחתירה השנייה; נוח 90–120 שניות לפי הצורך.',
      ],
      groups: [
        {
          id: 'b1',
          kind: 'single',
          rest: null,
          exercises: [
            slot('pull-up-or-lat-pulldown', sets(3, qualityReps, { optional: 1 }), {
              notes: ['השאר 1–2 חזרות ברזרבה.'],
            }),
          ],
        },
        {
          id: 'b2',
          kind: 'superset',
          rest: { minSeconds: 90, maxSeconds: 120 },
          exercises: [
            slot('seated-cable-row', sets(3, reps(10, 12))),
            slot('one-arm-dumbbell-rear-delt-row', sets(3, reps(10, 12)), { perSide: 'side' }),
          ],
        },
        {
          id: 'b3',
          kind: 'superset',
          rest: SUPERSET_REST,
          exercises: [
            slot('straight-arm-cable-pulldown', sets(3, reps(10, 12))),
            slot('standing-cable-biceps-curl', sets(3, reps(10, 12))),
          ],
        },
        {
          id: 'b4',
          kind: 'superset',
          rest: SUPERSET_REST,
          exercises: [
            slot('dumbbell-hammer-curl', sets(3, reps(12, 15))),
            slot('weighted-crunch', sets(3, reps(12, 15))),
          ],
        },
      ],
    },
    {
      id: 'c',
      label: 'C',
      title: 'רגליים',
      focus: 'רגליים מלא ובטן',
      guidance: [
        'אם האחיזה עייפה ביום C הפחת משקל או דלג על הדדליפט.',
        'אם הבטן עייפה מיום B אפשר לוותר על הפלאנק ביום C.',
        'סאונה בסוף יום C היא אופציונלית; הקפד על שתייה וצא אם אתה חש סחרחורת.',
      ],
      groups: [
        {
          id: 'c1',
          kind: 'single',
          rest: null,
          exercises: [slot('dumbbell-forward-lunge', sets(3, reps(10, 12)), { perSide: 'leg' })],
        },
        {
          id: 'c2',
          kind: 'superset',
          rest: SUPERSET_REST,
          exercises: [
            slot('seated-leg-extension', sets(3, reps(12, 15), { optional: 1 })),
            slot('seated-leg-curl', sets(3, reps(12, 15), { optional: 1 })),
          ],
        },
        {
          id: 'c3',
          kind: 'superset',
          rest: SUPERSET_REST,
          exercises: [
            slot('hip-adduction-machine', sets(3, reps(15))),
            slot('hip-abduction-machine', sets(3, reps(15))),
          ],
        },
        {
          id: 'c4',
          kind: 'superset',
          rest: SUPERSET_REST,
          exercises: [
            slot('standing-calf-raise', sets(3, reps(15, 20))),
            slot('forearm-plank', sets(3, seconds(45)), {
              optional: true,
              notes: ['דלג אם הבטן עייפה מיום B.'],
            }),
          ],
        },
        {
          id: 'c5',
          kind: 'single',
          rest: null,
          exercises: [
            slot('dumbbell-romanian-deadlift', sets(3, reps(10, 12)), {
              optional: true,
              notes: ['בצע רק אם הטכניקה נשארת טובה; אפשר להקדים לפני המכונות אם עייפים.'],
            }),
          ],
        },
      ],
    },
  ],
};
