# Built-in program templates

The app ships four program templates. They are code constants (`src/content/abcProgram.ts` and
`src/content/templates.ts`), validated against the exercise catalog when the app starts. They are
**immutable**: never stored, never edited in place, never synchronized. A user opens one, uses it as it
is, or duplicates it into a personal program and changes that copy.

This page is generated from the content and checked by `src/content/templates.test.ts`, which holds
the same contents as hand-written expectations. It exists so that the training content can be
reviewed without reading code. Increase a template's `version` whenever its content changes.

**Principles.** No weekly schedule, no required order of days and no automatic recommendation: the
user picks the workout of the day, as with ABC. Supersets combine two or three exercises of any kind. At most eight
required exercises a day (AB day B has a ninth, optional one). The Hebrew guidance texts of a
template say the same: choose the workout that suits you, warm up, keep one or two repetitions in
reserve.

| Template        | Id              | Days                                | Summary                                                                                                     |
| --------------- | --------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| ABC             | `abc`           | A push, B pull, C legs              | The original program, unchanged since the first release                                                     |
| AB              | `ab`            | A upper body, B lower body and core | Two workouts, used alternately                                                                              |
| Full Body       | `full-body`     | one workout                         | One full-body workout that can be repeated; it is workout A of the next template                            |
| Full Body A/B/C | `full-body-abc` | three full-body workouts            | A emphasises the squat, B the hip hinge with vertical push and pull, C single-leg work and an incline press |

Notes for the reviewer:

- The AB and Full Body contents are the proposal of the Batch 6.0 investigation, reviewed by the owner.
  Where the proposal says "pull-up or lat pulldown" the program uses the existing combined exercise
  (`pull-up-or-lat-pulldown`, quality repetitions), whose weights are never compared.
- AB uses no drop set. The drop set of the pushdown exists only in ABC.
- New exercises used: `dumbbell-shoulder-press` (AB A, Full Body B), `dumbbell-squat` (AB B, Full
  Body A), `incline-dumbbell-press` (Full Body C).

## ABC training (push / pull / legs) (`abc`)

The original program, transcribed from the owner's first workout page. Shown for completeness; its content is protected by a golden test.

Hebrew name: אימון ABC. Version 1.

### Day A: דחיפה (חזה, כתפיים, יד אחורית)

| #   | Group    | Exercise                                                                                | Prescription                     |
| --- | -------- | --------------------------------------------------------------------------------------- | -------------------------------- |
| 1   | single   | לחיצת חזה בישיבה במכונה / Machine chest press (`machine-chest-press`)                   | 3+1 optional × 8–12 reps         |
| 2   | superset | לחיצת חזה בשיפוע / כתפיים / Incline machine chest press (`incline-machine-chest-press`) | 3 × 10–12 reps                   |
| 2   | superset | הרחקת כתפיים לצדדים / Dumbbell lateral raise (`dumbbell-lateral-raise`)                 | 3 × 10–12 reps                   |
| 3   | single   | פרפר לחזה במכונה / Pec deck fly (`pec-deck-fly`)                                        | 3 × 12–15 reps                   |
| 4   | drop set | פשיטת מרפקים בחבל / Cable rope triceps pushdown (`cable-rope-triceps-pushdown`)         | 3 × 10–12 reps, drop on last set |

### Day B: משיכה (גב, כתף אחורית, יד קדמית ובטן)

| #   | Group    | Exercise                                                                                                                          | Prescription                |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| 1   | single   | מתח / פולי עליון / Pull up / lat pulldown (`pull-up-or-lat-pulldown`)                                                             | 3+1 optional × quality reps |
| 2   | superset | חתירה בישיבה / Seated cable row (`seated-cable-row`)                                                                              | 3 × 10–12 reps              |
| 2   | superset | חתירה ביד אחת במרפק פתוח עם תמיכת ספסל / One arm dumbbell rear delt row, flat bench, elbow out (`one-arm-dumbbell-rear-delt-row`) | 3 × 10–12 reps per side     |
| 3   | superset | הורדת ידיים ישרות בפולי / Straight arm cable pulldown (`straight-arm-cable-pulldown`)                                             | 3 × 10–12 reps              |
| 3   | superset | כפיפת מרפקים בפולי / Standing cable biceps curl (`standing-cable-biceps-curl`)                                                    | 3 × 10–12 reps              |
| 4   | superset | כפיפת מרפקים באחיזת פטיש / Dumbbell hammer curl (`dumbbell-hammer-curl`)                                                          | 3 × 12–15 reps              |
| 4   | superset | כפיפות בטן עם משקולת / Weighted crunch, dumbbell on chest (`weighted-crunch`)                                                     | 3 × 12–15 reps              |

### Day C: רגליים (רגליים מלא ובטן)

| #   | Group    | Exercise                                                                            | Prescription                       |
| --- | -------- | ----------------------------------------------------------------------------------- | ---------------------------------- |
| 1   | single   | לאנג׳ים עם משקולות או חופשי / Dumbbell forward lunge (`dumbbell-forward-lunge`)     | 3 × 10–12 reps per leg             |
| 2   | superset | פשיטת ברכיים בישיבה / Seated leg extension (`seated-leg-extension`)                 | 3+1 optional × 12–15 reps          |
| 2   | superset | כפיפת ברכיים בישיבה / Seated leg curl (`seated-leg-curl`)                           | 3+1 optional × 12–15 reps          |
| 3   | superset | קירוב ירכיים במכונה / Hip adduction machine (`hip-adduction-machine`)               | 3 × 15 reps                        |
| 3   | superset | הרחקת ירכיים במכונה / Hip abduction machine (`hip-abduction-machine`)               | 3 × 15 reps                        |
| 4   | superset | הרמת עקבים / Standing calf raise (`standing-calf-raise`)                            | 3 × 15–20 reps                     |
| 4   | superset | פלאנק / Forearm plank (`forearm-plank`)                                             | 3 × 45 s (exercise optional)       |
| 5   | single   | דדליפט רומני עם משקולות / Dumbbell Romanian deadlift (`dumbbell-romanian-deadlift`) | 3 × 10–12 reps (exercise optional) |

## AB training (upper / lower) (`ab`)

Upper / lower split, used alternately.

Hebrew name: אימון AB. Version 1.

### Day A: פלג גוף עליון (חזה, גב, כתפיים וידיים)

| #   | Group    | Exercise                                                                        | Prescription                |
| --- | -------- | ------------------------------------------------------------------------------- | --------------------------- |
| 1   | single   | לחיצת חזה בישיבה במכונה / Machine chest press (`machine-chest-press`)           | 3+1 optional × 8–12 reps    |
| 2   | single   | מתח / פולי עליון / Pull up / lat pulldown (`pull-up-or-lat-pulldown`)           | 3+1 optional × quality reps |
| 3   | superset | לחיצת כתפיים עם משקולות / Dumbbell shoulder press (`dumbbell-shoulder-press`)   | 3 × 10–12 reps              |
| 3   | superset | חתירה בישיבה / Seated cable row (`seated-cable-row`)                            | 3 × 10–12 reps              |
| 4   | single   | הרחקת כתפיים לצדדים / Dumbbell lateral raise (`dumbbell-lateral-raise`)         | 3 × 12–15 reps              |
| 5   | superset | פשיטת מרפקים בחבל / Cable rope triceps pushdown (`cable-rope-triceps-pushdown`) | 3 × 10–12 reps              |
| 5   | superset | כפיפת מרפקים באחיזת פטיש / Dumbbell hammer curl (`dumbbell-hammer-curl`)        | 3 × 10–12 reps              |

### Day B: פלג גוף תחתון ובטן (רגליים, ישבן ובטן)

| #   | Group    | Exercise                                                                            | Prescription                 |
| --- | -------- | ----------------------------------------------------------------------------------- | ---------------------------- |
| 1   | single   | סקוואט עם משקולות / Dumbbell squat (`dumbbell-squat`)                               | 3 × 10–12 reps               |
| 2   | single   | דדליפט רומני עם משקולות / Dumbbell Romanian deadlift (`dumbbell-romanian-deadlift`) | 3 × 10–12 reps               |
| 3   | superset | פשיטת ברכיים בישיבה / Seated leg extension (`seated-leg-extension`)                 | 3 × 12–15 reps               |
| 3   | superset | כפיפת ברכיים בישיבה / Seated leg curl (`seated-leg-curl`)                           | 3 × 12–15 reps               |
| 4   | superset | קירוב ירכיים במכונה / Hip adduction machine (`hip-adduction-machine`)               | 3 × 15 reps                  |
| 4   | superset | הרחקת ירכיים במכונה / Hip abduction machine (`hip-abduction-machine`)               | 3 × 15 reps                  |
| 5   | superset | הרמת עקבים / Standing calf raise (`standing-calf-raise`)                            | 3 × 15–20 reps               |
| 5   | superset | כפיפות בטן עם משקולת / Weighted crunch, dumbbell on chest (`weighted-crunch`)       | 3 × 12–15 reps               |
| 6   | single   | פלאנק / Forearm plank (`forearm-plank`)                                             | 3 × 45 s (exercise optional) |

## Full body (single workout) (`full-body`)

One full-body workout, repeated.

Hebrew name: גוף מלא. Version 1.

### Day A: כל הגוף (כל הגוף)

| #   | Group    | Exercise                                                                        | Prescription   |
| --- | -------- | ------------------------------------------------------------------------------- | -------------- |
| 1   | single   | סקוואט עם משקולות / Dumbbell squat (`dumbbell-squat`)                           | 3 × 8–12 reps  |
| 2   | superset | לחיצת חזה בישיבה במכונה / Machine chest press (`machine-chest-press`)           | 3 × 8–12 reps  |
| 2   | superset | חתירה בישיבה / Seated cable row (`seated-cable-row`)                            | 3 × 8–12 reps  |
| 3   | superset | הרחקת כתפיים לצדדים / Dumbbell lateral raise (`dumbbell-lateral-raise`)         | 3 × 12–15 reps |
| 3   | superset | כפיפת ברכיים בישיבה / Seated leg curl (`seated-leg-curl`)                       | 3 × 12–15 reps |
| 4   | superset | פשיטת מרפקים בחבל / Cable rope triceps pushdown (`cable-rope-triceps-pushdown`) | 3 × 10–12 reps |
| 4   | superset | כפיפת מרפקים בפולי / Standing cable biceps curl (`standing-cable-biceps-curl`)  | 3 × 10–12 reps |
| 5   | single   | כפיפות בטן עם משקולת / Weighted crunch, dumbbell on chest (`weighted-crunch`)   | 3 × 12–15 reps |

## Full body A/B/C (`full-body-abc`)

Three different full-body workouts.

Hebrew name: גוף מלא A/B/C. Version 1.

### Day A: דגש סקוואט (כל הגוף)

| #   | Group    | Exercise                                                                        | Prescription   |
| --- | -------- | ------------------------------------------------------------------------------- | -------------- |
| 1   | single   | סקוואט עם משקולות / Dumbbell squat (`dumbbell-squat`)                           | 3 × 8–12 reps  |
| 2   | superset | לחיצת חזה בישיבה במכונה / Machine chest press (`machine-chest-press`)           | 3 × 8–12 reps  |
| 2   | superset | חתירה בישיבה / Seated cable row (`seated-cable-row`)                            | 3 × 8–12 reps  |
| 3   | superset | הרחקת כתפיים לצדדים / Dumbbell lateral raise (`dumbbell-lateral-raise`)         | 3 × 12–15 reps |
| 3   | superset | כפיפת ברכיים בישיבה / Seated leg curl (`seated-leg-curl`)                       | 3 × 12–15 reps |
| 4   | superset | פשיטת מרפקים בחבל / Cable rope triceps pushdown (`cable-rope-triceps-pushdown`) | 3 × 10–12 reps |
| 4   | superset | כפיפת מרפקים בפולי / Standing cable biceps curl (`standing-cable-biceps-curl`)  | 3 × 10–12 reps |
| 5   | single   | כפיפות בטן עם משקולת / Weighted crunch, dumbbell on chest (`weighted-crunch`)   | 3 × 12–15 reps |

### Day B: דגש ציר ירך ודחיפה ומשיכה אנכיות (כל הגוף)

| #   | Group    | Exercise                                                                            | Prescription     |
| --- | -------- | ----------------------------------------------------------------------------------- | ---------------- |
| 1   | single   | דדליפט רומני עם משקולות / Dumbbell Romanian deadlift (`dumbbell-romanian-deadlift`) | 3 × 8–12 reps    |
| 2   | superset | לחיצת כתפיים עם משקולות / Dumbbell shoulder press (`dumbbell-shoulder-press`)       | 3 × 8–12 reps    |
| 2   | superset | מתח / פולי עליון / Pull up / lat pulldown (`pull-up-or-lat-pulldown`)               | 3 × quality reps |
| 3   | superset | פשיטת ברכיים בישיבה / Seated leg extension (`seated-leg-extension`)                 | 3 × 12–15 reps   |
| 3   | superset | פרפר לחזה במכונה / Pec deck fly (`pec-deck-fly`)                                    | 3 × 12–15 reps   |
| 4   | single   | כפיפת מרפקים באחיזת פטיש / Dumbbell hammer curl (`dumbbell-hammer-curl`)            | 3 × 10–12 reps   |
| 5   | single   | הרמת עקבים / Standing calf raise (`standing-calf-raise`)                            | 3 × 15–20 reps   |
| 6   | single   | פלאנק / Forearm plank (`forearm-plank`)                                             | 3 × 45 s         |

### Day C: דגש רגל אחת ושיפוע (כל הגוף)

| #   | Group    | Exercise                                                                                                                          | Prescription            |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| 1   | single   | לאנג׳ים עם משקולות או חופשי / Dumbbell forward lunge (`dumbbell-forward-lunge`)                                                   | 3 × 10–12 reps per leg  |
| 2   | superset | לחיצת חזה בשיפוע עם משקולות / Incline dumbbell press (`incline-dumbbell-press`)                                                   | 3 × 8–12 reps           |
| 2   | superset | חתירה ביד אחת במרפק פתוח עם תמיכת ספסל / One arm dumbbell rear delt row, flat bench, elbow out (`one-arm-dumbbell-rear-delt-row`) | 3 × 10–12 reps per side |
| 3   | superset | קירוב ירכיים במכונה / Hip adduction machine (`hip-adduction-machine`)                                                             | 3 × 15 reps             |
| 3   | superset | הרחקת ירכיים במכונה / Hip abduction machine (`hip-abduction-machine`)                                                             | 3 × 15 reps             |
| 4   | superset | הורדת ידיים ישרות בפולי / Straight arm cable pulldown (`straight-arm-cable-pulldown`)                                             | 3 × 10–12 reps          |
| 4   | superset | הרחקת כתפיים לצדדים / Dumbbell lateral raise (`dumbbell-lateral-raise`)                                                           | 3 × 10–12 reps          |
| 5   | single   | כפיפות בטן עם משקולת / Weighted crunch, dumbbell on chest (`weighted-crunch`)                                                     | 3 × 12–15 reps          |
