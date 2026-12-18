# Exercise images

All exercise pictures are line drawings from Wikimedia Commons, stored locally in
`public/exercises/` and served by the app itself. Nothing is loaded from another site at runtime.

- **Unmodified.** Files are byte-identical to the originals; only the file name differs
  (`<exercise id>-<frame>.<type>`). `.gitattributes` prevents line-ending conversion.
- **Licences.** Creative Commons Attribution-ShareAlike:
  [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) or
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), as listed per file. Both allow
  redistribution with attribution. The licences cover these images, not the application code. A
  modified image must be published under the same licence and marked as changed.
- **Attribution in the app.** Settings → "קרדיט לאיורים" names the authors and licences and links
  to this page.

`docs/screens.png` is a set of screenshots of the app and shows some of these drawings (Everkinetic,
CC BY-SA 3.0, scaled down).

Licence and author were read from the Wikimedia Commons API for every file on 2026-12-16 and
2026-12-17 (the first 20 exercises) and on 2026-12-18 (the 32 added in Batch 6). For the later files
the check was made on the downloaded file itself: its SHA-1 equals the one the API reports, so the
licence read is the licence of exactly these bytes. A licence reported earlier, for example in a
list of candidates, was not accepted in its place.

## Sources

| Local file                             | Original on Wikimedia Commons                                                                                                                          | Author      | Licence      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- | ------------ |
| `machine-chest-press-1.svg`            | [Machine bench press 1.svg](https://commons.wikimedia.org/wiki/File:Machine_bench_press_1.svg)                                                         | Everkinetic | CC BY-SA 3.0 |
| `machine-chest-press-2.svg`            | [Machine bench press 2.svg](https://commons.wikimedia.org/wiki/File:Machine_bench_press_2.svg)                                                         | Everkinetic | CC BY-SA 3.0 |
| `incline-machine-chest-press-1.svg`    | [Incline chest press 1.svg](https://commons.wikimedia.org/wiki/File:Incline_chest_press_1.svg)                                                         | Everkinetic | CC BY-SA 3.0 |
| `incline-machine-chest-press-2.svg`    | [Incline chest press 2.svg](https://commons.wikimedia.org/wiki/File:Incline_chest_press_2.svg)                                                         | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-lateral-raise-1.svg`         | [Lateral dumbbell raises 2.svg](https://commons.wikimedia.org/wiki/File:Lateral_dumbbell_raises_2.svg)                                                 | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-lateral-raise-2.svg`         | [Lateral dumbbell raises 1.svg](https://commons.wikimedia.org/wiki/File:Lateral_dumbbell_raises_1.svg)                                                 | Everkinetic | CC BY-SA 3.0 |
| `pec-deck-fly-1.svg`                   | [Butterfly machine 1.svg](https://commons.wikimedia.org/wiki/File:Butterfly_machine_1.svg)                                                             | Everkinetic | CC BY-SA 3.0 |
| `pec-deck-fly-2.svg`                   | [Butterfly machine 2.svg](https://commons.wikimedia.org/wiki/File:Butterfly_machine_2.svg)                                                             | Everkinetic | CC BY-SA 3.0 |
| `cable-rope-triceps-pushdown-1.svg`    | [Triceps pushdown with rope and cable 1.svg](https://commons.wikimedia.org/wiki/File:Triceps_pushdown_with_rope_and_cable_1.svg)                       | Everkinetic | CC BY-SA 3.0 |
| `cable-rope-triceps-pushdown-2.svg`    | [Triceps pushdown with rope and cable 2.svg](https://commons.wikimedia.org/wiki/File:Triceps_pushdown_with_rope_and_cable_2.svg)                       | Everkinetic | CC BY-SA 3.0 |
| `pull-up-or-lat-pulldown-1.svg`        | [Pull ups 1.svg](https://commons.wikimedia.org/wiki/File:Pull_ups_1.svg)                                                                               | Everkinetic | CC BY-SA 3.0 |
| `pull-up-or-lat-pulldown-2.svg`        | [Pull ups 2.svg](https://commons.wikimedia.org/wiki/File:Pull_ups_2.svg)                                                                               | Everkinetic | CC BY-SA 3.0 |
| `pull-up-or-lat-pulldown-3.svg`        | [Wide grip lat pull down 2.svg](https://commons.wikimedia.org/wiki/File:Wide_grip_lat_pull_down_2.svg)                                                 | Everkinetic | CC BY-SA 3.0 |
| `pull-up-or-lat-pulldown-4.svg`        | [Wide grip lat pull down 1.svg](https://commons.wikimedia.org/wiki/File:Wide_grip_lat_pull_down_1.svg)                                                 | Everkinetic | CC BY-SA 3.0 |
| `seated-cable-row-1.svg`               | [Seated cable rows 2.svg](https://commons.wikimedia.org/wiki/File:Seated_cable_rows_2.svg)                                                             | Everkinetic | CC BY-SA 3.0 |
| `seated-cable-row-2.svg`               | [Seated cable rows 1.svg](https://commons.wikimedia.org/wiki/File:Seated_cable_rows_1.svg)                                                             | Everkinetic | CC BY-SA 3.0 |
| `one-arm-dumbbell-rear-delt-row-1.svg` | [Rear deltoid row dumbbell 1.svg](https://commons.wikimedia.org/wiki/File:Rear_deltoid_row_dumbbell_1.svg)                                             | Everkinetic | CC BY-SA 3.0 |
| `one-arm-dumbbell-rear-delt-row-2.svg` | [Rear deltoid row dumbbell 2.svg](https://commons.wikimedia.org/wiki/File:Rear_deltoid_row_dumbbell_2.svg)                                             | Everkinetic | CC BY-SA 3.0 |
| `straight-arm-cable-pulldown-1.svg`    | [Straight arm push down 1.svg](https://commons.wikimedia.org/wiki/File:Straight_arm_push_down_1.svg)                                                   | Everkinetic | CC BY-SA 3.0 |
| `straight-arm-cable-pulldown-2.svg`    | [Straight arm push down 2.svg](https://commons.wikimedia.org/wiki/File:Straight_arm_push_down_2.svg)                                                   | Everkinetic | CC BY-SA 3.0 |
| `standing-cable-biceps-curl-1.svg`     | [Standing biceps curl with cable 1.svg](https://commons.wikimedia.org/wiki/File:Standing_biceps_curl_with_cable_1.svg)                                 | Everkinetic | CC BY-SA 3.0 |
| `standing-cable-biceps-curl-2.svg`     | [Standing biceps curl with cable 2.svg](https://commons.wikimedia.org/wiki/File:Standing_biceps_curl_with_cable_2.svg)                                 | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-hammer-curl-1.svg`           | [Bicep hammer curl with dumbbell 1.svg](https://commons.wikimedia.org/wiki/File:Bicep_hammer_curl_with_dumbbell_1.svg)                                 | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-hammer-curl-2.svg`           | [Bicep hammer curl with dumbbell 2.svg](https://commons.wikimedia.org/wiki/File:Bicep_hammer_curl_with_dumbbell_2.svg)                                 | Everkinetic | CC BY-SA 3.0 |
| `weighted-crunch-1.svg`                | [Crunches 1.svg](https://commons.wikimedia.org/wiki/File:Crunches_1.svg)                                                                               | Everkinetic | CC BY-SA 3.0 |
| `weighted-crunch-2.svg`                | [Crunches 2.svg](https://commons.wikimedia.org/wiki/File:Crunches_2.svg)                                                                               | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-forward-lunge-1.svg`         | [Walking lunges 1.svg](https://commons.wikimedia.org/wiki/File:Walking_lunges_1.svg)                                                                   | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-forward-lunge-2.svg`         | [Walking lunges 2.svg](https://commons.wikimedia.org/wiki/File:Walking_lunges_2.svg)                                                                   | Everkinetic | CC BY-SA 3.0 |
| `seated-leg-extension-1.svg`           | [Leg extensions 1.svg](https://commons.wikimedia.org/wiki/File:Leg_extensions_1.svg)                                                                   | Everkinetic | CC BY-SA 3.0 |
| `seated-leg-extension-2.svg`           | [Leg extensions 2.svg](https://commons.wikimedia.org/wiki/File:Leg_extensions_2.svg)                                                                   | Everkinetic | CC BY-SA 3.0 |
| `seated-leg-curl-1.svg`                | [Seated leg curl 1.svg](https://commons.wikimedia.org/wiki/File:Seated_leg_curl_1.svg)                                                                 | Everkinetic | CC BY-SA 3.0 |
| `seated-leg-curl-2.svg`                | [Seated leg curl 2.svg](https://commons.wikimedia.org/wiki/File:Seated_leg_curl_2.svg)                                                                 | Everkinetic | CC BY-SA 3.0 |
| `hip-adduction-machine-1.gif`          | [Thigh-adductor-1.gif](https://commons.wikimedia.org/wiki/File:Thigh-adductor-1.gif)                                                                   | Everkinetic | CC BY-SA 3.0 |
| `hip-adduction-machine-2.gif`          | [Thigh-adductor-2.gif](https://commons.wikimedia.org/wiki/File:Thigh-adductor-2.gif)                                                                   | Everkinetic | CC BY-SA 3.0 |
| `hip-abduction-machine-1.gif`          | [Thigh-abductor-1.gif](https://commons.wikimedia.org/wiki/File:Thigh-abductor-1.gif)                                                                   | Everkinetic | CC BY-SA 3.0 |
| `hip-abduction-machine-2.gif`          | [Thigh-abductor-2.gif](https://commons.wikimedia.org/wiki/File:Thigh-abductor-2.gif)                                                                   | Everkinetic | CC BY-SA 3.0 |
| `standing-calf-raise-1.svg`            | [Standing-calf-raises-1.svg](https://commons.wikimedia.org/wiki/File:Standing-calf-raises-1.svg)                                                       | CFCF        | CC BY-SA 4.0 |
| `standing-calf-raise-2.svg`            | [Standing-calf-raises-2.svg](https://commons.wikimedia.org/wiki/File:Standing-calf-raises-2.svg)                                                       | CFCF        | CC BY-SA 4.0 |
| `forearm-plank-1.svg`                  | [Plank exercise.svg](https://commons.wikimedia.org/wiki/File:Plank_exercise.svg)                                                                       | Pk0001      | CC BY-SA 4.0 |
| `dumbbell-romanian-deadlift-1.svg`     | [Romanian dead lift 1.svg](https://commons.wikimedia.org/wiki/File:Romanian_dead_lift_1.svg)                                                           | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-romanian-deadlift-2.svg`     | [Romanian dead lift 2.svg](https://commons.wikimedia.org/wiki/File:Romanian_dead_lift_2.svg)                                                           | Everkinetic | CC BY-SA 3.0 |
| `barbell-bench-press-1.svg`            | [Bench press 1.svg](https://commons.wikimedia.org/wiki/File:Bench_press_1.svg)                                                                         | Everkinetic | CC BY-SA 3.0 |
| `barbell-bench-press-2.svg`            | [Bench press 2.svg](https://commons.wikimedia.org/wiki/File:Bench_press_2.svg)                                                                         | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-bench-press-1.svg`           | [Bench press dumbbell 2.svg](https://commons.wikimedia.org/wiki/File:Bench_press_dumbbell_2.svg)                                                       | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-bench-press-2.svg`           | [Bench press dumbbell 1.svg](https://commons.wikimedia.org/wiki/File:Bench_press_dumbbell_1.svg)                                                       | Everkinetic | CC BY-SA 3.0 |
| `incline-dumbbell-press-1.svg`         | [Incline dumbbell press 1.svg](https://commons.wikimedia.org/wiki/File:Incline_dumbbell_press_1.svg)                                                   | Everkinetic | CC BY-SA 3.0 |
| `incline-dumbbell-press-2.svg`         | [Incline dumbbell press 2.svg](https://commons.wikimedia.org/wiki/File:Incline_dumbbell_press_2.svg)                                                   | Everkinetic | CC BY-SA 3.0 |
| `push-up-1.svg`                        | [Push ups 1.svg](https://commons.wikimedia.org/wiki/File:Push_ups_1.svg)                                                                               | Everkinetic | CC BY-SA 3.0 |
| `push-up-2.svg`                        | [Push ups 2.svg](https://commons.wikimedia.org/wiki/File:Push_ups_2.svg)                                                                               | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-fly-1.svg`                   | [Dumbbell flys 1.svg](https://commons.wikimedia.org/wiki/File:Dumbbell_flys_1.svg)                                                                     | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-fly-2.svg`                   | [Dumbbell flys 2.svg](https://commons.wikimedia.org/wiki/File:Dumbbell_flys_2.svg)                                                                     | Everkinetic | CC BY-SA 3.0 |
| `cable-crossover-1.svg`                | [Cable crossover 1.svg](https://commons.wikimedia.org/wiki/File:Cable_crossover_1.svg)                                                                 | Everkinetic | CC BY-SA 3.0 |
| `cable-crossover-2.svg`                | [Cable crossover 2.svg](https://commons.wikimedia.org/wiki/File:Cable_crossover_2.svg)                                                                 | Everkinetic | CC BY-SA 3.0 |
| `barbell-deadlift-1.svg`               | [Barbell dead lifts 2.svg](https://commons.wikimedia.org/wiki/File:Barbell_dead_lifts_2.svg)                                                           | Everkinetic | CC BY-SA 3.0 |
| `barbell-deadlift-2.svg`               | [Barbell dead lifts 1.svg](https://commons.wikimedia.org/wiki/File:Barbell_dead_lifts_1.svg)                                                           | Everkinetic | CC BY-SA 3.0 |
| `reverse-grip-barbell-row-1.svg`       | [Reverse grips bent over barbell rows 1.svg](https://commons.wikimedia.org/wiki/File:Reverse_grips_bent_over_barbell_rows_1.svg)                       | Everkinetic | CC BY-SA 3.0 |
| `reverse-grip-barbell-row-2.svg`       | [Reverse grips bent over barbell rows 2.svg](https://commons.wikimedia.org/wiki/File:Reverse_grips_bent_over_barbell_rows_2.svg)                       | Everkinetic | CC BY-SA 3.0 |
| `t-bar-row-1.svg`                      | [T bar rows 1.svg](https://commons.wikimedia.org/wiki/File:T_bar_rows_1.svg)                                                                           | Everkinetic | CC BY-SA 3.0 |
| `t-bar-row-2.svg`                      | [T bar rows 2.svg](https://commons.wikimedia.org/wiki/File:T_bar_rows_2.svg)                                                                           | Everkinetic | CC BY-SA 3.0 |
| `close-grip-lat-pulldown-1.svg`        | [V bar pull down 2.svg](https://commons.wikimedia.org/wiki/File:V_bar_pull_down_2.svg)                                                                 | Everkinetic | CC BY-SA 3.0 |
| `close-grip-lat-pulldown-2.svg`        | [V bar pull down 1.svg](https://commons.wikimedia.org/wiki/File:V_bar_pull_down_1.svg)                                                                 | Everkinetic | CC BY-SA 3.0 |
| `back-extension-1.svg`                 | [Hyperextensions 1.svg](https://commons.wikimedia.org/wiki/File:Hyperextensions_1.svg)                                                                 | Everkinetic | CC BY-SA 3.0 |
| `back-extension-2.svg`                 | [Hyperextensions 2.svg](https://commons.wikimedia.org/wiki/File:Hyperextensions_2.svg)                                                                 | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-shoulder-press-1.svg`        | [Dumbbell shoulder press 1.svg](https://commons.wikimedia.org/wiki/File:Dumbbell_shoulder_press_1.svg)                                                 | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-shoulder-press-2.svg`        | [Dumbbell shoulder press 2.svg](https://commons.wikimedia.org/wiki/File:Dumbbell_shoulder_press_2.svg)                                                 | Everkinetic | CC BY-SA 3.0 |
| `barbell-overhead-press-1.svg`         | [Barbell shoulder press 1.svg](https://commons.wikimedia.org/wiki/File:Barbell_shoulder_press_1.svg)                                                   | Everkinetic | CC BY-SA 3.0 |
| `barbell-overhead-press-2.svg`         | [Barbell shoulder press 2.svg](https://commons.wikimedia.org/wiki/File:Barbell_shoulder_press_2.svg)                                                   | Everkinetic | CC BY-SA 3.0 |
| `machine-shoulder-press-1.svg`         | [Seated shoulder press machine 1.svg](https://commons.wikimedia.org/wiki/File:Seated_shoulder_press_machine_1.svg)                                     | Everkinetic | CC BY-SA 3.0 |
| `machine-shoulder-press-2.svg`         | [Seated shoulder press machine 2.svg](https://commons.wikimedia.org/wiki/File:Seated_shoulder_press_machine_2.svg)                                     | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-front-raise-1.svg`           | [Front dumbbell raise 1.svg](https://commons.wikimedia.org/wiki/File:Front_dumbbell_raise_1.svg)                                                       | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-front-raise-2.svg`           | [Front dumbbell raise 2.svg](https://commons.wikimedia.org/wiki/File:Front_dumbbell_raise_2.svg)                                                       | Everkinetic | CC BY-SA 3.0 |
| `rear-delt-raise-1.svg`                | [Bent over rear deltoid raise with head on bench 1.svg](https://commons.wikimedia.org/wiki/File:Bent_over_rear_deltoid_raise_with_head_on_bench_1.svg) | Everkinetic | CC BY-SA 3.0 |
| `rear-delt-raise-2.svg`                | [Bent over rear deltoid raise with head on bench 2.svg](https://commons.wikimedia.org/wiki/File:Bent_over_rear_deltoid_raise_with_head_on_bench_2.svg) | Everkinetic | CC BY-SA 3.0 |
| `barbell-shrug-1.svg`                  | [Barbell shrugs 1.svg](https://commons.wikimedia.org/wiki/File:Barbell_shrugs_1.svg)                                                                   | Everkinetic | CC BY-SA 3.0 |
| `barbell-shrug-2.svg`                  | [Barbell shrugs 2.svg](https://commons.wikimedia.org/wiki/File:Barbell_shrugs_2.svg)                                                                   | Everkinetic | CC BY-SA 3.0 |
| `barbell-curl-1.svg`                   | [Bicep curls with barbell 1.svg](https://commons.wikimedia.org/wiki/File:Bicep_curls_with_barbell_1.svg)                                               | Everkinetic | CC BY-SA 3.0 |
| `barbell-curl-2.svg`                   | [Bicep curls with barbell 2.svg](https://commons.wikimedia.org/wiki/File:Bicep_curls_with_barbell_2.svg)                                               | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-biceps-curl-1.svg`           | [Biceps curl with dumbbell 1.svg](https://commons.wikimedia.org/wiki/File:Biceps_curl_with_dumbbell_1.svg)                                             | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-biceps-curl-2.svg`           | [Biceps curl with dumbbell 2.svg](https://commons.wikimedia.org/wiki/File:Biceps_curl_with_dumbbell_2.svg)                                             | Everkinetic | CC BY-SA 3.0 |
| `preacher-curl-1.svg`                  | [Preacher curl with barbell 1.svg](https://commons.wikimedia.org/wiki/File:Preacher_curl_with_barbell_1.svg)                                           | Everkinetic | CC BY-SA 3.0 |
| `preacher-curl-2.svg`                  | [Preacher curl with barbell 2.svg](https://commons.wikimedia.org/wiki/File:Preacher_curl_with_barbell_2.svg)                                           | Everkinetic | CC BY-SA 3.0 |
| `lying-triceps-extension-1.svg`        | [Lying triceps press with barbell 1.svg](https://commons.wikimedia.org/wiki/File:Lying_triceps_press_with_barbell_1.svg)                               | Everkinetic | CC BY-SA 3.0 |
| `lying-triceps-extension-2.svg`        | [Lying triceps press with barbell 2.svg](https://commons.wikimedia.org/wiki/File:Lying_triceps_press_with_barbell_2.svg)                               | Everkinetic | CC BY-SA 3.0 |
| `overhead-triceps-extension-1.svg`     | [Seated triceps press with dumbbell 2.svg](https://commons.wikimedia.org/wiki/File:Seated_triceps_press_with_dumbbell_2.svg)                           | Everkinetic | CC BY-SA 3.0 |
| `overhead-triceps-extension-2.svg`     | [Seated triceps press with dumbbell 1.svg](https://commons.wikimedia.org/wiki/File:Seated_triceps_press_with_dumbbell_1.svg)                           | Everkinetic | CC BY-SA 3.0 |
| `close-grip-bench-press-1.svg`         | [Close grip barbell bench press 1.svg](https://commons.wikimedia.org/wiki/File:Close_grip_barbell_bench_press_1.svg)                                   | Everkinetic | CC BY-SA 3.0 |
| `close-grip-bench-press-2.svg`         | [Close grip barbell bench press 2.svg](https://commons.wikimedia.org/wiki/File:Close_grip_barbell_bench_press_2.svg)                                   | Everkinetic | CC BY-SA 3.0 |
| `barbell-squat-1.svg`                  | [Wide stance squat with barbell 1.svg](https://commons.wikimedia.org/wiki/File:Wide_stance_squat_with_barbell_1.svg)                                   | Everkinetic | CC BY-SA 3.0 |
| `barbell-squat-2.svg`                  | [Wide stance squat with barbell 2.svg](https://commons.wikimedia.org/wiki/File:Wide_stance_squat_with_barbell_2.svg)                                   | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-squat-1.svg`                 | [Squats using dumbbells 1.svg](https://commons.wikimedia.org/wiki/File:Squats_using_dumbbells_1.svg)                                                   | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-squat-2.svg`                 | [Squats using dumbbells 2.svg](https://commons.wikimedia.org/wiki/File:Squats_using_dumbbells_2.svg)                                                   | Everkinetic | CC BY-SA 3.0 |
| `lying-leg-curl-1.svg`                 | [Lying leg curl machine 1.svg](https://commons.wikimedia.org/wiki/File:Lying_leg_curl_machine_1.svg)                                                   | Everkinetic | CC BY-SA 3.0 |
| `lying-leg-curl-2.svg`                 | [Lying leg curl machine 2.svg](https://commons.wikimedia.org/wiki/File:Lying_leg_curl_machine_2.svg)                                                   | Everkinetic | CC BY-SA 3.0 |
| `seated-calf-raise-1.svg`              | [Seated calf raise using machine 1.svg](https://commons.wikimedia.org/wiki/File:Seated_calf_raise_using_machine_1.svg)                                 | Everkinetic | CC BY-SA 3.0 |
| `seated-calf-raise-2.svg`              | [Seated calf raise using machine 2.svg](https://commons.wikimedia.org/wiki/File:Seated_calf_raise_using_machine_2.svg)                                 | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-step-up-1.svg`               | [Step ups with dumbbells 1.svg](https://commons.wikimedia.org/wiki/File:Step_ups_with_dumbbells_1.svg)                                                 | Everkinetic | CC BY-SA 3.0 |
| `dumbbell-step-up-2.svg`               | [Step ups with dumbbells 2.svg](https://commons.wikimedia.org/wiki/File:Step_ups_with_dumbbells_2.svg)                                                 | Everkinetic | CC BY-SA 3.0 |
| `glute-bridge-1.svg`                   | [Bridging 1.svg](https://commons.wikimedia.org/wiki/File:Bridging_1.svg)                                                                               | Everkinetic | CC BY-SA 3.0 |
| `glute-bridge-2.svg`                   | [Bridging 2.svg](https://commons.wikimedia.org/wiki/File:Bridging_2.svg)                                                                               | Everkinetic | CC BY-SA 3.0 |
| `cable-crunch-1.svg`                   | [Seated ab crunch with cable 1.svg](https://commons.wikimedia.org/wiki/File:Seated_ab_crunch_with_cable_1.svg)                                         | Everkinetic | CC BY-SA 3.0 |
| `cable-crunch-2.svg`                   | [Seated ab crunch with cable 2.svg](https://commons.wikimedia.org/wiki/File:Seated_ab_crunch_with_cable_2.svg)                                         | Everkinetic | CC BY-SA 3.0 |
| `leg-raise-1.svg`                      | [Flat bench leg raises 1.svg](https://commons.wikimedia.org/wiki/File:Flat_bench_leg_raises_1.svg)                                                     | Everkinetic | CC BY-SA 3.0 |
| `leg-raise-2.svg`                      | [Flat bench leg raises 2.svg](https://commons.wikimedia.org/wiki/File:Flat_bench_leg_raises_2.svg)                                                     | Everkinetic | CC BY-SA 3.0 |
| `side-plank-1.svg`                     | [Side plank 1.svg](https://commons.wikimedia.org/wiki/File:Side_plank_1.svg)                                                                           | Everkinetic | CC BY-SA 3.0 |

## Where the picture differs from the exercise

The app shows a short Hebrew note under these pictures:

| Exercise                     | Difference                                                          |
| ---------------------------- | ------------------------------------------------------------------- |
| `weighted-crunch`            | Drawn without the dumbbell and with the legs on a bench             |
| `standing-calf-raise`        | Drawn on a calf machine; the program does not prescribe equipment   |
| `dumbbell-romanian-deadlift` | Drawn with a barbell instead of two dumbbells                       |
| `barbell-overhead-press`     | Drawn seated on a bench; the exercise is described standing         |
| `barbell-squat`              | Drawn with a wider stance than shoulder width                       |
| `cable-crunch`               | Drawn seated with the feet on the floor; the exercise says kneeling |
| `overhead-triceps-extension` | Drawn seated; it can also be done standing                          |
| `dumbbell-front-raise`       | Drawn as an alternating one-arm raise; both arms together also work |

`incline-machine-chest-press` shows a typical incline press machine. The original program itself
states that the exact machine still has to be confirmed, and the app keeps that remark.

## Exercises without a drawing

`leg-press`, `face-pull` and `hanging-leg-raise` have `media: null`. Wikimedia Commons has photographs
and videos of them but no line drawing in the same style, and a picture of a similar exercise would
be wrong. The app shows the written guidance and the muscle map instead (`MuscleMap`, an original
drawing made for this project; it uses no third-party artwork and has no attribution requirement).

## Start and end pictures

The first picture of an exercise shows where a repetition starts: at the chest or shoulder, in a
hang, or standing for lifts that begin by lowering the weight. The numbering of the Commons files
is not consistent, so the order was decided by looking at each pair. For `barbell-bench-press`,
`dumbbell-bench-press`, `back-extension`, `lying-triceps-extension`, `overhead-triceps-extension`
and `close-grip-bench-press` both orders are defensible; the pictures show the two end positions of
the movement either way. `side-plank` is a static hold with one picture, like `forearm-plank`, because
its two Commons frames are almost identical.

## Considered and rejected

The photographs of `free-exercise-db` were not used: its README says that the pictures are not
covered by the public-domain dedication of the data.

For `overhead-triceps-extension` the candidate "Seated two arm triceps extension with dumbbell" turned
out to show a bent-over kickback, which is a different exercise; "Seated triceps press with dumbbell"
is used instead. A standing barbell overhead extension was downloaded and not shipped. No Everkinetic
squat pair other than the wide-stance one has both frames, hence the caveat on `barbell-squat`.

## Adding or replacing a picture

1. Confirm the licence on the original page, not on a site that re-publishes the picture.
2. Check visually that equipment, position and movement match the exercise. Otherwise add a
   `caveat` in `src/content/exercises.ts`, or use `media: null`: the app then shows text only.
3. Store it in `public/exercises/`, add the row above, and update the credits in
   `src/features/settings/ImageCredits.tsx` if the author is new.

`src/content/illustrations.test.ts` fails if a file is missing, unused, undocumented, too large or
contains scripts or external references.
