// Reusable exercise library. Entries know nothing about programs, sets or ordering, so any
// future program can reference them by id. Names and cues come from the owner's original page.
// Image provenance and licences: docs/exercise-images.md.

type LoadMode = 'external' | 'bodyweight-or-external' | 'bodyweight';

const load = (mode: LoadMode, comparable = true) => ({ mode, comparable });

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
    media: twoFrames('machine-chest-press', 'לחיצת חזה בישיבה במכונה'),
  },
  {
    id: 'incline-machine-chest-press',
    name: { he: 'לחיצת חזה בשיפוע / כתפיים', en: 'Incline machine chest press' },
    cues: ['סוג המכונה המדויק דורש אימות.'],
    load: load('external'),
    media: twoFrames('incline-machine-chest-press', 'לחיצת חזה בשיפוע'),
  },
  {
    id: 'dumbbell-lateral-raise',
    name: { he: 'הרחקת כתפיים לצדדים', en: 'Dumbbell lateral raise' },
    cues: ['הרם לצדדים בשליטה.'],
    load: load('external'),
    media: twoFrames('dumbbell-lateral-raise', 'הרחקת כתפיים לצדדים'),
  },
  {
    id: 'pec-deck-fly',
    name: { he: 'פרפר לחזה במכונה', en: 'Pec deck fly' },
    cues: ['קרב את הזרועות מול החזה.'],
    load: load('external'),
    media: twoFrames('pec-deck-fly', 'פרפר לחזה במכונה'),
  },
  {
    id: 'cable-rope-triceps-pushdown',
    name: { he: 'פשיטת מרפקים בחבל', en: 'Cable rope triceps pushdown' },
    cues: [],
    load: load('external'),
    media: twoFrames('cable-rope-triceps-pushdown', 'פשיטת מרפקים בחבל'),
  },
  {
    id: 'pull-up-or-lat-pulldown',
    name: { he: 'מתח / פולי עליון', en: 'Pull up / lat pulldown' },
    cues: ['אפשר לעבור לפולי עליון.'],
    // Added kilograms on a pull-up and the stack of a pulldown are different things.
    load: load('bodyweight-or-external', false),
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
    media: twoFrames('one-arm-dumbbell-rear-delt-row', 'חתירה ביד אחת במרפק פתוח'),
  },
  {
    id: 'straight-arm-cable-pulldown',
    name: { he: 'הורדת ידיים ישרות בפולי', en: 'Straight arm cable pulldown' },
    cues: ['פולי עליון, מרפקים מעט כפופים וקבועים, משוך לכיוון הירכיים ללא תנופה.'],
    load: load('external'),
    media: twoFrames('straight-arm-cable-pulldown', 'הורדת ידיים ישרות בפולי'),
  },
  {
    id: 'standing-cable-biceps-curl',
    name: { he: 'כפיפת מרפקים בפולי', en: 'Standing cable biceps curl' },
    cues: ['פולי תחתון, מרפקים לצד הגוף. החלף גובה ומשקל בבטחה.'],
    load: load('external'),
    media: twoFrames('standing-cable-biceps-curl', 'כפיפת מרפקים בפולי'),
  },
  {
    id: 'dumbbell-hammer-curl',
    name: { he: 'כפיפת מרפקים באחיזת פטיש', en: 'Dumbbell hammer curl' },
    cues: ['כפות ידיים זו מול זו, ללא תנופה.'],
    load: load('external'),
    media: twoFrames('dumbbell-hammer-curl', 'כפיפת מרפקים באחיזת פטיש'),
  },
  {
    id: 'weighted-crunch',
    name: { he: 'כפיפות בטן עם משקולת', en: 'Weighted crunch, dumbbell on chest' },
    cues: ['החזק משקולת צמודה לחזה וכופף את הגו ללא משיכה בצוואר.'],
    load: load('external'),
    media: twoFrames('weighted-crunch', 'כפיפות בטן', {
      caveat: 'באיור אין משקולת והרגליים על ספסל. בתוכנית מחזיקים משקולת צמודה לחזה.',
    }),
  },
  {
    id: 'dumbbell-forward-lunge',
    name: { he: 'לאנג׳ים עם משקולות או חופשי', en: 'Dumbbell forward lunge' },
    cues: ['רד בשליטה ושמור על שיווי משקל.'],
    load: load('bodyweight-or-external'),
    media: twoFrames('dumbbell-forward-lunge', 'לאנג׳ עם משקולות'),
  },
  {
    id: 'seated-leg-extension',
    name: { he: 'פשיטת ברכיים בישיבה', en: 'Seated leg extension' },
    cues: ['יישר ברכיים בשליטה.'],
    load: load('external'),
    media: twoFrames('seated-leg-extension', 'פשיטת ברכיים בישיבה'),
  },
  {
    id: 'seated-leg-curl',
    name: { he: 'כפיפת ברכיים בישיבה', en: 'Seated leg curl' },
    cues: ['כופף ברכיים נגד ההתנגדות.'],
    load: load('external'),
    media: twoFrames('seated-leg-curl', 'כפיפת ברכיים בישיבה'),
  },
  {
    id: 'hip-adduction-machine',
    name: { he: 'קירוב ירכיים במכונה', en: 'Hip adduction machine' },
    cues: ['קרב ירכיים למרכז.'],
    load: load('external'),
    media: twoFrames('hip-adduction-machine', 'קירוב ירכיים במכונה', { type: 'gif' }),
  },
  {
    id: 'hip-abduction-machine',
    name: { he: 'הרחקת ירכיים במכונה', en: 'Hip abduction machine' },
    cues: ['פתח ירכיים החוצה.'],
    load: load('external'),
    media: twoFrames('hip-abduction-machine', 'הרחקת ירכיים במכונה', { type: 'gif' }),
  },
  {
    id: 'standing-calf-raise',
    name: { he: 'הרמת עקבים', en: 'Standing calf raise' },
    cues: ['עלה על קצות האצבעות בשליטה.'],
    load: load('bodyweight-or-external'),
    media: twoFrames('standing-calf-raise', 'הרמת עקבים', {
      caveat: 'באיור: ביצוע במכונה. תנועת העקבים זהה גם עם משקולות או ללא משקל.',
    }),
  },
  {
    id: 'forearm-plank',
    name: { he: 'פלאנק', en: 'Forearm plank' },
    cues: ['שמור גוף בקו ישר.'],
    load: load('bodyweight'),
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
    media: twoFrames('dumbbell-romanian-deadlift', 'דדליפט רומני', {
      caveat: 'באיור: ביצוע עם מוט. בתוכנית מחזיקים משקולת בכל יד, קרוב לרגליים.',
    }),
  },
];
