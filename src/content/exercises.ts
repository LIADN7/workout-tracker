// Reusable exercise library. Entries know nothing about programs, sets or ordering, so any
// future program can reference them by id. Names and cues of the first twenty exercises come from
// the owner's original page and are never changed; their ids are permanent.
// Image provenance and licences: docs/exercise-images.md.

import type { EquipmentId, MuscleId } from '../domain/exercise.ts';

type LoadMode = 'external' | 'bodyweight-or-external' | 'bodyweight';

const load = (mode: LoadMode, comparable = true) => ({ mode, comparable });

/** Educational muscle classification: what the movement mainly trains, and what helps. */
const muscles = (primary: MuscleId[], secondary: MuscleId[] = []) => ({ primary, secondary });
const equipment = (...items: EquipmentId[]) => items;

/** Start and end positions, stored as `<exercise id>-1.<type>` and `<exercise id>-2.<type>`. */
const twoFrames = (
  id: string,
  name: string,
  { caveat = null, type = 'svg' }: { caveat?: string | null; type?: 'svg' | 'gif' } = {},
) => ({
  frames: [
    { file: `${id}-1.${type}`, alt: `${name}: תנוחת התחלה` },
    { file: `${id}-2.${type}`, alt: `${name}: תנוחת סיום` },
  ],
  caveat,
});

export const exerciseSource = [
  {
    id: 'machine-chest-press',
    name: { he: 'לחיצת חזה בישיבה במכונה', en: 'Machine chest press' },
    cues: ['כוון ידיות לגובה מרכז החזה.'],
    load: load('external'),
    muscles: muscles(['chest'], ['front-delts', 'triceps']),
    equipment: equipment('machine'),
    measure: 'reps',
    media: twoFrames('machine-chest-press', 'לחיצת חזה בישיבה במכונה'),
  },
  {
    id: 'incline-machine-chest-press',
    name: { he: 'לחיצת חזה בשיפוע / כתפיים', en: 'Incline machine chest press' },
    cues: ['סוג המכונה המדויק דורש אימות.'],
    load: load('external'),
    muscles: muscles(['chest', 'front-delts'], ['triceps']),
    equipment: equipment('machine'),
    measure: 'reps',
    media: twoFrames('incline-machine-chest-press', 'לחיצת חזה בשיפוע'),
  },
  {
    id: 'dumbbell-lateral-raise',
    name: { he: 'הרחקת כתפיים לצדדים', en: 'Dumbbell lateral raise' },
    cues: ['הרם לצדדים בשליטה.'],
    load: load('external'),
    muscles: muscles(['side-delts'], ['traps']),
    equipment: equipment('dumbbell'),
    measure: 'reps',
    media: twoFrames('dumbbell-lateral-raise', 'הרחקת כתפיים לצדדים'),
  },
  {
    id: 'pec-deck-fly',
    name: { he: 'פרפר לחזה במכונה', en: 'Pec deck fly' },
    cues: ['קרב את הזרועות מול החזה.'],
    load: load('external'),
    muscles: muscles(['chest'], ['front-delts']),
    equipment: equipment('machine'),
    measure: 'reps',
    media: twoFrames('pec-deck-fly', 'פרפר לחזה במכונה'),
  },
  {
    id: 'cable-rope-triceps-pushdown',
    name: { he: 'פשיטת מרפקים בחבל', en: 'Cable rope triceps pushdown' },
    cues: [],
    load: load('external'),
    muscles: muscles(['triceps']),
    equipment: equipment('cable'),
    measure: 'reps',
    media: twoFrames('cable-rope-triceps-pushdown', 'פשיטת מרפקים בחבל'),
  },
  {
    id: 'pull-up-or-lat-pulldown',
    name: { he: 'מתח / פולי עליון', en: 'Pull up / lat pulldown' },
    cues: ['אפשר לעבור לפולי עליון.'],
    // Added kilograms on a pull-up and the stack of a pulldown are different things.
    load: load('bodyweight-or-external', false),
    muscles: muscles(['lats'], ['biceps', 'upper-back', 'rear-delts']),
    equipment: equipment('bodyweight', 'cable'),
    measure: 'reps',
    media: {
      frames: [
        { file: 'pull-up-or-lat-pulldown-1.svg', alt: 'מתח: תלייה בידיים ישרות' },
        { file: 'pull-up-or-lat-pulldown-2.svg', alt: 'מתח: הגוף למעלה, הסנטר ליד המוט' },
        { file: 'pull-up-or-lat-pulldown-3.svg', alt: 'פולי עליון: ידיים ישרות למעלה' },
        { file: 'pull-up-or-lat-pulldown-4.svg', alt: 'פולי עליון: המוט משוך למטה' },
      ],
      caveat: null,
    },
  },
  {
    id: 'seated-cable-row',
    name: { he: 'חתירה בישיבה', en: 'Seated cable row' },
    cues: ['משוך מרפקים לאחור.'],
    load: load('external'),
    muscles: muscles(['upper-back', 'lats'], ['biceps', 'rear-delts']),
    equipment: equipment('cable'),
    measure: 'reps',
    media: twoFrames('seated-cable-row', 'חתירה בישיבה'),
  },
  {
    id: 'one-arm-dumbbell-rear-delt-row',
    name: {
      he: 'חתירה ביד אחת במרפק פתוח עם תמיכת ספסל',
      en: 'One arm dumbbell rear delt row, flat bench, elbow out',
    },
    cues: [
      'תמוך ביד ובברך בספסל יציב, שמור גב ניטרלי ומשוך מרפק הצידה לכיוון קו הכתף במשקל קל, ללא סיבוב הגו.',
    ],
    load: load('external'),
    muscles: muscles(['rear-delts', 'upper-back'], ['biceps', 'lats']),
    equipment: equipment('dumbbell'),
    measure: 'reps',
    media: twoFrames('one-arm-dumbbell-rear-delt-row', 'חתירה ביד אחת במרפק פתוח'),
  },
  {
    id: 'straight-arm-cable-pulldown',
    name: { he: 'הורדת ידיים ישרות בפולי', en: 'Straight arm cable pulldown' },
    cues: ['פולי עליון, מרפקים מעט כפופים וקבועים, משוך לכיוון הירכיים ללא תנופה.'],
    load: load('external'),
    muscles: muscles(['lats'], ['triceps', 'rear-delts']),
    equipment: equipment('cable'),
    measure: 'reps',
    media: twoFrames('straight-arm-cable-pulldown', 'הורדת ידיים ישרות בפולי'),
  },
  {
    id: 'standing-cable-biceps-curl',
    name: { he: 'כפיפת מרפקים בפולי', en: 'Standing cable biceps curl' },
    cues: ['פולי תחתון, מרפקים לצד הגוף. החלף גובה ומשקל בבטחה.'],
    load: load('external'),
    muscles: muscles(['biceps'], ['forearms']),
    equipment: equipment('cable'),
    measure: 'reps',
    media: twoFrames('standing-cable-biceps-curl', 'כפיפת מרפקים בפולי'),
  },
  {
    id: 'dumbbell-hammer-curl',
    name: { he: 'כפיפת מרפקים באחיזת פטיש', en: 'Dumbbell hammer curl' },
    cues: ['כפות ידיים זו מול זו, ללא תנופה.'],
    load: load('external'),
    muscles: muscles(['biceps'], ['forearms']),
    equipment: equipment('dumbbell'),
    measure: 'reps',
    media: twoFrames('dumbbell-hammer-curl', 'כפיפת מרפקים באחיזת פטיש'),
  },
  {
    id: 'weighted-crunch',
    name: { he: 'כפיפות בטן עם משקולת', en: 'Weighted crunch, dumbbell on chest' },
    cues: ['החזק משקולת צמודה לחזה וכופף את הגו ללא משיכה בצוואר.'],
    load: load('external'),
    muscles: muscles(['abs']),
    equipment: equipment('dumbbell'),
    measure: 'reps',
    media: twoFrames('weighted-crunch', 'כפיפות בטן', {
      caveat: 'באיור אין משקולת והרגליים על ספסל. בתוכנית מחזיקים משקולת צמודה לחזה.',
    }),
  },
  {
    id: 'dumbbell-forward-lunge',
    name: { he: 'לאנג׳ים עם משקולות או חופשי', en: 'Dumbbell forward lunge' },
    cues: ['רד בשליטה ושמור על שיווי משקל.'],
    load: load('bodyweight-or-external'),
    muscles: muscles(['quads', 'glutes'], ['hamstrings', 'adductors', 'calves']),
    equipment: equipment('dumbbell', 'bodyweight'),
    measure: 'reps',
    media: twoFrames('dumbbell-forward-lunge', 'לאנג׳ עם משקולות'),
  },
  {
    id: 'seated-leg-extension',
    name: { he: 'פשיטת ברכיים בישיבה', en: 'Seated leg extension' },
    cues: ['יישר ברכיים בשליטה.'],
    load: load('external'),
    muscles: muscles(['quads']),
    equipment: equipment('machine'),
    measure: 'reps',
    media: twoFrames('seated-leg-extension', 'פשיטת ברכיים בישיבה'),
  },
  {
    id: 'seated-leg-curl',
    name: { he: 'כפיפת ברכיים בישיבה', en: 'Seated leg curl' },
    cues: ['כופף ברכיים נגד ההתנגדות.'],
    load: load('external'),
    muscles: muscles(['hamstrings'], ['calves']),
    equipment: equipment('machine'),
    measure: 'reps',
    media: twoFrames('seated-leg-curl', 'כפיפת ברכיים בישיבה'),
  },
  {
    id: 'hip-adduction-machine',
    name: { he: 'קירוב ירכיים במכונה', en: 'Hip adduction machine' },
    cues: ['קרב ירכיים למרכז.'],
    load: load('external'),
    muscles: muscles(['adductors']),
    equipment: equipment('machine'),
    measure: 'reps',
    media: twoFrames('hip-adduction-machine', 'קירוב ירכיים במכונה', { type: 'gif' }),
  },
  {
    id: 'hip-abduction-machine',
    name: { he: 'הרחקת ירכיים במכונה', en: 'Hip abduction machine' },
    cues: ['פתח ירכיים החוצה.'],
    load: load('external'),
    muscles: muscles(['abductors'], ['glutes']),
    equipment: equipment('machine'),
    measure: 'reps',
    media: twoFrames('hip-abduction-machine', 'הרחקת ירכיים במכונה', { type: 'gif' }),
  },
  {
    id: 'standing-calf-raise',
    name: { he: 'הרמת עקבים', en: 'Standing calf raise' },
    cues: ['עלה על קצות האצבעות בשליטה.'],
    load: load('bodyweight-or-external'),
    muscles: muscles(['calves']),
    equipment: equipment('machine', 'bodyweight'),
    measure: 'reps',
    media: twoFrames('standing-calf-raise', 'הרמת עקבים', {
      caveat: 'באיור: ביצוע במכונה. תנועת העקבים זהה גם עם משקולות או ללא משקל.',
    }),
  },
  {
    id: 'forearm-plank',
    name: { he: 'פלאנק', en: 'Forearm plank' },
    cues: ['שמור גוף בקו ישר.'],
    load: load('bodyweight'),
    muscles: muscles(['abs'], ['obliques', 'lower-back', 'glutes']),
    equipment: equipment('bodyweight'),
    measure: 'duration',
    media: {
      frames: [{ file: 'forearm-plank-1.svg', alt: 'פלאנק על האמות, הגוף בקו ישר' }],
      caveat: null,
    },
  },
  {
    id: 'dumbbell-romanian-deadlift',
    name: { he: 'דדליפט רומני עם משקולות', en: 'Dumbbell Romanian deadlift' },
    cues: ['דחוף אגן לאחור, ברכיים מעט כפופות, גב ניטרלי ומשקולות קרובות לרגליים.'],
    load: load('external'),
    muscles: muscles(['hamstrings', 'glutes'], ['lower-back', 'forearms', 'traps']),
    equipment: equipment('dumbbell'),
    measure: 'reps',
    media: twoFrames('dumbbell-romanian-deadlift', 'דדליפט רומני', {
      caveat: 'באיור: ביצוע עם מוט. בתוכנית מחזיקים משקולת בכל יד, קרוב לרגליים.',
    }),
  },
  // ---- Added in Batch 6: names and cues are drafts for the owner's review. ----
  // Chest
  {
    id: 'barbell-bench-press',
    name: { he: 'לחיצת חזה עם מוט', en: 'Barbell bench press' },
    cues: [
      'שכב עם העיניים מתחת למוט, כפות רגליים יציבות על הרצפה ושכמות צמודות לספסל.',
      'הורד את המוט בשליטה לאמצע החזה ודחוף חזרה למעלה.',
      'במשקל כבד בצע עם מלווה או במתקן עם מעצורי בטיחות.',
    ],
    load: load('external'),
    muscles: muscles(['chest'], ['front-delts', 'triceps']),
    equipment: equipment('barbell'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'barbell-bench-press-1.svg',
          alt: 'לחיצת חזה עם מוט: שכיבה על ספסל, המוט נוגע בחזה',
        },
        { file: 'barbell-bench-press-2.svg', alt: 'לחיצת חזה עם מוט: זרועות ישרות, המוט מעל החזה' },
      ],
      caveat: null,
    },
  },
  {
    id: 'dumbbell-bench-press',
    name: { he: 'לחיצת חזה עם משקולות', en: 'Dumbbell bench press' },
    cues: [
      'שכב על הספסל עם משקולת בכל יד מעל החזה.',
      'הורד את המשקולות לצדי החזה בשליטה ודחוף למעלה עד יישור כמעט מלא.',
      'שמור על כפות רגליים יציבות וגב צמוד לספסל.',
    ],
    load: load('external'),
    muscles: muscles(['chest'], ['front-delts', 'triceps']),
    equipment: equipment('dumbbell'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'dumbbell-bench-press-1.svg',
          alt: 'לחיצת חזה עם משקולות: משקולות בגובה החזה, מרפקים כפופים',
        },
        {
          file: 'dumbbell-bench-press-2.svg',
          alt: 'לחיצת חזה עם משקולות: זרועות ישרות, משקולות מעל החזה',
        },
      ],
      caveat: null,
    },
  },
  {
    id: 'incline-dumbbell-press',
    name: { he: 'לחיצת חזה בשיפוע עם משקולות', en: 'Incline dumbbell press' },
    cues: [
      'כוון את הספסל לשיפוע מתון.',
      'הורד את המשקולות לצדי החזה העליון ודחוף למעלה בשליטה.',
      'שמור על מרפקים בזווית נוחה, לא צמודים לגוף ולא פתוחים לגמרי.',
    ],
    load: load('external'),
    muscles: muscles(['chest'], ['front-delts', 'triceps']),
    equipment: equipment('dumbbell'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'incline-dumbbell-press-1.svg',
          alt: 'לחיצת חזה בשיפוע עם משקולות: ספסל משופע, משקולות בגובה החזה העליון',
        },
        {
          file: 'incline-dumbbell-press-2.svg',
          alt: 'לחיצת חזה בשיפוע עם משקולות: זרועות ישרות, משקולות מעל החזה',
        },
      ],
      caveat: null,
    },
  },
  {
    id: 'push-up',
    name: { he: 'שכיבות סמיכה', en: 'Push-up' },
    cues: [
      'ידיים מעט רחבות מהכתפיים וגוף בקו ישר מהראש ועד העקבים.',
      'רד עד שהחזה קרוב לרצפה ודחוף חזרה למעלה.',
      'אם קשה, אפשר לבצע עם ברכיים על הרצפה או עם ידיים על משטח גבוה.',
    ],
    load: load('bodyweight-or-external'),
    muscles: muscles(['chest'], ['triceps', 'front-delts', 'abs']),
    equipment: equipment('bodyweight'),
    measure: 'reps',
    media: {
      frames: [
        { file: 'push-up-1.svg', alt: 'שכיבות סמיכה: תמיכה על כפות הידיים, זרועות ישרות' },
        { file: 'push-up-2.svg', alt: 'שכיבות סמיכה: החזה סמוך לרצפה, מרפקים כפופים' },
      ],
      caveat: null,
    },
  },
  {
    id: 'dumbbell-fly',
    name: { he: 'פרפר עם משקולות', en: 'Dumbbell fly' },
    cues: [
      'שכב על הספסל עם משקולות מעל החזה ומרפקים מעט כפופים וקבועים.',
      'פתח את הזרועות לצדדים בקשת עד תחושת מתיחה בחזה, וחזור באותה קשת.',
      'בחר משקל קל יחסית ובצע בשליטה.',
    ],
    load: load('external'),
    muscles: muscles(['chest'], ['front-delts']),
    equipment: equipment('dumbbell'),
    measure: 'reps',
    media: {
      frames: [
        { file: 'dumbbell-fly-1.svg', alt: 'פרפר עם משקולות: משקולות מעל החזה, זרועות כמעט ישרות' },
        {
          file: 'dumbbell-fly-2.svg',
          alt: 'פרפר עם משקולות: זרועות פרושות לצדדים, מרפקים מעט כפופים',
        },
      ],
      caveat: null,
    },
  },
  {
    id: 'cable-crossover',
    name: { he: 'קרוס אובר בפולי', en: 'Cable crossover' },
    cues: [
      'עמוד בין שני פולי עליונים, צעד קדימה ושמור על גו מעט נוטה.',
      'משוך את הידיות בקשת עד שהן נפגשות מול הגוף, מרפקים מעט כפופים.',
      'חזור לאט וללא תנופה.',
    ],
    load: load('external'),
    muscles: muscles(['chest'], ['front-delts']),
    equipment: equipment('cable'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'cable-crossover-1.svg',
          alt: 'קרוס אובר בפולי: גוף נוטה קדימה, זרועות פרושות לצדדים',
        },
        { file: 'cable-crossover-2.svg', alt: 'קרוס אובר בפולי: הידיים נפגשות מול הירכיים' },
      ],
      caveat: null,
    },
  },
  // Back
  {
    id: 'barbell-deadlift',
    name: { he: 'דדליפט עם מוט', en: 'Barbell deadlift' },
    cues: [
      'המוט מעל אמצע כף הרגל, אחיזה מעט רחבה מהברכיים וגב ניטרלי.',
      'דחוף בעקבים והרם את המוט צמוד לרגליים עד עמידה זקופה.',
      'הורד בשליטה באותו מסלול. התחל במשקל קל ושמור על טכניקה.',
    ],
    load: load('external'),
    muscles: muscles(['glutes', 'hamstrings', 'lower-back'], ['quads', 'traps', 'forearms']),
    equipment: equipment('barbell'),
    measure: 'reps',
    media: {
      frames: [
        { file: 'barbell-deadlift-1.svg', alt: 'דדליפט עם מוט: המוט נמוך ליד הרגליים, גב ישר' },
        { file: 'barbell-deadlift-2.svg', alt: 'דדליפט עם מוט: עמידה זקופה, המוט מול הירכיים' },
      ],
      caveat: null,
    },
  },
  {
    id: 'reverse-grip-barbell-row',
    name: { he: 'חתירה עם מוט באחיזה הפוכה', en: 'Reverse-grip barbell row' },
    cues: [
      'אחיזה הפוכה (כפות ידיים כלפי מעלה) ברוחב כתפיים, גו נוטה קדימה וגב ניטרלי.',
      'משוך את המוט לכיוון הבטן התחתונה והצמד את השכמות.',
      'הורד בשליטה בלי לעגל את הגב.',
    ],
    load: load('external'),
    muscles: muscles(['lats', 'upper-back'], ['biceps', 'rear-delts']),
    equipment: equipment('barbell'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'reverse-grip-barbell-row-1.svg',
          alt: 'חתירה עם מוט באחיזה הפוכה: אחיזה הפוכה, גו מוטה והמוט תלוי',
        },
        {
          file: 'reverse-grip-barbell-row-2.svg',
          alt: 'חתירה עם מוט באחיזה הפוכה: המוט נמשך אל הבטן התחתונה',
        },
      ],
      caveat: null,
    },
  },
  {
    id: 't-bar-row',
    name: { he: 'חתירה במוט T', en: 'T-bar row' },
    cues: [
      'עמוד מעל המתקן עם ברכיים מעט כפופות, גו נוטה וגב ניטרלי.',
      'משוך את הידיות לכיוון החזה התחתון כשהמרפקים קרובים לגוף.',
      'הורד בשליטה וללא תנופה.',
    ],
    load: load('external'),
    muscles: muscles(['upper-back', 'lats'], ['biceps', 'rear-delts']),
    equipment: equipment('barbell', 'machine'),
    measure: 'reps',
    media: {
      frames: [
        { file: 't-bar-row-1.svg', alt: 'חתירה במוט T: גו מוטה, זרועות ישרות על ידית ה-T' },
        { file: 't-bar-row-2.svg', alt: 'חתירה במוט T: הידית נמשכת אל החזה' },
      ],
      caveat: null,
    },
  },
  {
    id: 'close-grip-lat-pulldown',
    name: { he: 'פולי עליון באחיזה צרה', en: 'Close-grip lat pulldown' },
    cues: [
      'אחוז בידית צרה וישב עם הירכיים יציבות מתחת לכרית.',
      'משוך את הידית אל החזה העליון תוך הורדת המרפקים לצדי הגוף.',
      'החזר למעלה לאט עד יישור הזרועות.',
    ],
    load: load('external'),
    muscles: muscles(['lats'], ['biceps']),
    equipment: equipment('cable'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'close-grip-lat-pulldown-1.svg',
          alt: 'פולי עליון באחיזה צרה: ישיבה, זרועות ישרות מעל הראש, ידית V',
        },
        {
          file: 'close-grip-lat-pulldown-2.svg',
          alt: 'פולי עליון באחיזה צרה: הידית נמשכת אל החזה העליון',
        },
      ],
      caveat: null,
    },
  },
  {
    id: 'back-extension',
    name: { he: 'פשיטת גו (היפראקסטנשן)', en: 'Back extension' },
    cues: [
      'הצמד את הירכיים לכרית, כפות רגליים יציבות והגו יורד בשליטה.',
      'הרם את הגו עד קו ישר עם הרגליים, בלי להקשית יתר על המידה.',
      'בצע בקצב איטי וללא תנופה.',
    ],
    load: load('bodyweight-or-external'),
    muscles: muscles(['lower-back'], ['glutes', 'hamstrings']),
    equipment: equipment('bodyweight'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'back-extension-1.svg',
          alt: 'פשיטת גו (היפראקסטנשן): גוף ישר על ספסל היפראקסטנשן',
        },
        { file: 'back-extension-2.svg', alt: 'פשיטת גו (היפראקסטנשן): פלג גוף עליון מורד מטה' },
      ],
      caveat: null,
    },
  },
  // Shoulders
  {
    id: 'dumbbell-shoulder-press',
    name: { he: 'לחיצת כתפיים עם משקולות', en: 'Dumbbell shoulder press' },
    cues: [
      'שב עם גב נתמך ומשקולות בגובה הכתפיים.',
      'דחוף למעלה עד יישור כמעט מלא והורד בשליטה.',
      'שמור על בטן מעט מתוחה, בלי להקשית את הגב.',
    ],
    load: load('external'),
    muscles: muscles(['front-delts', 'side-delts'], ['triceps']),
    equipment: equipment('dumbbell'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'dumbbell-shoulder-press-1.svg',
          alt: 'לחיצת כתפיים עם משקולות: ישיבה, משקולות בגובה הכתפיים',
        },
        {
          file: 'dumbbell-shoulder-press-2.svg',
          alt: 'לחיצת כתפיים עם משקולות: זרועות ישרות, משקולות מעל הראש',
        },
      ],
      caveat: null,
    },
  },
  {
    id: 'barbell-overhead-press',
    name: { he: 'לחיצת כתפיים עם מוט', en: 'Barbell overhead press' },
    cues: [
      'אחוז במוט ברוחב כתפיים והתחל בגובה הכתפיים.',
      'דחוף את המוט ישר מעל הראש, תוך הזזת הראש מעט אחורה ואז קדימה.',
      'שמור על בטן וישבן מתוחים, בלי להקשית את הגב התחתון.',
    ],
    load: load('external'),
    muscles: muscles(['front-delts'], ['side-delts', 'triceps']),
    equipment: equipment('barbell'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'barbell-overhead-press-1.svg',
          alt: 'לחיצת כתפיים עם מוט: ישיבה, המוט בגובה הכתפיים',
        },
        {
          file: 'barbell-overhead-press-2.svg',
          alt: 'לחיצת כתפיים עם מוט: זרועות ישרות, המוט מעל הראש',
        },
      ],
      caveat: 'באיור: ביצוע בישיבה על ספסל. בתוכנית: לחיצה מעל הראש בעמידה.',
    },
  },
  {
    id: 'machine-shoulder-press',
    name: { he: 'לחיצת כתפיים במכונה', en: 'Machine shoulder press' },
    cues: [
      'כוון את הכיסא כך שהידיות יהיו בגובה הכתפיים.',
      'דחוף למעלה עד יישור כמעט מלא והורד בשליטה.',
      'שמור על גב צמוד למשענת לאורך כל התנועה.',
    ],
    load: load('external'),
    muscles: muscles(['front-delts'], ['side-delts', 'triceps']),
    equipment: equipment('machine'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'machine-shoulder-press-1.svg',
          alt: 'לחיצת כתפיים במכונה: ישיבה במכונה, הידיות בגובה הכתפיים',
        },
        { file: 'machine-shoulder-press-2.svg', alt: 'לחיצת כתפיים במכונה: זרועות ישרות מעל הראש' },
      ],
      caveat: null,
    },
  },
  {
    id: 'dumbbell-front-raise',
    name: { he: 'הרמה קדמית עם משקולות', en: 'Dumbbell front raise' },
    cues: [
      'עמוד זקוף עם משקולות לפני הירכיים.',
      'הרם ישר קדימה עד גובה הכתפיים והורד לאט.',
      'בלי תנופה ובלי להישען אחורה.',
    ],
    load: load('external'),
    muscles: muscles(['front-delts'], ['side-delts']),
    equipment: equipment('dumbbell'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'dumbbell-front-raise-1.svg',
          alt: 'הרמה קדמית עם משקולות: שתי משקולות מול הירכיים',
        },
        {
          file: 'dumbbell-front-raise-2.svg',
          alt: 'הרמה קדמית עם משקולות: משקולת אחת מורמת קדימה עד גובה החזה',
        },
      ],
      caveat: 'באיור: הרמה לסירוגין בזרוע אחת. אפשר גם בשתי הזרועות יחד.',
    },
  },
  {
    id: 'rear-delt-raise',
    name: { he: 'הרמה לאחור לכתף אחורית על ספסל משופע', en: 'Chest-supported rear delt raise' },
    cues: [
      'שכב עם החזה והראש על ספסל משופע, משקולת בכל יד והזרועות תלויות כלפי מטה.',
      'הרם את המשקולות לצדדים עם מרפקים מעט כפופים, עד גובה הכתפיים.',
      'השתמש במשקל קל ובתנועה איטית.',
    ],
    load: load('external'),
    muscles: muscles(['rear-delts'], ['upper-back']),
    equipment: equipment('dumbbell'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'rear-delt-raise-1.svg',
          alt: 'הרמה לאחור לכתף אחורית: כפיפה קדימה, החזה על ספסל, משקולות תלויות',
        },
        { file: 'rear-delt-raise-2.svg', alt: 'הרמה לאחור לכתף אחורית: הזרועות מורמות לצדדים' },
      ],
      caveat: null,
    },
  },
  {
    id: 'barbell-shrug',
    name: { he: 'שרוגס עם מוט', en: 'Barbell shrug' },
    cues: [
      'עמוד זקוף עם מוט לפני הירכיים ואחיזה ברוחב כתפיים.',
      'הרם את הכתפיים לכיוון האוזניים, עצור לרגע והורד לאט.',
      'הזרועות נשארות ישרות, בלי לסובב את הכתפיים.',
    ],
    load: load('external'),
    muscles: muscles(['traps'], ['forearms']),
    equipment: equipment('barbell'),
    measure: 'reps',
    media: {
      frames: [
        { file: 'barbell-shrug-1.svg', alt: 'שרוגס עם מוט: עמידה, המוט מול הירכיים, כתפיים למטה' },
        { file: 'barbell-shrug-2.svg', alt: 'שרוגס עם מוט: כתפיים מורמות לכיוון האוזניים' },
      ],
      caveat: null,
    },
  },
  // Arms
  {
    id: 'barbell-curl',
    name: { he: 'כפיפת מרפקים עם מוט', en: 'Barbell curl' },
    cues: [
      'עמוד זקוף, אחיזה ברוחב כתפיים וכפות ידיים קדימה.',
      'כופף את המרפקים והרם את המוט כשהמרפקים צמודים לגוף.',
      'הורד בשליטה, בלי תנופה מהגב.',
    ],
    load: load('external'),
    muscles: muscles(['biceps'], ['forearms']),
    equipment: equipment('barbell'),
    measure: 'reps',
    media: {
      frames: [
        { file: 'barbell-curl-1.svg', alt: 'כפיפת מרפקים עם מוט: המוט מול הירכיים, זרועות ישרות' },
        {
          file: 'barbell-curl-2.svg',
          alt: 'כפיפת מרפקים עם מוט: המוט בגובה הכתפיים, מרפקים צמודים',
        },
      ],
      caveat: null,
    },
  },
  {
    id: 'dumbbell-biceps-curl',
    name: { he: 'כפיפת מרפקים עם משקולות', en: 'Dumbbell biceps curl' },
    cues: [
      'עמוד או שב עם משקולת בכל יד ומרפקים צמודים לגוף.',
      'כופף מרפק והרם את המשקולת, והורד לאט.',
      'אפשר לבצע בשתי הידיים יחד או לסירוגין, בלי תנופה.',
    ],
    load: load('external'),
    muscles: muscles(['biceps'], ['forearms']),
    equipment: equipment('dumbbell'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'dumbbell-biceps-curl-1.svg',
          alt: 'כפיפת מרפקים עם משקולות: משקולת בכל יד, הזרועות לצדי הגוף',
        },
        {
          file: 'dumbbell-biceps-curl-2.svg',
          alt: 'כפיפת מרפקים עם משקולות: שתי המשקולות בגובה הכתפיים',
        },
      ],
      caveat: null,
    },
  },
  {
    id: 'preacher-curl',
    name: { he: 'כפיפת מרפקים על ספסל פריצ׳ר', en: 'Preacher curl' },
    cues: [
      'הנח את הזרועות על הכרית כך שהמרפקים נשארים במקומם.',
      'כופף מרפקים והרם את המוט, והורד לאט עד יישור כמעט מלא.',
      'בחר משקל שמאפשר שליטה בכל התנועה.',
    ],
    load: load('external'),
    muscles: muscles(['biceps'], ['forearms']),
    equipment: equipment('barbell'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'preacher-curl-1.svg',
          alt: 'כפיפת מרפקים על ספסל פריצ׳ר: הזרועות ישרות על משענת הכפיפה',
        },
        {
          file: 'preacher-curl-2.svg',
          alt: 'כפיפת מרפקים על ספסל פריצ׳ר: המוט מורם לכיוון הכתפיים',
        },
      ],
      caveat: null,
    },
  },
  {
    id: 'lying-triceps-extension',
    name: { he: 'פשיטת מרפקים בשכיבה עם מוט', en: 'Lying triceps extension' },
    cues: [
      'שכב על ספסל עם מוט מעל החזה ואחיזה ברוחב כתפיים.',
      'כופף רק את המרפקים והורד את המוט לכיוון המצח, כשהמרפקים מכוונים למעלה.',
      'יישר חזרה בשליטה. בחר משקל מתון ובמשקל כבד בצע עם מלווה.',
    ],
    load: load('external'),
    muscles: muscles(['triceps']),
    equipment: equipment('barbell'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'lying-triceps-extension-1.svg',
          alt: 'פשיטת מרפקים בשכיבה עם מוט: שכיבה על ספסל, המוט מעל הפנים, זרועות ישרות',
        },
        {
          file: 'lying-triceps-extension-2.svg',
          alt: 'פשיטת מרפקים בשכיבה עם מוט: המוט מורד לכיוון המצח, מרפקים כפופים',
        },
      ],
      caveat: null,
    },
  },
  {
    id: 'overhead-triceps-extension',
    name: { he: 'פשיטת מרפקים מעל הראש עם משקולת', en: 'Overhead triceps extension' },
    cues: [
      'שב או עמוד עם משקולת אחת בשתי הידיים מעל הראש.',
      'כופף מרפקים והורד את המשקולת מאחורי הראש, כשהמרפקים מכוונים קדימה.',
      'יישר חזרה למעלה בלי להזיז את הזרועות העליונות.',
    ],
    load: load('external'),
    muscles: muscles(['triceps']),
    equipment: equipment('dumbbell'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'overhead-triceps-extension-1.svg',
          alt: 'פשיטת מרפקים מעל הראש עם משקולת: ישיבה, זרועות ישרות מעל הראש, משקולת אחת בשתי הידיים',
        },
        {
          file: 'overhead-triceps-extension-2.svg',
          alt: 'פשיטת מרפקים מעל הראש עם משקולת: המשקולת מורדת מאחורי הראש, מרפקים כפופים',
        },
      ],
      caveat: 'באיור: ביצוע בישיבה על ספסל. אפשר לבצע גם בעמידה.',
    },
  },
  {
    id: 'close-grip-bench-press',
    name: { he: 'לחיצת חזה באחיזה צרה', en: 'Close-grip bench press' },
    cues: [
      'אחיזה ברוחב כתפיים או מעט צרה יותר, מרפקים קרובים לגוף.',
      'הורד את המוט לחלק התחתון של החזה ודחוף למעלה.',
      'בצע בשליטה, ובמשקל כבד עם מלווה.',
    ],
    load: load('external'),
    muscles: muscles(['triceps'], ['chest', 'front-delts']),
    equipment: equipment('barbell'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'close-grip-bench-press-1.svg',
          alt: 'לחיצת חזה באחיזה צרה: אחיזה צרה, המוט נוגע בחזה',
        },
        {
          file: 'close-grip-bench-press-2.svg',
          alt: 'לחיצת חזה באחיזה צרה: זרועות ישרות, המוט מעל החזה',
        },
      ],
      caveat: null,
    },
  },
  // Legs
  {
    id: 'barbell-squat',
    name: { he: 'סקוואט עם מוט', en: 'Barbell squat' },
    cues: [
      'המוט נח על הגב העליון וכפות הרגליים ברוחב כתפיים או מעט יותר.',
      'רד בשליטה כשהברכיים בכיוון האצבעות והגב ניטרלי, ודחוף חזרה בעקבים.',
      'התחל במשקל קל, ובמשקל כבד בצע עם מתקן בטיחות או מלווה.',
    ],
    load: load('external'),
    muscles: muscles(['quads', 'glutes'], ['hamstrings', 'adductors']),
    equipment: equipment('barbell'),
    measure: 'reps',
    media: {
      frames: [
        { file: 'barbell-squat-1.svg', alt: 'סקוואט עם מוט: עמידה רחבה, המוט על הכתפיים' },
        { file: 'barbell-squat-2.svg', alt: 'סקוואט עם מוט: ירידה לעומק, המוט על הכתפיים' },
      ],
      caveat: 'באיור: עמידה רחבה מהרגיל. בתוכנית: עמידה ברוחב הכתפיים בערך.',
    },
  },
  {
    id: 'dumbbell-squat',
    name: { he: 'סקוואט עם משקולות', en: 'Dumbbell squat' },
    cues: [
      'החזק משקולת בכל יד לצדי הגוף, או משקולת אחת מול החזה.',
      'רד עם גב ניטרלי עד עומק נוח ודחוף חזרה בעקבים.',
      'הברכיים נעות בכיוון האצבעות.',
    ],
    load: load('external'),
    muscles: muscles(['quads', 'glutes'], ['hamstrings']),
    equipment: equipment('dumbbell'),
    measure: 'reps',
    media: {
      frames: [
        { file: 'dumbbell-squat-1.svg', alt: 'סקוואט עם משקולות: עמידה, משקולת בכל יד לצד הגוף' },
        { file: 'dumbbell-squat-2.svg', alt: 'סקוואט עם משקולות: ירידה לכריעה עם המשקולות' },
      ],
      caveat: null,
    },
  },
  {
    id: 'lying-leg-curl',
    name: { he: 'כפיפת ברכיים בשכיבה', en: 'Lying leg curl' },
    cues: [
      'שכב על הבטן עם הכרית מעל העקבים וירכיים צמודות לספסל.',
      'כופף ברכיים והרם את הכרית לכיוון הישבן.',
      'הורד לאט עד יישור כמעט מלא.',
    ],
    load: load('external'),
    muscles: muscles(['hamstrings'], ['calves']),
    equipment: equipment('machine'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'lying-leg-curl-1.svg',
          alt: 'כפיפת ברכיים בשכיבה: שכיבה על הבטן במכונה, רגליים ישרות',
        },
        { file: 'lying-leg-curl-2.svg', alt: 'כפיפת ברכיים בשכיבה: העקבים מקורבים לישבן' },
      ],
      caveat: null,
    },
  },
  {
    id: 'seated-calf-raise',
    name: { he: 'הרמת עקבים בישיבה', en: 'Seated calf raise' },
    cues: [
      'שב עם הברכיים מתחת לכרית והאצבעות על המשטח.',
      'הרם את העקבים גבוה, עצור לרגע והורד לאט עד מתיחה.',
      'בצע טווח תנועה מלא וללא קפיצות.',
    ],
    load: load('external'),
    muscles: muscles(['calves']),
    equipment: equipment('machine'),
    measure: 'reps',
    media: {
      frames: [
        { file: 'seated-calf-raise-1.svg', alt: 'הרמת עקבים בישיבה: ישיבה במכונה, עקבים למטה' },
        { file: 'seated-calf-raise-2.svg', alt: 'הרמת עקבים בישיבה: עקבים מורמים' },
      ],
      caveat: null,
    },
  },
  {
    id: 'dumbbell-step-up',
    name: { he: 'עלייה על ספסל עם משקולות', en: 'Dumbbell step-up' },
    cues: [
      'עמוד מול ספסל יציב עם משקולת בכל יד.',
      'דרוך על הספסל והתרומם עם הרגל הקדמית, ואז רד בשליטה.',
      'בצע חזרות לכל רגל ודחוף בעקב של הרגל שעל הספסל.',
    ],
    load: load('bodyweight-or-external'),
    muscles: muscles(['quads', 'glutes'], ['hamstrings']),
    equipment: equipment('dumbbell', 'bodyweight'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'dumbbell-step-up-1.svg',
          alt: 'עלייה על ספסל עם משקולות: עמידה ליד ספסל, משקולת בכל יד',
        },
        {
          file: 'dumbbell-step-up-2.svg',
          alt: 'עלייה על ספסל עם משקולות: רגל אחת על הספסל, הגוף עולה',
        },
      ],
      caveat: null,
    },
  },
  {
    id: 'glute-bridge',
    name: { he: 'גשר ישבן', en: 'Glute bridge' },
    cues: [
      'שכב על הגב עם ברכיים כפופות וכפות רגליים על הרצפה.',
      'דחוף בעקבים והרם את האגן עד קו ישר בין הכתפיים לברכיים.',
      'כווץ את הישבן למעלה והורד לאט.',
    ],
    load: load('bodyweight-or-external'),
    muscles: muscles(['glutes'], ['hamstrings', 'abs']),
    equipment: equipment('bodyweight'),
    measure: 'reps',
    media: {
      frames: [
        { file: 'glute-bridge-1.svg', alt: 'גשר ישבן: שכיבה על הגב, ברכיים כפופות' },
        { file: 'glute-bridge-2.svg', alt: 'גשר ישבן: האגן מורם, גוף בקו אחד' },
      ],
      caveat: null,
    },
  },
  // Core
  {
    id: 'cable-crunch',
    name: { he: 'כפיפות בטן בפולי', en: 'Cable crunch' },
    cues: [
      'כרע מול הפולי העליון כשהחבל מאחורי הראש.',
      'כופף את עמוד השדרה והורד את המרפקים לכיוון הברכיים.',
      'התנועה מהבטן ולא מהירכיים. חזור לאט.',
    ],
    load: load('external'),
    muscles: muscles(['abs']),
    equipment: equipment('cable'),
    measure: 'reps',
    media: {
      frames: [
        {
          file: 'cable-crunch-1.svg',
          alt: 'כפיפות בטן בפולי: ישיבה, הידיים מחזיקות את החבל ליד הראש',
        },
        { file: 'cable-crunch-2.svg', alt: 'כפיפות בטן בפולי: הגו מתכווץ קדימה ולמטה' },
      ],
      caveat: 'באיור: ביצוע בישיבה, הרגליים על הרצפה. בתוכנית: קראנץ׳ בפולי, בדרך כלל בכריעה.',
    },
  },
  {
    id: 'leg-raise',
    name: { he: 'הרמת רגליים בשכיבה', en: 'Lying leg raise' },
    cues: [
      'שכב על הגב עם ידיים לצדי הגוף או מתחת לישבן, וגב תחתון צמוד.',
      'הרם רגליים ישרות או מעט כפופות עד זווית ישרה והורד לאט.',
      'אל תיתן לגב התחתון להתקמר.',
    ],
    load: load('bodyweight'),
    muscles: muscles(['abs']),
    equipment: equipment('bodyweight'),
    measure: 'reps',
    media: {
      frames: [
        { file: 'leg-raise-1.svg', alt: 'הרמת רגליים בשכיבה: שכיבה על הגב, רגליים ישרות' },
        { file: 'leg-raise-2.svg', alt: 'הרמת רגליים בשכיבה: רגליים ישרות מורמות כלפי מעלה' },
      ],
      caveat: null,
    },
  },
  {
    id: 'side-plank',
    name: { he: 'פלאנק צידי', en: 'Side plank' },
    cues: [
      'שכב על הצד עם מרפק מתחת לכתף והרם את האגן.',
      'שמור על גוף בקו ישר מהראש ועד כפות הרגליים.',
      'החזק לפי הזמן שנקבע ובצע לשני הצדדים.',
    ],
    load: load('bodyweight'),
    muscles: muscles(['obliques'], ['abs', 'glutes']),
    equipment: equipment('bodyweight'),
    measure: 'duration',
    media: {
      frames: [{ file: 'side-plank-1.svg', alt: 'פלאנק צידי: פלאנק צידי על האמה, הגוף בקו ישר' }],
      caveat: null,
    },
  },
  // Without a suitable drawing: shown with text and the muscle map only.
  {
    id: 'leg-press',
    name: { he: 'לחיצת רגליים במכונה', en: 'Leg press' },
    cues: [
      'כוון את המושב כך שהברכיים כפופות בנוחות, וגב ואגן צמודים למשענת.',
      'דחוף את המשטח עד יישור כמעט מלא בלי לנעול את הברכיים, והחזר לאט.',
      'כפות הרגליים יציבות והאגן לא נתלש מהמושב.',
    ],
    load: load('external'),
    muscles: muscles(['quads', 'glutes'], ['hamstrings', 'adductors']),
    equipment: equipment('machine'),
    measure: 'reps',
    media: null,
  },
  {
    id: 'face-pull',
    name: { he: 'משיכת חבל אל הפנים בפולי', en: 'Face pull' },
    cues: [
      'הצב את הפולי בגובה הפנים עם חבל ואחוז בשתי הידיים.',
      'משוך את החבל לכיוון הפנים כשהמרפקים גבוהים ופתוחים.',
      'הצמד את השכמות והחזר לאט. השתמש במשקל קל ובשליטה.',
    ],
    load: load('external'),
    muscles: muscles(['rear-delts', 'upper-back'], ['traps']),
    equipment: equipment('cable'),
    measure: 'reps',
    media: null,
  },
  {
    id: 'hanging-leg-raise',
    name: { he: 'הרמת רגליים בתלייה', en: 'Hanging leg raise' },
    cues: [
      'תלה על מתח באחיזה יציבה וגוף שקט.',
      'הרם ברכיים או רגליים ישרות לכיוון החזה בלי להתנדנד.',
      'הורד בשליטה.',
    ],
    load: load('bodyweight'),
    muscles: muscles(['abs'], ['forearms']),
    equipment: equipment('bodyweight'),
    measure: 'reps',
    media: null,
  },
];
