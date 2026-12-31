// One-off importer: builds src/data/exercises.json from the public-domain
// free-exercise-db dataset (https://github.com/yuhonas/free-exercise-db, Unlicense)
// and downloads the start/end photos into public/ex/.
//
// Usage: node scripts/import-exercises.mjs <path-to-exercises.json> [--no-images]
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IMG_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';

// Curated list of common gym machines & cable stations.
// `src` = dataset id (for instructions/muscles/images). `look` = how to recognise the machine.
// `pattern` = the movement it trains, for the routine check: h-push, v-push, h-pull, v-pull, squat,
// hinge, lunge, core or carry. Flies and rear-delt work count with their plane; curls, triceps work,
// raises, shrugs and calf work have no pattern.
// `primary` / `secondary` = the muscles it trains, overriding the dataset's. The app splits shoulders into
// Front, Side and Rear Delts, and only credits muscles that do real work: squats and leg presses don't
// count for hamstrings or calves, and a deadlift is mainly glutes, hamstrings and lower back.
// `edits` = [find, replace] fixes to the dataset's instructions (a string or a regex). Each must match.
// The dataset's "(Note: ... foot positioning section)" refers to a page that isn't part of the app.
const STANCE_NOTE = [/ ?\(Note: For the purposes of this discussion[^)]*\)\.?/, ''];

const CURATED = [
  // ---------- Chest ----------
  { src: 'Machine_Bench_Press', primary: ['Chest'], secondary: ['Front Delts', 'Triceps'], pattern: 'h-push', name: 'Chest Press Machine', group: 'Chest', equipment: 'Machine',
    aliases: ['Seated Chest Press', 'Machine Chest Press', 'Machine Bench Press'],
    look: 'You sit upright with your back on a pad and push two handles forward from chest height. The weight comes from a stack of plates you select with a pin.' },
  { src: 'Leverage_Chest_Press', primary: ['Chest'], secondary: ['Front Delts', 'Triceps'], pattern: 'h-push', name: 'Plate-Loaded Chest Press', group: 'Chest', equipment: 'Plate-loaded',
    aliases: ['Hammer Strength Chest Press', 'Lever Chest Press', 'Iso-Lateral Chest Press'],
    look: 'Same motion as the chest press, but the machine has big lever arms with "horns" where you slide weight plates on, instead of a pin stack.' },
  { src: 'Leverage_Incline_Chest_Press', primary: ['Chest'], secondary: ['Front Delts', 'Triceps'], pattern: 'h-push', name: 'Incline Chest Press Machine', group: 'Chest', equipment: 'Machine',
    aliases: ['Incline Press Machine', 'Incline Lever Press'],
    look: 'The seat is reclined and the handles travel up and forward at an angle, toward the ceiling in front of you. Targets the upper chest.' },
  { src: 'Butterfly', primary: ['Chest'], secondary: ['Front Delts'], pattern: 'h-push', name: 'Pec Deck (Chest Fly Machine)', group: 'Chest', equipment: 'Machine',
    aliases: ['Butterfly', 'Pec Fly', 'Chest Fly Machine', 'Pec Deck Fly'],
    look: 'Seated with your back on the pad, arms out to the sides holding handles (or forearms on pads). You bring them together in front of your chest like a hug. Usually the same machine as the Reverse Pec Deck.' },
  { src: 'Cable_Crossover', primary: ['Chest'], secondary: ['Front Delts'], pattern: 'h-push', name: 'Cable Crossover (High Cable Fly)', group: 'Chest', equipment: 'Cable',
    aliases: ['Cable Fly', 'Standing Cable Fly', 'Crossovers', 'High-to-Low Cable Fly'],
    look: 'A big frame with two adjustable cable pulleys, one on each side (a "cable crossover station"). Pulleys set high; you stand in the middle and pull both handles down and together in front of you.' },
  { src: 'Low_Cable_Crossover', primary: ['Chest'], secondary: ['Front Delts'], pattern: 'h-push', name: 'Low-to-High Cable Fly', group: 'Chest', equipment: 'Cable',
    aliases: ['Low Cable Crossover', 'Low Cable Fly'],
    look: 'Same two-pulley cable station, but the pulleys are at the bottom. You sweep the handles up and together to chest height.' },
  { src: 'Smith_Machine_Bench_Press', primary: ['Chest'], secondary: ['Front Delts', 'Triceps'], pattern: 'h-push', name: 'Smith Machine Bench Press', group: 'Chest', equipment: 'Smith machine',
    aliases: ['Smith Bench', 'Smith Press'],
    look: 'A barbell locked inside two vertical rails (the "Smith machine") so it only moves straight up and down. You lie on a flat bench under it and twist the bar to unhook it.' },
  { src: 'Smith_Machine_Incline_Bench_Press', primary: ['Chest'], secondary: ['Front Delts', 'Triceps'], pattern: 'h-push', name: 'Smith Machine Incline Press', group: 'Chest', equipment: 'Smith machine',
    aliases: ['Smith Incline Bench', 'Incline Smith Press'],
    look: 'Smith machine (bar on rails) with an incline bench under it, so you press toward your upper chest.' },

  // ---------- Back ----------
  { src: 'Wide-Grip_Lat_Pulldown', primary: ['Lats'], secondary: ['Biceps', 'Middle Back', 'Rear Delts'], pattern: 'v-pull', name: 'Lat Pulldown', group: 'Back', equipment: 'Cable',
    aliases: ['Wide-Grip Pulldown', 'Lat Pull-Down', 'Pulldown', 'Front Pulldown'],
    look: 'You sit with your thighs locked under padded rollers and pull a long bar from above your head down to your upper chest. The cable comes from a pulley high above you.' },
  { src: 'Close-Grip_Front_Lat_Pulldown', primary: ['Lats'], secondary: ['Biceps', 'Middle Back', 'Rear Delts'], pattern: 'v-pull', name: 'Close-Grip Lat Pulldown', group: 'Back', equipment: 'Cable',
    aliases: ['Narrow-Grip Pulldown'],
    look: 'Same lat pulldown machine, but your hands are close together on the bar (about shoulder-width or narrower).' },
  { src: 'V-Bar_Pulldown', primary: ['Lats'], secondary: ['Biceps', 'Middle Back', 'Rear Delts'], pattern: 'v-pull', name: 'V-Bar Pulldown', group: 'Back', equipment: 'Cable',
    aliases: ['Close-Grip V-Handle Pulldown', 'Neutral-Grip Pulldown'],
    look: 'Lat pulldown machine with a small V-shaped double handle attached instead of the long bar. Palms face each other.' },
  { src: 'Underhand_Cable_Pulldowns', primary: ['Lats'], secondary: ['Biceps', 'Middle Back', 'Rear Delts'], pattern: 'v-pull', name: 'Reverse-Grip Lat Pulldown', group: 'Back', equipment: 'Cable',
    aliases: ['Underhand Pulldown', 'Supinated Pulldown', 'Chin-Up Grip Pulldown'],
    look: 'Lat pulldown machine, holding the bar with palms facing you (underhand).' },
  { src: 'Seated_Cable_Rows', primary: ['Middle Back'], secondary: ['Lats', 'Biceps', 'Rear Delts'], pattern: 'h-pull', name: 'Seated Cable Row', group: 'Back', equipment: 'Cable',
    aliases: ['Low Row', 'Cable Row', 'Seated Row (cable)', 'Long Pull'],
    look: 'A long low bench with a footplate at the end. You sit, put your feet on the plate, and pull a handle (often a V-handle) from a low pulley toward your belly.' },
  { src: 'Leverage_Iso_Row', primary: ['Middle Back'], secondary: ['Lats', 'Biceps', 'Rear Delts'], pattern: 'h-pull', name: 'Seated Row Machine', group: 'Back', equipment: 'Plate-loaded',
    aliases: ['Machine Row', 'Iso-Lateral Row', 'Hammer Strength Row', 'Chest-Supported Row Machine'],
    look: 'You sit facing a chest pad and pull two handles toward you, elbows going back. Your chest stays on the pad the whole time. Can be plate-loaded (photos) or a pin stack.' },
  { src: 'Leverage_High_Row', primary: ['Lats'], secondary: ['Middle Back', 'Biceps', 'Rear Delts'], pattern: 'v-pull', name: 'High Row Machine', group: 'Back', equipment: 'Plate-loaded',
    aliases: ['Iso-Lateral High Row', 'Hammer Strength High Row'],
    look: 'Seated with thighs under a pad. Handles start high and in front of you and you pull them down and back toward your chest, a mix between a pulldown and a row.' },
  { src: 'Lying_T-Bar_Row', primary: ['Middle Back'], secondary: ['Lats', 'Biceps', 'Rear Delts'], pattern: 'h-pull', name: 'Chest-Supported T-Bar Row', group: 'Back', equipment: 'Plate-loaded',
    aliases: ['T-Bar Row Machine', 'Incline Lever Row'],
    look: 'You stand on a foot platform and lean your chest on an angled pad, then lift a lever arm with handles up toward your chest.' },
  { src: 'Straight-Arm_Pulldown', pattern: 'v-pull', name: 'Straight-Arm Pulldown', group: 'Back', equipment: 'Cable',
    aliases: ['Lat Pushdown', 'Straight-Arm Lat Pulldown', 'Cable Pullover'],
    look: 'Standing at a high cable pulley with a straight bar or rope. Your arms stay straight while you sweep the bar down to your thighs.' },
  { id: 'Assisted_Pull-Up_Machine', pattern: 'v-pull', src: 'Pullups', name: 'Assisted Pull-Up Machine', group: 'Back', equipment: 'Machine',
    aliases: ['Gravitron', 'Assisted Chin-Up', 'Assisted Pull-Up'], assisted: true,
    look: 'A tall machine with pull-up handles at the top and a knee pad (or step platform) that pushes you up. The weight you select HELPS you, so more weight = easier. (Photos show a regular pull-up; same movement.)',
    instructions: [
      'Select the assistance weight with the pin. More weight means more help, so start high.',
      'Climb the steps, grab the top handles (palms forward, a bit wider than shoulders), and kneel/stand on the pad.',
      'Pull yourself up until your chin is above the handles, driving your elbows down toward your ribs.',
      'Lower yourself slowly until your arms are straight. Repeat.',
      'As you get stronger, LOWER the assistance weight. Bro counts your effective load as bodyweight minus assistance.',
    ] },
  { src: 'Hyperextensions_Back_Extensions', pattern: 'hinge', name: 'Back Extension (Roman Chair)', group: 'Back', equipment: 'Bench',
    aliases: ['Hyperextension', '45° Back Extension', 'Roman Chair'], bwFactor: 0.5,
    look: 'An angled bench where your hips rest on a pad and your ankles are locked under rollers. You bend forward at the waist and raise your torso back up. Log 0 kg if you use no extra plate.' },

  // ---------- Shoulders ----------
  { src: 'Machine_Shoulder_Military_Press', primary: ['Front Delts'], secondary: ['Side Delts', 'Triceps'], pattern: 'v-push', name: 'Shoulder Press Machine', group: 'Shoulders', equipment: 'Machine',
    aliases: ['Seated Shoulder Press', 'Machine Overhead Press', 'Machine Military Press'],
    look: 'Seated upright with back support and handles at shoulder height that you press straight up overhead.' },
  { src: 'Leverage_Shoulder_Press', primary: ['Front Delts'], secondary: ['Side Delts', 'Triceps'], pattern: 'v-push', name: 'Plate-Loaded Shoulder Press', group: 'Shoulders', equipment: 'Plate-loaded',
    aliases: ['Hammer Strength Shoulder Press', 'Lever Shoulder Press'],
    look: 'Shoulder press with lever arms and horns for weight plates instead of a pin stack.' },
  { src: 'Reverse_Machine_Flyes', primary: ['Rear Delts'], secondary: ['Middle Back'], pattern: 'h-pull', name: 'Reverse Pec Deck (Rear Delt Fly)', group: 'Shoulders', equipment: 'Machine',
    aliases: ['Rear Delt Machine', 'Reverse Fly Machine', 'Rear Delt Fly', 'Reverse Butterfly'],
    look: 'Usually the same machine as the Pec Deck, but you sit FACING the pad (chest against it) and push the handles back and out to your sides.' },
  { src: 'Standing_Low-Pulley_Deltoid_Raise', primary: ['Side Delts'], secondary: [], name: 'Cable Lateral Raise', group: 'Shoulders', equipment: 'Cable',
    aliases: ['Single-Arm Cable Lateral Raise', 'Cable Side Raise'],
    look: 'Standing sideways next to a low cable pulley, you raise one arm out to the side up to shoulder height.' },
  { src: 'Face_Pull', primary: ['Rear Delts'], secondary: ['Middle Back', 'Traps'], pattern: 'h-pull', name: 'Face Pull', group: 'Shoulders', equipment: 'Cable',
    aliases: ['Rope Face Pull', 'Cable Face Pull'],
    look: 'A rope attached to a cable pulley at about face height. You pull the rope toward your forehead, hands splitting apart, elbows high.' },
  { src: 'Front_Cable_Raise', primary: ['Front Delts'], secondary: [], name: 'Cable Front Raise', group: 'Shoulders', equipment: 'Cable',
    aliases: ['Front Raise (cable)'],
    look: 'Facing away from a low pulley, you raise the handle straight in front of you to shoulder height.' },
  { src: 'Upright_Cable_Row', edits: [['Continue to lift it until it nearly touches your chin.', 'Stop when your upper arms are level with your shoulders: pulling higher can irritate the shoulder joint.']], primary: ['Side Delts'], secondary: ['Traps'], name: 'Cable Upright Row', group: 'Shoulders', equipment: 'Cable',
    aliases: ['Upright Row (cable)'],
    look: 'Facing a low pulley with a short bar, you pull the bar straight up along your body to chest height, elbows leading.' },
  { src: 'Smith_Machine_Overhead_Shoulder_Press', primary: ['Front Delts'], secondary: ['Side Delts', 'Triceps'], pattern: 'v-push', name: 'Smith Machine Shoulder Press', group: 'Shoulders', equipment: 'Smith machine',
    aliases: ['Smith Overhead Press', 'Smith Military Press'],
    look: 'Smith machine (bar on rails) with an upright bench under it; you press the bar overhead.' },
  { src: 'Leverage_Shrug', name: 'Shrug Machine', group: 'Shoulders', equipment: 'Machine',
    aliases: ['Lever Shrug', 'Machine Shrug', 'Trap Shrug'],
    look: 'You hold handles at your sides (or have pads on your shoulders) and lift your shoulders straight up toward your ears.' },

  // ---------- Arms ----------
  { src: 'Machine_Bicep_Curl', name: 'Bicep Curl Machine', group: 'Arms', equipment: 'Machine',
    aliases: ['Machine Curl', 'Seated Bicep Curl', 'Arm Curl Machine'],
    look: 'Seated with the back of your upper arms resting on an angled pad. You curl the handles up toward your shoulders.' },
  { src: 'Machine_Preacher_Curls', name: 'Preacher Curl Machine', group: 'Arms', equipment: 'Machine',
    aliases: ['Machine Preacher Curl'],
    look: 'Very similar to the bicep curl machine: arms rest on a sloped "preacher" pad in front of you while you curl the handle up.' },
  { src: 'Standing_Biceps_Cable_Curl', name: 'Cable Bicep Curl', group: 'Arms', equipment: 'Cable',
    aliases: ['Cable Curl', 'Straight-Bar Cable Curl'],
    look: 'Standing facing a low pulley with a short straight or EZ bar attached. You curl the bar up to your chest.' },
  { src: 'Cable_Hammer_Curls_-_Rope_Attachment', primary: ['Biceps'], secondary: ['Forearms'], name: 'Cable Rope Hammer Curl', group: 'Arms', equipment: 'Cable',
    aliases: ['Rope Hammer Curl', 'Rope Curl'],
    look: 'Low pulley with a rope attached; palms face each other while you curl the rope up.' },
  { src: 'Triceps_Pushdown', name: 'Triceps Pushdown (Bar)', group: 'Arms', equipment: 'Cable',
    aliases: ['Cable Pushdown', 'Tricep Pushdown', 'Press-Down', 'Triceps Pressdown'],
    look: 'Standing at a high pulley with a short bar. Keep your elbows tucked at your sides and push the bar down until your arms are straight.' },
  { src: 'Triceps_Pushdown_-_Rope_Attachment', name: 'Triceps Rope Pushdown', group: 'Arms', equipment: 'Cable',
    aliases: ['Rope Pushdown', 'Rope Pressdown'],
    look: 'High pulley with a rope (two ends with knobs). Push down and spread the rope ends apart at the bottom.' },
  { src: 'Triceps_Pushdown_-_V-Bar_Attachment', name: 'Triceps V-Bar Pushdown', group: 'Arms', equipment: 'Cable',
    aliases: ['V-Bar Pressdown'],
    look: 'High pulley with a small V-shaped handle; push down until your arms are straight.' },
  { src: 'Cable_Rope_Overhead_Triceps_Extension', name: 'Overhead Cable Triceps Extension', group: 'Arms', equipment: 'Cable',
    aliases: ['Overhead Rope Extension', 'Overhead Triceps Extension (cable)'],
    look: 'Facing away from the cable with the rope behind your head; extend your arms forward and up until straight.' },
  { src: 'Machine_Triceps_Extension', name: 'Triceps Extension Machine', group: 'Arms', equipment: 'Machine',
    aliases: ['Machine Triceps Extension', 'Seated Triceps Extension'],
    look: 'Seated with your elbows on a pad in front of you; you push the handles down/forward by straightening your arms.' },
  { src: 'Dip_Machine', primary: ['Triceps'], secondary: ['Chest', 'Front Delts'], pattern: 'v-push', name: 'Seated Dip Machine', group: 'Arms', equipment: 'Machine',
    aliases: ['Triceps Dip Machine', 'Seated Dip'],
    look: 'Seated, hands on handles beside your hips. You push the handles down until your arms are straight.' },
  { id: 'Assisted_Dip_Machine', primary: ['Triceps'], secondary: ['Chest', 'Front Delts'], pattern: 'v-push', src: 'Dips_-_Triceps_Version', name: 'Assisted Dip Machine', group: 'Arms', equipment: 'Machine',
    aliases: ['Gravitron Dip', 'Assisted Dips'], assisted: true,
    look: 'Same machine as the Assisted Pull-Up (Gravitron), using the lower parallel handles. The weight you select HELPS you, so more weight = easier. (Photos show a regular dip; same movement.)',
    instructions: [
      'Select the assistance weight with the pin. More weight means more help.',
      'Grip the parallel dip handles and kneel/stand on the assist pad with arms straight.',
      'Lower yourself by bending your elbows until your upper arms are about parallel to the floor.',
      'Push back up until your arms are straight. Keep your torso fairly upright for triceps.',
      'As you get stronger, LOWER the assistance weight. Bro counts your effective load as bodyweight minus assistance.',
    ] },

  // ---------- Legs ----------
  { src: 'Leg_Press', edits: [STANCE_NOTE], primary: ['Quadriceps'], secondary: ['Glutes', 'Adductors'], pattern: 'squat', name: 'Leg Press', group: 'Legs', equipment: 'Plate-loaded',
    aliases: ['45° Leg Press', 'Sled Leg Press', 'Seated Leg Press'],
    look: 'You sit reclined with your feet on a big platform and push it away with your legs. Safety handles at your sides lock/unlock the sled.' },
  { src: 'Hack_Squat', edits: [['Tip: If you performed the exercise correctly, the front of the knees should make an imaginary straight line with the toes that is perpendicular to the front. If your knees are past that imaginary line (if they are past your toes) then you are placing undue stress on the knee and the exercise has been performed incorrectly.', 'Tip: Your knees can travel forward past your toes; keep them in line with your feet and your heels down.'], STANCE_NOTE], primary: ['Quadriceps'], secondary: ['Glutes', 'Adductors'], pattern: 'squat', name: 'Hack Squat Machine', group: 'Legs', equipment: 'Plate-loaded',
    aliases: ['Hack Squat', 'Machine Squat'],
    look: 'You stand on an angled foot platform with your back against a pad and shoulders under pads, then squat down and up along rails.' },
  { src: 'Leg_Extensions', name: 'Leg Extension', group: 'Legs', equipment: 'Machine',
    aliases: ['Quad Extension', 'Knee Extension', 'Leg Extension Machine'],
    look: 'Seated with a padded roller in front of your lower shins. You straighten your legs, lifting the roller up.' },
  { src: 'Seated_Leg_Curl', name: 'Seated Leg Curl', group: 'Legs', equipment: 'Machine',
    aliases: ['Seated Hamstring Curl', 'Leg Curl Machine'],
    look: 'Seated, legs straight out over a roller pad with another pad locking your thighs. You bend your knees, pulling the roller down and under you.' },
  { src: 'Lying_Leg_Curls', edits: [[' (or you can also use any of the other two stances described on the foot positioning section)', '']], name: 'Lying Leg Curl', group: 'Legs', equipment: 'Machine',
    aliases: ['Prone Leg Curl', 'Lying Hamstring Curl'],
    look: 'Lying face down on a bench with your ankles under a padded roller. You curl your heels toward your butt.' },
  { src: 'Standing_Leg_Curl', name: 'Standing Leg Curl', group: 'Legs', equipment: 'Machine',
    aliases: ['Single-Leg Standing Curl'],
    look: 'Standing on one leg, the back of the other ankle against a roller pad. You curl that heel up behind you.' },
  { src: 'Thigh_Abductor', name: 'Hip Abduction Machine', group: 'Legs', equipment: 'Machine',
    aliases: ['Abductor Machine', 'Outer Thigh Machine', 'Hip Abductor'],
    look: 'Seated with pads on the OUTSIDE of your knees. You push your legs apart.' },
  { src: 'Thigh_Adductor', primary: ['Adductors'], secondary: [], name: 'Hip Adduction Machine', group: 'Legs', equipment: 'Machine',
    aliases: ['Adductor Machine', 'Inner Thigh Machine', 'Hip Adductor'],
    look: 'Seated with pads on the INSIDE of your knees. You squeeze your legs together. Often the same machine as abduction with the pads flipped.' },
  { src: 'Smith_Machine_Squat', edits: [['Tip: If you performed the exercise correctly, the front of the knees should make an imaginary straight line with the toes that is perpendicular to the front. If your knees are past that imaginary line (if they are past your toes) then you are placing undue stress on the knee and the exercise has been performed incorrectly.', 'Tip: Your knees can travel forward past your toes; keep them in line with your feet and your heels down.'], STANCE_NOTE], primary: ['Quadriceps'], secondary: ['Glutes', 'Adductors'], pattern: 'squat', name: 'Smith Machine Squat', group: 'Legs', equipment: 'Smith machine',
    aliases: ['Smith Squat'],
    look: 'Bar on rails (Smith machine) resting on your upper back; you squat down and stand back up.' },
  { src: 'Standing_Calf_Raises', name: 'Standing Calf Raise Machine', group: 'Legs', equipment: 'Machine',
    aliases: ['Standing Calf Raise', 'Calf Machine'],
    look: 'Standing with your shoulders under pads and the balls of your feet on the edge of a block. You rise up onto your toes.' },
  { src: 'Seated_Calf_Raise', name: 'Seated Calf Raise Machine', group: 'Legs', equipment: 'Machine',
    aliases: ['Seated Calf Raise'],
    look: 'Seated with a pad pressing down on top of your knees and the balls of your feet on a block. You raise your heels.' },
  { src: 'Calf_Press_On_The_Leg_Press_Machine', name: 'Calf Press (on Leg Press)', group: 'Legs', equipment: 'Plate-loaded',
    aliases: ['Leg Press Calf Raise', 'Calf Press'],
    look: 'On the leg press, only the balls of your feet are on the bottom edge of the platform. Legs stay straight and you push with your toes.' },

  // ---------- Glutes ----------
  { src: 'One-Legged_Cable_Kickback', name: 'Cable Glute Kickback', group: 'Glutes', equipment: 'Cable',
    aliases: ['Cable Kickback', 'Glute Kickback'],
    look: 'An ankle strap clipped to a low pulley. Facing the machine, you kick one leg straight back.' },
  // The same kick turned outward, which the dataset doesn't have, so written here with drawings. Abductors is the
  // side of the hip, where the glute medius is.
  { src: null, id: 'Glute_Med_Kickback', photos: 2, primary: ['Abductors', 'Glutes'], secondary: ['Hamstrings'], name: 'Glute Med Kickback', group: 'Glutes', equipment: 'Cable',
    aliases: ['Glute Medius Kickback', 'Diagonal Cable Kickback', 'Angled Cable Kickback', '45° Cable Kickback', 'Patada de glúteo medio', 'Patada diagonal en polea'],
    look: 'An ankle strap clipped to a low pulley, like the cable glute kickback, but you kick back and out to the side at an angle instead of straight back. The angle brings in the glute medius, on the side of your hip. Log the weight on the stack and the reps for one leg.',
    instructions: [
      'Clip an ankle strap to the lowest pulley and put it on one ankle. Face the machine, hold the frame, and step back until the cable is tight.',
      'Turn your body a little, so the pulley is in front of you and slightly toward your standing leg. Lean forward a little from the hips, soften your standing knee and brace your abs.',
      'With the working leg almost straight, kick it back and out to the side, about 30 to 45° from straight behind you, until you feel the side of your glute squeeze.',
      "Keep your hips level and your lower back still. The kick is short: if you have to lean over or arch to go higher, you've gone too far.",
      'Hold for a second, then bring the leg back slowly without letting the weight pull it. Do all the reps on one leg, then switch.',
      'Start lighter than on a straight kickback. The glute medius is a small muscle, so go up only when every rep looks the same.',
    ] },
  { src: 'Pull_Through', pattern: 'hinge', name: 'Cable Pull-Through', group: 'Glutes', equipment: 'Cable',
    aliases: ['Rope Pull-Through'],
    look: 'Facing away from a low pulley with a rope between your legs. Hinge at the hips, then stand up tall, squeezing your glutes.' },
  // The glute staples of most programs. The two machines aren't in the dataset, so they're written here
  // in full, with drawings; brands differ, so the look says what to find.
  { src: null, id: 'Hip_Thrust_Machine', photos: 2, primary: ['Glutes'], secondary: ['Hamstrings'], pattern: 'hinge', name: 'Hip Thrust Machine', group: 'Glutes', equipment: 'Machine',
    aliases: ['Glute Drive', 'Glute Bridge Machine', 'Hip Thrust (machine)', 'Máquina de hip thrust', 'Empuje de cadera en máquina'],
    look: 'You sit low with your upper back against a pad and a padded belt or bar across your hips, feet flat in front of you, and drive your hips up until your body is flat from knees to shoulders. Often sold as a Glute Drive. The weight is plates on horns or a pin stack.',
    instructions: [
      'Set the back pad just below your shoulder blades, and put the belt or pad across the crease of your hips, not your belly.',
      'Feet flat and about hip-width apart, far enough forward that your shins are vertical at the top.',
      'Tuck your chin and keep your ribs down. Drive through your heels and squeeze your glutes to lift your hips until your body is flat from knees to shoulders.',
      'Pause for a second at the top without arching your lower back, then lower under control until your hips nearly touch down.',
      'Feel it in your hamstrings more than your glutes? Bring your feet a little closer. In the front of your thighs? Move them a little further away.',
    ] },
  { src: null, id: 'Glute_Kickback_Machine', photos: 2, primary: ['Glutes'], secondary: ['Hamstrings'], name: 'Glute Kickback Machine', group: 'Glutes', equipment: 'Machine',
    aliases: ['Glute Machine', 'Rear Kick Machine', 'Glute Isolator', 'Máquina de patada de glúteo', 'Patada de glúteo en máquina'],
    look: 'You lean onto a chest pad (kneeling or standing) and push a foot plate or leg pad back and up with one leg, against a pin stack. Log the weight and the reps for one leg.',
    instructions: [
      'Set the chest pad so you can lean on it with a flat back, hands on the handles.',
      'Put one foot on the plate, or the back of your knee under the pad. The other leg stays on the platform.',
      'Push the working leg back and up by squeezing your glute, until your hip is straight. Keep your lower back still: the movement comes from the hip, not from arching.',
      'Return slowly until your knee is under your hip. Do all the reps on one leg, then switch.',
    ] },
  { src: 'Butt_Lift_Bridge', primary: ['Glutes'], secondary: ['Hamstrings'], pattern: 'hinge', name: 'Glute Bridge', group: 'Glutes', equipment: 'Bodyweight', bwFactor: 0.4,
    aliases: ['Floor Bridge', 'Hip Bridge', 'Butt Lift', 'Puente de glúteo', 'Puente de glúteos'],
    look: 'Lying on your back with knees bent and feet flat, you lift your hips until your body is straight from knees to shoulders. Log 0 kg for bodyweight, or the weight of a dumbbell or plate held on your hips.' },
  { src: 'Single_Leg_Glute_Bridge', primary: ['Glutes'], secondary: ['Hamstrings'], pattern: 'hinge', name: 'Single-Leg Glute Bridge', group: 'Glutes', equipment: 'Bodyweight', bwFactor: 0.4,
    aliases: ['One-Leg Glute Bridge', 'Puente de glúteo a una pierna'],
    look: 'A glute bridge with one foot on the floor and the other leg lifted, so one glute does the work. Log the reps for one leg.' },
  { src: 'Glute_Kickback', primary: ['Glutes'], secondary: ['Hamstrings'], name: 'Donkey Kick', group: 'Glutes', equipment: 'Bodyweight', bwFactor: 0.15,
    aliases: ['Kneeling Glute Kickback', 'Quadruped Kickback', 'Patada de burro', 'Patada de glúteo en el suelo'],
    look: 'On all fours on a mat, you lift one bent leg back and up until your thigh is level with your back. Log the reps for one leg, and an ankle weight in + kg if you use one.' },
  { src: 'One-Arm_Kettlebell_Swings', primary: ['Glutes', 'Hamstrings'], secondary: ['Lower Back', 'Abdominals'], pattern: 'hinge', name: 'Kettlebell Swing', group: 'Glutes', equipment: 'Kettlebell',
    aliases: ['KB Swing', 'Russian Swing', 'Two-Hand Swing', 'Swing con pesa rusa', 'Balanceo con kettlebell'],
    look: 'Holding one kettlebell (with two hands, or one), you hinge and swing it back between your legs, then snap your hips forward so it floats to chest height. A hip hinge powered by the glutes, not a squat or a front raise. Log the kettlebell.',
    instructions: [
      'Stand with your feet a little wider than your hips and the kettlebell on the floor a foot in front of you.',
      'Hinge at the hips with a flat back, grab the handle and hike it back between your legs like a football snap.',
      'Drive your hips forward hard and squeeze your glutes to stand tall. Your arms stay loose: the hips send the bell up to about chest height.',
      'Let it fall back between your legs, hinging at the hips again as it passes your thighs, and go straight into the next rep.',
      'Keep your back flat and your heels down the whole time. Stop the set when the hinge turns into a squat or your back starts to round.',
    ] },

  // ---------- Dumbbells ----------
  // loadFactor 2 = log the weight of ONE dumbbell; both arms/dumbbells count toward kg moved.
  { src: 'Dumbbell_Bicep_Curl', name: 'Standing Dumbbell Curl', group: 'Arms', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Dumbbell Curl', 'DB Curl', 'Bicep Curl (dumbbells)'],
    look: 'Standing, a dumbbell in each hand, arms straight down, palms facing forward. Curl both up toward your shoulders keeping your elbows pinned to your sides.' },
  { src: 'Hammer_Curls', primary: ['Biceps'], secondary: ['Forearms'], name: 'Dumbbell Hammer Curl', group: 'Arms', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Hammer Curl', 'Neutral-Grip Curl'],
    look: 'Like the dumbbell curl, but your palms face each other the whole time (holding the dumbbells like hammers).' },
  { src: 'Incline_Dumbbell_Curl', name: 'Incline Dumbbell Curl', group: 'Arms', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Incline Curl', 'Incline Bench Curl'],
    look: 'Sitting back on an INCLINED bench (backrest tilted ~45-60°), arms hanging straight down behind your body with a dumbbell in each hand. You curl them up. The bench angle stretches the biceps more.' },
  { src: 'Standing_Dumbbell_Triceps_Extension', name: 'Dumbbell Overhead Triceps Extension', group: 'Arms', equipment: 'Dumbbell',
    aliases: ['Dumbbell Tricep Extension', 'Overhead Dumbbell Extension', 'French Press (dumbbell)'],
    look: 'Standing, holding ONE dumbbell with both hands above your head. Lower it behind your head by bending only the elbows, then push it back up. Log the weight of that one dumbbell.' },
  { src: 'Seated_Triceps_Press', name: 'Seated Dumbbell Triceps Extension', group: 'Arms', equipment: 'Dumbbell',
    aliases: ['Seated Overhead Triceps Extension', 'Seated Tricep Extension'],
    look: 'Same as the overhead triceps extension (one dumbbell, both hands, lowered behind the head) but sitting on a bench with back support.' },
  { src: 'Lying_Dumbbell_Tricep_Extension', primary: ['Triceps'], secondary: [], name: 'Lying Dumbbell Triceps Extension', group: 'Arms', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Dumbbell Skull Crusher', 'Lying Tricep Extension'],
    look: 'Lying on a flat bench with a dumbbell in each hand, arms straight up. Bend only the elbows to lower the dumbbells beside your head, then straighten your arms.' },
  { src: 'Tricep_Dumbbell_Kickback', name: 'Dumbbell Triceps Kickback', group: 'Arms', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Tricep Kickback', 'Kickbacks'],
    look: 'Bent forward (often a knee and hand on a bench), upper arm parallel to the floor. Straighten your elbow to push the dumbbell back. Log one dumbbell; Bro assumes you do both arms.' },
  { src: 'Side_Lateral_Raise', primary: ['Side Delts'], secondary: [], name: 'Dumbbell Lateral Raise', group: 'Shoulders', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Side Lateral Raise', 'Lateral Raise', 'Side Raise', 'DB Lateral Raise'],
    look: 'Standing with a dumbbell in each hand at your sides. Raise both arms out to the sides up to shoulder height (like wings), slight bend in the elbows, then lower slowly.' },
  // oneDumbbell = also done with one dumbbell in both hands. The logger asks which, and the two compare by total weight.
  { src: 'Front_Dumbbell_Raise', edits: [['performed for each arm.', 'performed for each arm. With only one dumbbell, hold it in both hands and raise it the same way, or do all the reps with one arm and then the other.']], primary: ['Front Delts'], secondary: [], name: 'Dumbbell Front Raise', group: 'Shoulders', equipment: 'Dumbbell', loadFactor: 2, oneDumbbell: true,
    aliases: ['Front Raise', 'One-Dumbbell Front Raise', 'Two-Hand Front Raise', 'Elevaciones frontales', 'Elevación frontal con mancuerna'],
    look: 'Standing with a dumbbell in each hand in front of your thighs, or just one held in both hands. Raise it straight in front of you to shoulder height. Pick how you held it when you log. One arm at a time counts as one in each hand: log the dumbbell and the reps for one arm.' },
  { src: 'Dumbbell_Shoulder_Press', primary: ['Front Delts'], secondary: ['Side Delts', 'Triceps'], pattern: 'v-push', name: 'Dumbbell Shoulder Press', group: 'Shoulders', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Seated Dumbbell Press', 'DB Shoulder Press', 'Dumbbell Overhead Press'],
    look: 'Sitting on an upright bench, dumbbells at shoulder height, palms forward. Press them up overhead until your arms are straight.' },
  { src: 'Reverse_Flyes', primary: ['Rear Delts'], secondary: ['Middle Back'], pattern: 'h-pull', name: 'Dumbbell Rear Delt Fly', group: 'Shoulders', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Reverse Fly', 'Bent-Over Reverse Fly', 'Rear Delt Raise'],
    look: 'Bent forward at the hips with a dumbbell in each hand hanging down. Raise both arms out to the sides, squeezing your shoulder blades.' },
  { src: 'Dumbbell_Shrug', primary: ['Traps'], secondary: ['Forearms'], name: 'Dumbbell Shrug', group: 'Shoulders', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['DB Shrug'],
    look: 'Standing with heavy dumbbells at your sides; lift your shoulders straight up toward your ears and lower.' },
  { src: 'Incline_Dumbbell_Press', primary: ['Chest'], secondary: ['Front Delts', 'Triceps'], pattern: 'h-push', name: 'Incline Dumbbell Press', group: 'Chest', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Incline DB Press', 'Incline Dumbbell Bench Press', 'Incline Press (dumbbells)'],
    look: 'Lying back on an INCLINED bench (~30-45°) with a dumbbell in each hand at chest level. Press them up until your arms are straight above your upper chest.' },
  { src: 'Incline_Dumbbell_Flyes', primary: ['Chest'], secondary: ['Front Delts'], pattern: 'h-push', name: 'Incline Dumbbell Fly', group: 'Chest', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Incline Fly', 'Incline Flyes'],
    look: 'Lying on an incline bench, dumbbells above your chest, palms facing each other. Open your arms wide in an arc (slightly bent elbows), then bring them back together like a hug.' },
  { src: 'Dumbbell_Bench_Press', primary: ['Chest'], secondary: ['Front Delts', 'Triceps'], pattern: 'h-push', name: 'Dumbbell Bench Press', group: 'Chest', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Flat Dumbbell Press', 'DB Bench Press'],
    look: 'Lying on a FLAT bench with a dumbbell in each hand at chest level. Press them up until your arms are straight.' },
  { src: 'Dumbbell_Flyes', primary: ['Chest'], secondary: ['Front Delts'], pattern: 'h-push', name: 'Dumbbell Fly', group: 'Chest', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Flat Dumbbell Fly', 'Chest Fly (dumbbells)'],
    look: 'Lying on a flat bench, dumbbells above your chest. Open your arms wide in an arc, then bring them back together.' },
  { src: 'One-Arm_Dumbbell_Row', primary: ['Middle Back'], secondary: ['Lats', 'Biceps', 'Rear Delts'], pattern: 'h-pull', name: 'One-Arm Dumbbell Row', group: 'Back', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Dumbbell Row', 'Single-Arm Row', 'DB Row'],
    look: 'One knee and one hand on a flat bench, back flat. Pull a dumbbell from the floor up to your hip with the other arm. Log one dumbbell; Bro assumes you do both sides.' },
  { src: 'Dumbbell_Lunges', primary: ['Quadriceps', 'Glutes'], secondary: ['Adductors'], pattern: 'lunge', name: 'Dumbbell Lunge', group: 'Legs', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Lunges', 'DB Lunge'],
    look: 'Standing with a dumbbell in each hand at your sides. Step forward and lower until both knees are bent ~90°, then push back up.' },
  // One weight held at the chest, so no loadFactor: log the dumbbell or kettlebell itself.
  { src: 'Goblet_Squat', primary: ['Quadriceps', 'Glutes'], secondary: ['Adductors', 'Abdominals'], pattern: 'squat', name: 'Goblet Squat', group: 'Legs', equipment: 'Dumbbell',
    aliases: ['Dumbbell Goblet Squat', 'Kettlebell Goblet Squat', 'Sentadilla goblet', 'Sentadilla copa'],
    look: 'Standing with one dumbbell held upright against your chest, hands cupped under the top end (or a kettlebell by its horns). You squat down between your knees with your chest up, then stand. Log the weight of the one dumbbell.',
    instructions: [
      'Hold one dumbbell upright against your chest, both hands cupped under the top end, elbows pointing down. A kettlebell held by the horns works the same way.',
      'Stand with your feet a little wider than your hips, toes turned slightly out.',
      'Sit down between your knees, keeping your chest up and the weight touching your chest. Let your knees travel forward over your toes and push them out in line with your feet.',
      'Go as deep as you can with a flat back and your heels down, then drive through your whole foot to stand up.',
      'Breathe in and brace before each rep, and breathe out as you stand.',
    ] },
  { src: 'Split_Squat_with_Dumbbells', primary: ['Quadriceps', 'Glutes'], secondary: ['Adductors'], pattern: 'lunge', name: 'Bulgarian Split Squat', group: 'Legs', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Rear-Foot-Elevated Split Squat', 'RFESS', 'Split Squat', 'Sentadilla búlgara', 'Búlgara'],
    look: 'One foot forward, the top of your other foot resting on a bench behind you, a dumbbell in each hand. You drop straight down on the front leg, then stand. Log one dumbbell and the reps for one leg.',
    instructions: [
      'Stand about a long stride in front of a flat bench, facing away from it, a dumbbell in each hand. Rest the top of one foot on the bench behind you.',
      'Lower straight down until your back knee nearly touches the floor, keeping your front heel down and the front knee in line with your foot.',
      'Drive through your whole front foot to stand back up. Do all the reps on one leg, then switch.',
      'A longer stance and a slight forward lean put more of the work on your glutes; a shorter stance and an upright torso, more on your quads.',
    ] },
  { src: 'Dumbbell_Rear_Lunge', primary: ['Quadriceps', 'Glutes'], secondary: ['Adductors'], pattern: 'lunge', name: 'Dumbbell Reverse Lunge', group: 'Legs', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Reverse Lunge', 'Rear Lunge', 'Back Lunge', 'Zancada hacia atrás', 'Estocada atrás'],
    look: 'Standing with a dumbbell in each hand, you step one foot back and lower until both knees are bent, then step back up. Easier on the knees than a forward lunge. Log one dumbbell and the reps for one leg.',
    instructions: [
      'Stand tall with a dumbbell in each hand at your sides, feet about hip-width apart.',
      'Step one foot back about two feet and lower until your back knee nearly touches the floor. Keep your torso upright and your front heel down.',
      'Push through your front foot to bring the back foot forward and stand up again.',
      'Do all the reps on one leg, then switch, or alternate legs. A slight forward lean puts more of the work on your glutes.',
    ] },
  { src: 'Dumbbell_Step_Ups', primary: ['Quadriceps', 'Glutes'], secondary: ['Adductors'], pattern: 'lunge', name: 'Dumbbell Step-Up', group: 'Legs', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Step-Up', 'Box Step-Up', 'Bench Step-Up', 'Subida al cajón', 'Subidas al banco'],
    look: 'With a dumbbell in each hand, you step up onto a box or bench with one foot and stand up on it, then step back down. Log one dumbbell and the reps for one leg.',
    instructions: [
      'Stand facing a sturdy box or bench about knee height, a dumbbell in each hand.',
      'Put one whole foot on the box. Lean slightly forward and drive through that foot to stand up on the box, without pushing off the back foot.',
      'Step down slowly with the other leg, keeping the working foot on the box.',
      'Do all the reps on one leg, then switch. A higher box and more forward lean work the glutes more.',
    ] },
  { src: 'Plie_Dumbbell_Squat', primary: ['Quadriceps', 'Glutes', 'Adductors'], secondary: [], pattern: 'squat', name: 'Dumbbell Sumo Squat', group: 'Legs', equipment: 'Dumbbell',
    aliases: ['Sumo Squat', 'Plié Squat', 'Plie Squat', 'Sentadilla sumo', 'Sentadilla plié'],
    look: 'Feet wide and toes turned out, one heavy dumbbell hanging straight down between your legs, held by one end. You squat straight down and stand. Works the inner thighs and glutes more than a regular squat. Log the one dumbbell.' },
  { src: 'Kettlebell_One-Legged_Deadlift', primary: ['Hamstrings', 'Glutes'], secondary: ['Lower Back'], pattern: 'hinge', name: 'Single-Leg Romanian Deadlift', group: 'Legs', equipment: 'Dumbbell',
    aliases: ['Single-Leg RDL', 'SL RDL', 'One-Leg Deadlift', 'Peso muerto a una pierna', 'Peso muerto rumano unilateral'],
    look: 'Standing on one leg with a dumbbell or kettlebell in your hand, you hinge forward as your free leg rises behind you, then stand. Trains the glutes, hamstrings and balance. Log the weight in your hand and the reps for one leg.',
    instructions: [
      'Stand on one leg with a slight bend in the knee, holding a dumbbell or kettlebell in the opposite hand.',
      'Push your hips back and tip forward from the hips, letting your free leg rise straight behind you, until your torso is nearly level with the floor or your hamstrings stop you.',
      'Keep your back flat and your hips square to the floor: the raised foot points down, not out to the side.',
      'Squeeze the glute of your standing leg to come back up. Do all the reps on one leg, then switch. Touch a wall or rack with your free hand if you need help to balance.',
    ] },
  { src: 'Stiff-Legged_Dumbbell_Deadlift', primary: ['Hamstrings', 'Glutes'], secondary: ['Lower Back'], pattern: 'hinge', name: 'Dumbbell Romanian Deadlift', group: 'Legs', equipment: 'Dumbbell', loadFactor: 2,
    aliases: ['Dumbbell RDL', 'Stiff-Leg Deadlift', 'DB Deadlift'],
    look: 'Standing with dumbbells in front of your thighs. Push your hips back and lower the dumbbells along your legs with a flat back, then stand up squeezing your glutes.' },
  // Not in the dataset (it only has the one-legged and clean versions), so written here in full, with drawings.
  { src: null, id: 'Kettlebell_Deadlift', photos: 2, primary: ['Glutes', 'Hamstrings'], secondary: ['Quadriceps', 'Lower Back', 'Forearms'], pattern: 'hinge', name: 'Kettlebell Deadlift', group: 'Legs', equipment: 'Kettlebell',
    aliases: ['Single Kettlebell Deadlift', 'KB Deadlift', 'Kettlebell Sumo Deadlift', 'Peso muerto con kettlebell', 'Peso muerto con pesa rusa'],
    look: 'One kettlebell on the floor between your feet, held by the handle with both hands. You push your hips back to reach it with a flat back, then stand up tall. The first deadlift most people learn. Log the one kettlebell.',
    instructions: [
      'Stand with your feet about hip-width apart, the kettlebell on the floor between them, its handle in line with your ankles.',
      'Push your hips back and bend your knees just enough to grip the handle with both hands. Shins close to vertical, back flat, chest proud, eyes a little ahead on the floor.',
      'Pull your shoulders down and back, as if bending the handle, and take a breath into your belly.',
      'Drive through your whole foot and stand up by bringing your hips forward, until you are tall with your glutes squeezed. Don\'t lean back at the top.',
      'Lower it the same way, hips first, keeping your back flat, and set it down between your feet. Touch the floor lightly each rep.',
    ] },

  // ---------- Barbells (free bar + plates) ----------
  // Weight is the TOTAL: bar + all plates. barKg = typical empty bar, used by the plate calculator.
  { src: 'Barbell_Bench_Press_-_Medium_Grip', primary: ['Chest'], secondary: ['Front Delts', 'Triceps'], pattern: 'h-push', name: 'Barbell Bench Press', group: 'Chest', equipment: 'Barbell', barKg: 20,
    aliases: ['Bench Press', 'Flat Bench', 'Olympic Bench Press', 'Bench'],
    look: 'A flat bench with a rack holding a long Olympic bar (20 kg) at the head end. You lie under the bar, unrack it, lower it to your mid-chest and press it back up. Like the Smith machine press but the bar is free, so you balance it yourself. Use a spotter or the safety arms when going heavy.' },
  { src: 'Barbell_Incline_Bench_Press_-_Medium_Grip', primary: ['Chest'], secondary: ['Front Delts', 'Triceps'], pattern: 'h-push', name: 'Barbell Incline Bench Press', group: 'Chest', equipment: 'Barbell', barKg: 20,
    aliases: ['Incline Bench Press', 'Incline Bench', 'Incline Barbell Press'],
    look: 'Same as the bench press but on a bench tilted up (~30-45°) with its own rack; you lower the bar to your upper chest.' },
  { src: 'Decline_Barbell_Bench_Press', primary: ['Chest'], secondary: ['Front Delts', 'Triceps'], pattern: 'h-push', name: 'Barbell Decline Bench Press', group: 'Chest', equipment: 'Barbell', barKg: 20,
    aliases: ['Decline Bench Press', 'Decline Bench'],
    look: 'Bench tilted head-down with your legs hooked under pads; you press the bar from your lower chest.' },
  { src: 'Close-Grip_Barbell_Bench_Press', primary: ['Triceps'], secondary: ['Chest', 'Front Delts'], pattern: 'h-push', name: 'Close-Grip Bench Press', group: 'Arms', equipment: 'Barbell', barKg: 20,
    aliases: ['Close Grip Bench', 'CGBP'],
    look: 'Bench press with your hands about shoulder-width apart (closer than normal), elbows tucked. Works the triceps more.' },
  { src: 'Barbell_Squat', edits: [['Tip: If you performed the exercise correctly, the front of the knees should make an imaginary straight line with the toes that is perpendicular to the front. If your knees are past that imaginary line (if they are past your toes) then you are placing undue stress on the knee and the exercise has been performed incorrectly.', 'Tip: Your knees can travel forward past your toes; keep them in line with your feet and your heels down.'], STANCE_NOTE], primary: ['Quadriceps'], secondary: ['Glutes', 'Adductors', 'Lower Back'], pattern: 'squat', name: 'Barbell Back Squat', group: 'Legs', equipment: 'Barbell', barKg: 20,
    aliases: ['Squat', 'Back Squat', 'Barbell Squat'],
    look: 'In a squat rack: the bar rests on your upper back. Unrack it, step back, squat down until your thighs are about parallel to the floor, then stand up. Set the safety bars just below your bottom position.' },
  { src: 'Barbell_Deadlift', primary: ['Glutes', 'Hamstrings', 'Lower Back'], secondary: ['Quadriceps', 'Traps', 'Forearms'], pattern: 'hinge', name: 'Barbell Deadlift', group: 'Back', equipment: 'Barbell', barKg: 20,
    aliases: ['Deadlift', 'Conventional Deadlift'],
    look: 'The loaded bar sits on the floor. Feet under the bar, grip just outside your legs, flat back. Stand up by pushing through your legs until you are upright, then lower it back down under control.' },
  { src: 'Romanian_Deadlift', edits: [['you may need wrist wraps to perform the exercise', 'you may want lifting straps for grip'], ['Take a deep breath at the start of the movement and keep your chest up. Hold your breath as you lower and exhale as you complete the movement.', 'Take a breath and brace your core before each rep, keep your chest up, and breathe out as you stand back up.']], primary: ['Hamstrings', 'Glutes'], secondary: ['Lower Back'], pattern: 'hinge', name: 'Barbell Romanian Deadlift', group: 'Legs', equipment: 'Barbell', barKg: 20,
    aliases: ['Romanian Deadlift', 'RDL', 'Stiff-Leg Deadlift'],
    look: 'Start standing holding the bar. Push your hips back and slide the bar down your thighs to below the knees with a flat back and soft knees, then stand back up. Works the hamstrings and glutes.' },
  { src: 'Sumo_Deadlift', primary: ['Glutes', 'Quadriceps', 'Adductors'], secondary: ['Hamstrings', 'Lower Back', 'Traps', 'Forearms'], pattern: 'hinge', name: 'Sumo Deadlift', group: 'Legs', equipment: 'Barbell', barKg: 20,
    aliases: ['Sumo Pull', 'Wide-Stance Deadlift', 'Peso muerto sumo'],
    look: 'A deadlift with a very wide stance, toes turned out and hands gripping the bar inside your knees. A shorter pull than a regular deadlift, with more work for the glutes, quads and inner thighs.',
    instructions: [
      'Stand with your feet wide, toes turned out, and the bar over the middle of your feet, touching your shins.',
      'Hinge down and grip the bar with your hands about shoulder-width apart, arms hanging straight inside your knees.',
      'Push your knees out over your toes, chest up and back flat. Take a breath and brace.',
      'Push the floor apart with your feet and stand up, keeping the bar close. Finish tall with your glutes squeezed; don\'t lean back.',
      'Lower the bar the way it came up, hips back and knees out, under control.',
    ] },
  { src: 'Barbell_Lunge', primary: ['Quadriceps', 'Glutes'], secondary: ['Adductors'], pattern: 'lunge', name: 'Barbell Lunge', group: 'Legs', equipment: 'Barbell', barKg: 20,
    aliases: ['Lunge (barbell)'],
    look: 'Bar on your upper back like a squat; step forward and lower until both knees are bent ~90°, then push back.' },
  { src: 'Barbell_Hip_Thrust', primary: ['Glutes'], secondary: ['Hamstrings'], pattern: 'hinge', name: 'Barbell Hip Thrust', group: 'Glutes', equipment: 'Barbell', barKg: 20,
    aliases: ['Hip Thrust', 'Glute Thrust'],
    look: 'Upper back against the side of a flat bench, a padded bar across your hips. Drive your hips up until your body is flat from knees to shoulders, squeeze your glutes, lower.' },
  { src: 'Barbell_Glute_Bridge', primary: ['Glutes'], secondary: ['Hamstrings'], pattern: 'hinge', name: 'Barbell Glute Bridge', group: 'Glutes', equipment: 'Barbell', barKg: 20,
    aliases: ['Glute Bridge'],
    look: 'Like the hip thrust but lying flat on the floor with the bar across your hips; lift your hips up.' },
  { src: 'Standing_Military_Press', primary: ['Front Delts'], secondary: ['Side Delts', 'Triceps'], pattern: 'v-push', name: 'Barbell Overhead Press', group: 'Shoulders', equipment: 'Barbell', barKg: 20,
    aliases: ['Overhead Press', 'OHP', 'Military Press', 'Standing Shoulder Press'],
    look: 'Standing, the bar at your upper chest/collarbones (taken from a rack). Press it straight up overhead until your arms lock, then lower it back.' },
  { src: 'Upright_Barbell_Row', edits: [['Continue to lift the bar until it nearly touches your chin.', 'Stop when your upper arms are level with your shoulders: pulling higher can irritate the shoulder joint.']], primary: ['Side Delts'], secondary: ['Traps'], name: 'Barbell Upright Row', group: 'Shoulders', equipment: 'Barbell', barKg: 20,
    aliases: ['Upright Row'],
    look: 'Standing, bar in front of your thighs with a narrow grip; pull it straight up to chest height, elbows leading.' },
  { src: 'Barbell_Shrug', edits: [['You can use wrist wraps for this exercise for a better grip.', 'Lifting straps can help your grip on heavy sets.']], name: 'Barbell Shrug', group: 'Shoulders', equipment: 'Barbell', barKg: 20,
    aliases: ['Shrug (barbell)'],
    look: 'Standing holding the bar in front of your thighs; lift your shoulders straight up to your ears and lower.' },
  { src: 'Bent_Over_Barbell_Row', primary: ['Middle Back'], secondary: ['Lats', 'Biceps', 'Rear Delts', 'Lower Back'], pattern: 'h-pull', name: 'Barbell Bent-Over Row', group: 'Back', equipment: 'Barbell', barKg: 20,
    aliases: ['Barbell Row', 'Bent Over Row', 'BB Row'],
    look: 'Bent forward at the hips (back flat, ~45°), the bar hanging at arm\'s length. Pull it up to your belly, squeezing your shoulder blades, then lower.' },
  { src: 'Barbell_Curl', name: 'Barbell Curl', group: 'Arms', equipment: 'Barbell', barKg: 20,
    aliases: ['Straight Bar Curl', 'BB Curl'],
    look: 'Standing holding a straight bar with palms facing forward, elbows at your sides; curl it up to your chest. Often done with a lighter fixed-weight bar.' },
  { src: 'EZ-Bar_Curl', name: 'EZ-Bar Curl', group: 'Arms', equipment: 'EZ bar', barKg: 10,
    aliases: ['EZ Curl', 'Curl Bar Curl'],
    look: 'Same as the barbell curl but with the short zig-zag shaped "EZ bar", which is easier on the wrists. An empty EZ bar weighs about 7-12 kg.' },
  { src: 'EZ-Bar_Skullcrusher', primary: ['Triceps'], secondary: [], name: 'EZ-Bar Skull Crusher', group: 'Arms', equipment: 'EZ bar', barKg: 10,
    aliases: ['Skull Crusher', 'Lying Triceps Extension (EZ bar)', 'French Press'],
    look: 'Lying on a flat bench holding an EZ bar above your chest. Bend only your elbows to lower it toward your forehead, then straighten your arms.' },
  { src: 'Preacher_Curl', name: 'Barbell Preacher Curl', group: 'Arms', equipment: 'EZ bar', barKg: 10,
    aliases: ['Preacher Curl', 'Scott Curl'],
    look: 'Sitting at a preacher bench (an angled arm pad), upper arms resting on the pad, curl a barbell or EZ bar up.' },

  // ---------- Bodyweight (calisthenics) ----------
  // bwFactor = share of bodyweight that counts per rep (push-up ≈ 64 %, Ebben et al. 2011). Easy, high-rep
  // moves (air squats, sit-ups) are effort-adjusted down so they don't inflate kg moved / XP.
  // Log 0 kg for plain bodyweight; add the vest/belt weight if you wear one.
  { src: 'Pullups', pattern: 'v-pull', name: 'Pull-up', group: 'Back', equipment: 'Bodyweight', bwFactor: 1,
    aliases: ['Pull-Up', 'Strict Pull-up', 'Weighted Pull-up', 'Dominadas'],
    look: 'Hang from a bar with palms facing away, hands a bit wider than shoulders. Pull until your chin is over the bar, lower all the way down. Log 0 kg for bodyweight, or the weight of a vest/belt.' },
  { src: 'Chin-Up', pattern: 'v-pull', name: 'Chin-up', group: 'Back', equipment: 'Bodyweight', bwFactor: 1,
    aliases: ['Chin-Up', 'Underhand Pull-up', 'Weighted Chin-up'],
    look: 'Same as a pull-up but palms facing you (underhand), a little easier and more biceps.' },
  { src: 'Parallel_Bar_Dip', primary: ['Triceps'], secondary: ['Chest', 'Front Delts'], pattern: 'v-push', name: 'Parallel Bar Dip', group: 'Arms', equipment: 'Bodyweight', bwFactor: 0.9,
    aliases: ['Dips', 'Bar Dip', 'Weighted Dip', 'Fondos'],
    look: 'Support yourself on two parallel bars with straight arms. Lower until your upper arms are about parallel to the floor, push back up. Log 0 kg for bodyweight.' },
  { src: 'Pushups', primary: ['Chest'], secondary: ['Front Delts', 'Triceps'], pattern: 'h-push', name: 'Push-up', group: 'Chest', equipment: 'Bodyweight', bwFactor: 0.64,
    aliases: ['Push-Up', 'Press-up', 'Flexiones', 'Lagartijas'],
    look: 'Hands just wider than shoulders, body in a straight line from head to heels. Lower your chest to a fist above the floor, push back up.' },
  // The usual ways to build up to a full push-up. Loads from Ebben et al. 2011: knees ≈ 49%, hands on a
  // bench-height box ≈ 45% (41% at 61 cm, 55% at 30 cm).
  { src: 'Incline_Push-Up', primary: ['Chest'], secondary: ['Front Delts', 'Triceps'], pattern: 'h-push', name: 'Incline Push-up', group: 'Chest', equipment: 'Bodyweight', bwFactor: 0.45,
    aliases: ['Bench Push-up', 'Hands-Elevated Push-up', 'Flexiones inclinadas', 'Flexiones en banco'],
    look: 'A push-up with your hands on a bench or box, so you lift less of your weight. The higher the hands, the easier. A good way to build up to full push-ups.' },
  { src: null, id: 'Knee_Push-Up', photos: 2, primary: ['Chest'], secondary: ['Front Delts', 'Triceps'], pattern: 'h-push', name: 'Knee Push-up', group: 'Chest', equipment: 'Bodyweight', bwFactor: 0.49,
    aliases: ['Kneeling Push-up', 'Modified Push-up', 'Flexiones de rodillas', 'Flexiones apoyando rodillas'],
    look: 'A push-up from your knees instead of your toes, body straight from knees to head. You lift about half your weight, against about two-thirds in a full push-up.',
    instructions: [
      'Kneel on a mat and put your hands on the floor a little wider than your shoulders.',
      'Walk your hands forward until your body is straight from your knees to your head. Cross your ankles if it helps.',
      'Brace your abs and lower your chest to about a fist above the floor, elbows about 45° from your body.',
      'Push back up to straight arms without letting your hips sag or pike. When 15 come easily, try incline or full push-ups.',
    ] },
  { src: 'Inverted_Row', primary: ['Middle Back'], secondary: ['Lats', 'Biceps', 'Rear Delts'], pattern: 'h-pull', name: 'Inverted Row', group: 'Back', equipment: 'Bodyweight', bwFactor: 0.6,
    aliases: ['Australian Pull-up', 'Body Row', 'Smith Machine Row (bodyweight)'],
    look: 'Lie under a bar set at hip height (a Smith machine or squat rack works), heels on the floor, body straight. Pull your chest to the bar. A great step toward your first pull-up.' },
  { src: 'Bodyweight_Squat', primary: ['Quadriceps'], secondary: ['Glutes'], pattern: 'squat', name: 'Air Squat', group: 'Legs', equipment: 'Bodyweight', bwFactor: 0.35,
    aliases: ['Bodyweight Squat', 'Sentadilla'],
    look: 'Feet shoulder-width, arms forward. Sit back and down until your thighs are at least parallel, stand up tall.' },
  { src: 'Sit-Up', pattern: 'core', name: 'Sit-up', group: 'Core', equipment: 'Bodyweight', bwFactor: 0.25,
    aliases: ['Sit-Up', 'Abdominales'],
    look: 'Lying on your back, knees bent, feet anchored. Curl all the way up to sitting, lower with control.' },
  { src: 'Hanging_Leg_Raise', pattern: 'core', name: 'Hanging Leg Raise', group: 'Core', equipment: 'Bodyweight', bwFactor: 0.35,
    aliases: ['Leg Raise', 'Hanging Knee Raise'],
    look: 'Hang from a pull-up bar (or use the elbow pads of a captain\'s chair). Raise your legs to hip height or higher without swinging. Start with bent knees if needed.' },
  { src: 'Ab_Roller', primary: ['Abdominals'], secondary: ['Lats'], pattern: 'core', name: 'Ab Wheel Rollout', group: 'Core', equipment: 'Bodyweight', bwFactor: 0.4,
    aliases: ['Ab Wheel', 'Rollout'],
    look: 'Kneeling with an ab wheel under your shoulders. Roll forward as far as you can keep your back flat, then pull back with your abs.' },

  // ---------- Hero benchmarks (special logging) ----------
  { id: 'Hero_Ladder', src: 'Pullups', name: 'Hero Ladder (Tom Holland)', group: 'Core', equipment: 'Benchmark', benchmark: 'ladder',
    aliases: ['Spider-Man Ladder', 'Holland Ladder', '1500 Rep Ladder', 'Monday Ladder'],
    look: 'Tom Holland\'s reported Monday workout with trainer Duffy Gaver: a ladder of pull-ups, dips, push-ups, sit-ups and squats in a 1-2-3-4-5 ratio. Round 1 = 1/2/3/4/5 reps, climb to round 10 (10/20/30/40/50), then back down to 1. That\'s 19 rungs and 1,500 reps. Log the rungs you finished and the minutes it took.',
    instructions: [
      'Each rung n: n pull-ups, 2n dips, 3n push-ups, 4n sit-ups, 5n squats.',
      'Climb rungs 1 → 10, then come back down 9 → 1 (19 rungs total, 1,500 reps).',
      'Scale it: use the assisted pull-up/dip machine, knee push-ups, or stop at the rung you can reach. Log how many rungs you completed.',
      'In Bro, log ONE set: "Rungs" = rungs completed (max 19), "Minutes" = how long it took.',
    ] },
  { id: 'Hero_Cindy', primary: ['Chest'], secondary: ['Front Delts', 'Triceps'], src: 'Pushups', name: 'Cindy (20-min AMRAP)', group: 'Core', equipment: 'Benchmark', benchmark: 'cindy', bwFactor: 16.65, vestMult: 30, // per round: 5×1.0 + 10×0.64 + 15×0.35
    aliases: ['Cindy', 'CrossFit Cindy', 'AMRAP Benchmark'],
    look: 'A classic CrossFit benchmark often used in superhero-style programs: as many rounds as possible in 20 minutes of 5 pull-ups, 10 push-ups and 15 air squats. ~10 rounds = solid start, 15+ = fit, 20+ = advanced.',
    instructions: [
      'Set a 20-minute timer.',
      'Each round: 5 pull-ups, 10 push-ups, 15 air squats. Repeat as many times as you can.',
      'Scale pull-ups with the assisted machine or inverted rows if needed (note it).',
      'In Bro, log ONE set: "Rounds" = full rounds completed, "Vest kg" = weighted vest (0 if none).',
    ] },

  // ---------- Core ----------
  { src: 'Ab_Crunch_Machine', pattern: 'core', name: 'Ab Crunch Machine', group: 'Core', equipment: 'Machine',
    aliases: ['Crunch Machine', 'Seated Ab Crunch', 'Abdominal Machine'],
    look: 'Seated with handles or pads by your chest/shoulders and your feet hooked. You curl your torso forward and down.' },
  { src: 'Cable_Crunch', pattern: 'core', name: 'Kneeling Cable Crunch', group: 'Core', equipment: 'Cable',
    aliases: ['Rope Crunch', 'Cable Crunch'],
    look: 'Kneeling in front of a high pulley, holding a rope beside your head, you crunch down toward the floor.' },
  { src: 'Pallof_Press', primary: ['Abdominals'], secondary: [], pattern: 'core', name: 'Pallof Press', group: 'Core', equipment: 'Cable',
    aliases: ['Anti-Rotation Press'],
    look: 'Standing sideways to a cable at chest height, you press the handle straight out in front of you and resist being twisted.' },
  { src: 'Standing_Cable_Wood_Chop', primary: ['Abdominals'], secondary: [], pattern: 'core', name: 'Cable Woodchopper', group: 'Core', equipment: 'Cable',
    aliases: ['Wood Chop', 'Cable Chop'],
    look: 'Standing sideways to a high pulley, you pull the handle diagonally across your body down to the opposite hip, like chopping wood.' },

  // ---------- Core (bodyweight abs) ----------
  // hold = timed hold: the "reps" column is seconds. Volume counts 1 rep per 3 s, at bwFactor × bodyweight.
  { src: 'Plank', pattern: 'core', name: 'Plank', group: 'Core', equipment: 'Bodyweight', bwFactor: 0.5, hold: true,
    aliases: ['Front Plank', 'Forearm Plank', 'Plancha'],
    look: 'Face down on a mat, resting on your forearms (elbows under your shoulders) and toes. Your body makes one straight line from head to heels. Log the seconds you hold; add a plate on your back in the + kg column if you use one.',
    instructions: [
      'Kneel on a mat and put your forearms down, elbows right under your shoulders.',
      'Step your feet back so you are on your toes, body straight from head to heels.',
      "Squeeze your glutes and brace your abs like someone is about to poke your belly. Don't let your hips sag or pike up.",
      'Breathe and hold. Stop when your form breaks, not when you feel like quitting.',
      'In Bro, log each hold in seconds. Too easy at 60 s? Hold longer, or have someone put a plate on your upper back and log its kg.',
    ] },
  { src: 'Side_Bridge', primary: ['Abdominals'], secondary: ['Abductors'], pattern: 'core', name: 'Side Plank', group: 'Core', equipment: 'Bodyweight', bwFactor: 0.35, hold: true,
    aliases: ['Side Bridge', 'Plancha lateral'],
    look: 'Lying on your side, propped up on one forearm with your feet stacked, hips lifted so your body is a straight line. Works the obliques (the sides of your waist). Log the seconds per side.',
    instructions: [
      'Lie on your side with your elbow right under your shoulder and your legs straight, feet stacked.',
      'Lift your hips off the floor until your body is straight from head to feet.',
      'Hold without letting your hips drop. Keep your head in line with your spine.',
      'Switch sides and hold the same time. In Bro, log one set per side (or the time of one side), in seconds.',
      'Too hard? Bend your knees and rest on them instead of your feet.',
    ] },
  // Also timed, but the load is what you carry: the weight column is per hand and volume counts both.
  { src: 'Farmers_Walk', primary: ['Forearms'], secondary: ['Traps', 'Abdominals'], pattern: 'carry', name: "Farmer's Walk", group: 'Core', equipment: 'Dumbbell', loadFactor: 2, hold: true,
    aliases: ["Farmer's Carry", 'Farmers Walk', 'Farmer Carry', 'Loaded Carry', 'Caminata del granjero', 'Paseo del granjero'],
    look: 'You pick up a heavy dumbbell in each hand (or farmer handles, if your gym has them) and simply walk, tall and steady, with your arms hanging at your sides. It works your grip, traps and core. Log the weight of ONE dumbbell and the seconds you walked.',
    instructions: [
      'Stand between two heavy dumbbells. Bend your knees, keep your back straight and grip the handles hard.',
      'Stand up by driving through your heels, with your chest up and shoulders back.',
      "Walk with short, quick steps. Keep your core tight and don't let the weights swing or pull you sideways. Breathe normally.",
      'Stop before your grip gives out, then set the weights down the way you picked them up: knees bent, back straight.',
      'In Bro, log the weight of one dumbbell and how many seconds you walked. To progress, walk longer or go heavier.',
    ] },
  // Not in the dataset, so these two are written here in full: Front Carry with drawings, Goblet Carry with a
  // photo. The load is in front of you, like carrying a person, which a farmer's walk doesn't train.
  { src: null, id: 'Front_Carry', photos: 2, primary: ['Abdominals', 'Middle Back'], secondary: ['Biceps', 'Front Delts', 'Traps'], pattern: 'carry', name: 'Front Carry', group: 'Core', equipment: 'Free weight', hold: true,
    aliases: ['Bear Hug Carry', 'Sandbag Carry', 'Front Rack Carry', 'Zercher Carry', 'Plate Hug Carry', 'Caminata con peso al frente', 'Caminata abrazando la bolsa'],
    look: 'You hold one heavy load in front of your chest, hugged in both arms, and walk tall: a sandbag in a bear hug, a weight plate hugged against you, or two kettlebells resting on your forearms. It trains your upper back, arms and core to hold a load in front, the way you would carry a person. Log the total weight and the seconds you walked. With one dumbbell at your chest, log a Goblet Carry instead.',
    instructions: [
      'Pick the load up the safe way: feet close to it, knees bent, back flat, then stand up with it hugged against your chest.',
      'Keep it high and close, with your elbows tucked. A sandbag or a bag in a bear hug is closest to carrying a person.',
      "Stand tall without leaning back, brace your abs, and walk with short, steady steps. Breathe behind the brace; don't hold your breath for the whole walk.",
      'Stop while your posture is still good, and set it down the way you picked it up: knees bent, back flat.',
      'In Bro, log the total weight you carried and how many seconds you walked. To progress, walk longer, then go heavier.',
    ] },
  // One dumbbell, so no loadFactor: log the dumbbell itself. Its photo was added by hand.
  { src: null, id: 'Goblet_Carry', photos: 1, primary: ['Abdominals'], secondary: ['Middle Back', 'Front Delts', 'Biceps'], pattern: 'carry', name: 'Goblet Carry', group: 'Core', equipment: 'Dumbbell', hold: true,
    aliases: ['Goblet Walk', 'Dumbbell Goblet Carry', 'Kettlebell Goblet Carry', 'Caminata con mancuerna al pecho', 'Caminata goblet', 'Paseo goblet'],
    look: 'You walk tall holding one dumbbell upright against your chest, hands cupped under the top end: the same hold as a goblet squat (or a kettlebell by its horns). It trains your core and upper back to stay upright with a load in front of you. Log the weight of the one dumbbell and the seconds you walked.',
    instructions: [
      'Pick the dumbbell up from the floor with your knees bent and back flat, or take it from the rack, and stand it upright against your chest.',
      'Cup both hands under the top end, elbows pointing down and close to your body. Keep the dumbbell touching your chest the whole walk.',
      "Stand tall without leaning back, ribs down and abs braced, and walk with short, steady steps. Breathe behind the brace; don't hold your breath for the whole walk.",
      'Stop while your posture is still good, then set the dumbbell down with your knees bent and back flat.',
      'In Bro, log the weight of the dumbbell and how many seconds you walked. To progress, walk longer, then pick the next dumbbell.',
    ] },
  // Not in the dataset either, so written here with drawings. Timed like the carries, but a core exercise rather
  // than a carry: you march in place, so there's no walk and little grip work. The standing hip keeps you level.
  { src: null, id: 'Kettlebell_March', photos: 2, primary: ['Abdominals'], secondary: ['Abductors'], pattern: 'core', name: 'Kettlebell March', group: 'Core', equipment: 'Kettlebell', hold: true,
    aliases: ['KB March', 'Goblet March', 'Kettlebell Marching', 'Loaded March', 'Suitcase March', 'Marching in Place', 'Marcha con kettlebell', 'Marcha con pesa rusa', 'Marcha en el lugar'],
    look: 'You stand tall holding one kettlebell at your chest by its horns and march in place, slowly lifting one knee to hip height, then the other. It trains your core to keep you upright and level every time you stand on one leg. Log the kettlebell and the seconds you marched.',
    instructions: [
      'Hold one kettlebell upright against your chest by its horns (the two sides of the handle), elbows pointing down and close to your body. Stand tall with your feet under your hips.',
      "Brace your abs, ribs down, and slowly lift one knee until your thigh is level with your hip. Keep your hips level and your chest tall: don't lean back or to the side.",
      'Set the foot down softly and lift the other knee. Keep a slow, steady rhythm, and breathe behind the brace rather than holding your breath.',
      'Stop while your posture is still good. If your balance wobbles, march next to a wall or a rack you can touch.',
      "For a harder version, hold the kettlebell in one hand at your side (a suitcase march) and don't let it pull you sideways. Switch hands for the next set.",
      'In Bro, log the weight of the kettlebell and how many seconds you marched. To progress, march longer, then pick a heavier kettlebell.',
    ] },
  { src: 'Crunches', pattern: 'core', name: 'Crunch', group: 'Core', equipment: 'Bodyweight', bwFactor: 0.2,
    aliases: ['Crunches', 'Abdominal Crunch', 'Floor Crunch'],
    look: 'Lying on your back, knees bent and feet flat. You curl just your head and shoulders up off the floor toward your knees, then lower. Smaller than a sit-up: your lower back stays down.' },
  { src: 'Reverse_Crunch', pattern: 'core', name: 'Reverse Crunch', group: 'Core', equipment: 'Bodyweight', bwFactor: 0.25,
    aliases: ['Reverse Crunches'],
    look: 'Lying on your back, arms on the floor, knees bent up over your hips. You curl your hips off the floor, bringing your knees toward your chest, then lower slowly. Great for the lower abs.' },
  { src: 'Air_Bike', pattern: 'core', name: 'Bicycle Crunch', group: 'Core', equipment: 'Bodyweight', bwFactor: 0.2,
    aliases: ['Bicycle', 'Air Bike', 'Bicicleta'],
    look: 'Lying on your back, hands by your head, legs up. You pedal your legs while twisting to bring each elbow toward the opposite knee. Count every touch (left + right = 2 reps).' },
  { src: 'Russian_Twist', primary: ['Abdominals'], secondary: [], pattern: 'core', name: 'Russian Twist', group: 'Core', equipment: 'Bodyweight', bwFactor: 0.15,
    aliases: ['Seated Twist', 'Plate Twist'],
    look: 'Sitting with knees bent, leaning back so your body makes a V, feet on the floor or lifted. You rotate your hands (often holding a plate or dumbbell) from one hip to the other. Log the weight you hold in + kg; count every side.' },
  { src: 'Dead_Bug', pattern: 'core', name: 'Dead Bug', group: 'Core', equipment: 'Bodyweight', bwFactor: 0.15,
    aliases: ['Deadbug'],
    look: 'Lying on your back, arms pointing at the ceiling and knees bent up at 90°, like a bug on its back. You slowly lower one arm and the opposite leg toward the floor while keeping your lower back pressed down, then switch.' },
  { src: 'Flat_Bench_Lying_Leg_Raise', pattern: 'core', name: 'Lying Leg Raise', group: 'Core', equipment: 'Bodyweight', bwFactor: 0.25,
    aliases: ['Leg Raise (lying)', 'Bench Leg Raise', 'Elevaciones de piernas'],
    look: 'Lying flat on a bench (or the floor), holding the bench behind your head. You raise your straight legs up to vertical, then lower them slowly without touching down.' },
  { src: 'Knee_Hip_Raise_On_Parallel_Bars', pattern: 'core', name: "Captain's Chair Knee Raise", group: 'Core', equipment: 'Bodyweight', bwFactor: 0.3,
    aliases: ["Captain's Chair", 'Vertical Knee Raise', 'Roman Chair Leg Raise', 'Knee Raise Station'],
    look: 'A tall station with a back pad and two padded armrests with handles (often part of the dip / pull-up tower). Your forearms rest on the pads, legs hanging, and you lift your knees up toward your chest.' },
  { src: 'Decline_Crunch', pattern: 'core', name: 'Decline Bench Crunch', group: 'Core', equipment: 'Bench', bwFactor: 0.3,
    aliases: ['Decline Sit-up Bench', 'Decline Crunch', 'Ab Bench'],
    look: 'An angled bench with rollers at the high end to hook your feet under, so your head is lower than your hips. You lie back and crunch up. Harder than a floor crunch; steeper = harder.' },
  { src: 'Dumbbell_Side_Bend', pattern: 'core', name: 'Dumbbell Side Bend', group: 'Core', equipment: 'Dumbbell',
    aliases: ['Side Bend', 'Oblique Side Bend'],
    look: 'Standing tall with one dumbbell hanging in one hand. You bend sideways toward the dumbbell, then use the opposite side of your waist to stand back up. Do both sides; log the weight of the one dumbbell.' },
];

const datasetPath = process.argv[2];
if (!datasetPath) { console.error('Usage: node scripts/import-exercises.mjs <exercises.json> [--no-images]'); process.exit(1); }
const noImages = process.argv.includes('--no-images');
const dataset = JSON.parse(await fs.readFile(datasetPath, 'utf8'));
const byId = new Map(dataset.map((e) => [e.id, e]));

const cap = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());
// Applies [find, replace] fixes to an exercise's instructions. A fix that matches nothing fails the import.
function edited(steps, edits, id) {
  let out = steps;
  for (const [find, to] of edits) {
    const hits = (t) => (typeof find === 'string' ? t.includes(find) : find.test(t));
    if (!out.some(hits)) throw new Error(`${id}: edit matches nothing: ${find}`);
    out = out.map((t) => (hits(t) ? t.replace(find, to) : t));
  }
  return out.map((t) => t.replace(/\s{2,}/g, ' ').trim()).filter(Boolean);
}
const out = [];
for (const c of CURATED) {
  // `src: null` is an exercise written here in full, with its own id, muscles and instructions, and no dataset photos.
  const src = c.src === null ? { images: [], primaryMuscles: [], secondaryMuscles: [], instructions: [] } : byId.get(c.src);
  if (!src) throw new Error(`Missing dataset id ${c.src}`);
  if (c.src === null && !(c.id && c.primary && c.secondary && c.instructions)) throw new Error(`${c.name}: an exercise without src needs id, primary, secondary and instructions`);
  const id = c.id ?? c.src;
  const images = [];
  // A hand-written exercise can have pictures of its own: `photos: n` expects public/ex/<id>/0 … n-1, each a .jpg
  // photo or a .svg drawing from scripts/make-drawings.mjs.
  for (let i = 0; i < (c.photos ?? 0); i++) {
    const found = [];
    for (const ext of ['jpg', 'svg']) {
      try { await fs.access(path.join(ROOT, 'public', `ex/${id}/${i}.${ext}`)); found.push(`ex/${id}/${i}.${ext}`); } catch { /* not this one */ }
    }
    if (found.length !== 1) throw new Error(`${id}: picture ${i} ${found.length ? 'is there as both .jpg and .svg' : 'is missing'}`);
    images.push(found[0]);
  }
  for (let i = 0; i < src.images.length && i < 2; i++) {
    const rel = `ex/${id}/${i}.jpg`;
    images.push(rel);
    if (noImages) continue;
    const dest = path.join(ROOT, 'public', rel);
    try { await fs.access(dest); continue; } catch { /* download */ }
    const res = await fetch(IMG_BASE + src.images[i]);
    if (!res.ok) throw new Error(`Image ${src.images[i]}: HTTP ${res.status}`);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, Buffer.from(await res.arrayBuffer()));
  }
  out.push({
    id,
    name: c.name,
    aliases: c.aliases ?? [],
    group: c.group,
    equipment: c.equipment,
    primaryMuscles: c.primary ?? src.primaryMuscles.map(cap),
    secondaryMuscles: c.secondary ?? src.secondaryMuscles.map(cap),
    look: c.look,
    instructions: edited(c.instructions ?? src.instructions, c.edits ?? [], id),
    images,
    ...(c.assisted ? { assisted: true } : {}),
    ...(c.bwFactor ? { bwFactor: c.bwFactor } : {}),
    ...(c.loadFactor ? { loadFactor: c.loadFactor } : {}),
    ...(c.oneDumbbell ? { oneDumbbell: true } : {}),
    ...(c.barKg ? { barKg: c.barKg } : {}),
    ...(c.benchmark ? { benchmark: c.benchmark } : {}),
    ...(c.vestMult ? { vestMult: c.vestMult } : {}),
    ...(c.hold ? { hold: true } : {}),
    ...(c.pattern ? { pattern: c.pattern } : {}),
  });
}
await fs.writeFile(path.join(ROOT, 'src/data/exercises.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`Wrote ${out.length} exercises`);
