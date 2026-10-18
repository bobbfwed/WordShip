# Progression and pacing analysis

Regenerate with `node scripts/analyze-progression.mjs`. The report uses runtime progression, catalog, combat-difficulty and combat-duration APIs plus `default-config.json`; it needs no network or local Vite config.

## Adventure Star pacing

Each player-completed learning question awards one Star, including assisted or modeled completion; elapsed time and combat award none. The table shows each ordinal’s cumulative threshold and the gap from the previous reward. The 2/4/6 questions-per-minute columns are hypothetical total effective-time scenarios, including prompt, response, saving and mandatory combat. They assume that rate can be sustained; the combat ceiling below makes clear where it cannot be. These estimates are conditional, not predictions of learner speed.

| Ordinal | Reward | Cumulative Stars | Gap | Min at 2/min | Min at 4/min | Min at 6/min |
|---:|---|---:|---:|---:|---:|---:|
| 1 | Twin Needles | 0 → 5 | 5 | 2.5 | 1.25 | 0.83 |
| 2 | Ice Ring | 5 → 15 | 10 | 5 | 2.5 | 1.67 |
| 3 | Triple Spear | 15 → 25 | 10 | 5 | 2.5 | 1.67 |
| 4 | Shock Ring | 25 → 40 | 15 | 7.5 | 3.75 | 2.5 |
| 5 | Quad Rail | 40 → 60 | 20 | 10 | 5 | 3.33 |
| 6 | Magma Station | 60 → 80 | 20 | 10 | 5 | 3.33 |
| 7 | Fivefold Fan | 80 → 110 | 30 | 15 | 7.5 | 5 |
| 8 | Stream Laser | 110 → 140 | 30 | 15 | 7.5 | 5 |
| 9 | Frost Time | 140 → 170 | 30 | 15 | 7.5 | 5 |
| 10 | Nebula Garden | 170 → 200 | 30 | 15 | 7.5 | 5 |
| 11 | Hookcaster | 200 → 230 | 30 | 15 | 7.5 | 5 |
| 12 | Neon Megacity | 230 → 260 | 30 | 15 | 7.5 | 5 |
| 13 | Boomerang Discs | 260 → 290 | 30 | 15 | 7.5 | 5 |
| 14 | Chain Thunder | 290 → 321 | 31 | 15.5 | 7.75 | 5.17 |
| 15 | Zigzag Volt | 321 → 352 | 31 | 15.5 | 7.75 | 5.17 |
| 16 | Derelict Fleet | 352 → 383 | 31 | 15.5 | 7.75 | 5.17 |
| 17 | Prism Lance | 383 → 414 | 31 | 15.5 | 7.75 | 5.17 |
| 18 | Meteor Mortar | 414 → 445 | 31 | 15.5 | 7.75 | 5.17 |
| 19 | Comet Rain | 445 → 476 | 31 | 15.5 | 7.75 | 5.17 |
| 20 | Asteroid Quarry | 476 → 508 | 32 | 16 | 8 | 5.33 |
| 21 | Helix Coils | 508 → 540 | 32 | 16 | 8 | 5.33 |
| 22 | Coral Moon | 540 → 572 | 32 | 16 | 8 | 5.33 |
| 23 | Sidewinder | 572 → 604 | 32 | 16 | 8 | 5.33 |
| 24 | Gravity Well | 604 → 636 | 32 | 16 | 8 | 5.33 |
| 25 | Crossfire | 636 → 668 | 32 | 16 | 8 | 5.33 |
| 26 | Prism Rift | 668 → 701 | 33 | 16.5 | 8.25 | 5.5 |
| 27 | Seeker Drones | 701 → 734 | 33 | 16.5 | 8.25 | 5.5 |
| 28 | Orbit Blades | 734 → 767 | 33 | 16.5 | 8.25 | 5.5 |
| 29 | Prism Blossom | 767 → 800 | 33 | 16.5 | 8.25 | 5.5 |
| 30 | Thunder Belt | 800 → 833 | 33 | 16.5 | 8.25 | 5.5 |
| 31 | Ricochet Pins | 833 → 866 | 33 | 16.5 | 8.25 | 5.5 |
| 32 | Frost Lattice | 866 → 900 | 34 | 17 | 8.5 | 5.67 |
| 33 | Clockwork Orbit | 900 → 934 | 34 | 17 | 8.5 | 5.67 |
| 34 | Twin Guardian | 934 → 968 | 34 | 17 | 8.5 | 5.67 |
| 35 | Chain Spark | 968 → 1002 | 34 | 17 | 8.5 | 5.67 |
| 36 | Event Horizon | 1002 → 1036 | 34 | 17 | 8.5 | 5.67 |
| 37 | Firefly Swarm | 1036 → 1070 | 34 | 17 | 8.5 | 5.67 |
| 38 | Solar Wall | 1070 → 1105 | 35 | 17.5 | 8.75 | 5.83 |
| 39 | Burst Cannon | 1105 → 1140 | 35 | 17.5 | 8.75 | 5.83 |
| 40 | Rainbow Reactor | 1140 → 1175 | 35 | 17.5 | 8.75 | 5.83 |
| 41 | Saw Discs | 1175 → 1210 | 35 | 17.5 | 8.75 | 5.83 |
| 42 | Wave Repeater | 1210 → 1245 | 35 | 17.5 | 8.75 | 5.83 |
| 43 | Solar Crown | 1245 → 1280 | 35 | 17.5 | 8.75 | 5.83 |
| 44 | Chrono Echo | 1280 → 1316 | 36 | 18 | 9 | 6 |
| 45 | Comet Lance | 1316 → 1352 | 36 | 18 | 9 | 6 |

The 45th reward is reached at 1352 Stars. The first seven cumulative thresholds are 5, 15, 25, 40, 60, 80, 110 and remain fixed. Later gameplay gaps use base 30, increasing by 1 every 6 ordinals. Those values can be tuned after measurement; no change is proposed here.

## Combat limits on question throughput

The post-answer burst is already part of every completed question’s normal play cycle. These ceilings assume the player lets each burst finish; landing early can cut a burst short. The combat-only ceiling below assumes zero time for hearing/reading the prompt, answering, saving, feedback, transitions or other pauses, so a real sustained rate through full cycles must be lower. Durations come from `combatBurstDuration(completedMissions)`; spelling adds the runtime-configured transition bonus.

| Completed-mission tier | Ordinary combat seconds | Ordinary combat-only ceiling (q/min) | Spelling combat seconds | Spelling combat-only ceiling (q/min) |
|---:|---:|---:|---:|---:|
| 1 | 4 | 15 | 6 | 10 |
| 2 | 5 | 12 | 7 | 8.57 |
| 3 | 6 | 10 | 8 | 7.5 |
| 4 | 7 | 8.57 | 9 | 6.67 |
| 5 | 8 | 7.5 | 10 | 6 |
| 6 | 9 | 6.67 | 11 | 5.45 |

At the latest tier, the combat-only ceilings are 6.67 ordinary and 5.45 spelling questions/minute. Therefore 6/min is impossible for late-tier spelling: it allocates 10 seconds per question, while combat alone takes 11 seconds. At tier 5, spelling combat alone uses all 10 seconds, leaving no time for the prompt or response. Even 4/min leaves only 4 seconds per latest-tier spelling question for all other work; 2/min leaves 19 seconds. At earlier tiers, 6/min also leaves little non-combat time after the required burst. The scenarios do not establish that these budgets suffice.

| Hypothetical total rate (q/min) | Total time/question | Other time after latest ordinary combat | Other time after latest spelling combat | Feasibility note |
|---:|---:|---:|---:|---|
| 2 | 30 | 21 | 19 | Below the combat-only ceiling |
| 4 | 15 | 6 | 4 | Below the combat-only ceiling |
| 6 | 10 | 1 | -1 | Impossible for late spelling |

## What the 3–4 minute target implies

For later gameplay gaps of 30–36 Stars, hitting a 3–4 minute interval requires the following successful-question rates. The second table shows the mandatory combat floor at each tier, before any learning prompt or answer time.

| Star gap | Rate for 4 min | Rate for 3 min |
|---:|---:|---:|
| 30 | 7.5 | 10 |
| 36 | 9 | 12 |

| Completed-mission tier | Combat minutes for 30 Stars, ordinary | Combat minutes for 36 Stars, ordinary | Combat minutes for 30 Stars, spelling | Combat minutes for 36 Stars, spelling |
|---:|---:|---:|---:|---:|
| 1 | 2 | 2.4 | 3 | 3.6 |
| 2 | 2.5 | 3 | 3.5 | 4.2 |
| 3 | 3 | 3.6 | 4 | 4.8 |
| 4 | 3.5 | 4.2 | 4.5 | 5.4 |
| 5 | 4 | 4.8 | 5 | 6 |
| 6 | 4.5 | 5.4 | 5.5 | 6.6 |

At tier 6, 30 Stars in three minutes (10 questions/minute) is impossible for ordinary play (9 seconds combat-only) and spelling (11 seconds). A four-minute 30-Star interval requires 7.5 questions/minute, above both tier-6 combat ceilings. For a 36-Star gap, even 4 minutes requires 9 questions/minute, which tier-6 combat makes impossible for both subjects. Thus 3–4 minutes cannot hold for every gap, subject mix and mission tier under the fixed combat rule. Measure which early ordinals and typical subject mixes can approach it before tuning later gaps.

## Salvage cosmetics

Salvage awards one point per destroyed alien during the optional untimed run. The final column is the kill rate needed to earn that ordinal’s gap in 3–4 minutes. It is arithmetic only: actual rates depend on aim, target movement, missed shots and the weapon’s combat difficulty.

| Ordinal | Reward | Cumulative Salvage | Gap | Required kills/min for 3–4 min |
|---:|---|---:|---:|---:|
| 1 | Firecracker | 0 → 4 | 4 | 1–1.33 |
| 2 | Ice Spray | 4 → 6 | 2 | 0.5–0.67 |
| 3 | Swept Delta | 6 → 8 | 2 | 0.5–0.67 |
| 4 | Twin Canopy | 8 → 12 | 4 | 1–1.33 |
| 5 | Dart | 12 → 15 | 3 | 0.75–1 |
| 6 | Twin Jet | 15 → 24 | 9 | 2.25–3 |
| 7 | Mint Ranger | 24 → 30 | 6 | 1.5–2 |
| 8 | Plasma Ribbon | 30 → 38 | 8 | 2–2.67 |
| 9 | Forked Tips | 38 → 46 | 8 | 2–2.67 |
| 10 | Comet | 46 → 54 | 8 | 2–2.67 |
| 11 | Royal Violet | 54 → 63 | 9 | 2.25–3 |
| 12 | Twin Comets | 63 → 72 | 9 | 2.25–3 |
| 13 | Batwing | 72 → 81 | 9 | 2.25–3 |
| 14 | Diamond | 81 → 91 | 10 | 2.5–3.33 |
| 15 | Bulwark | 91 → 101 | 10 | 2.5–3.33 |
| 16 | Tri-Jet | 101 → 111 | 10 | 2.5–3.33 |
| 17 | Solar Gold | 111 → 122 | 11 | 2.75–3.67 |
| 18 | Mint Bubbles | 122 → 133 | 11 | 2.75–3.67 |
| 19 | Saber | 133 → 144 | 11 | 2.75–3.67 |
| 20 | Stingray | 144 → 156 | 12 | 3–4 |
| 21 | Bubblegum | 156 → 168 | 12 | 3–4 |
| 22 | Neon Sparks | 168 → 180 | 12 | 3–4 |
| 23 | Butterfly | 180 → 193 | 13 | 3.25–4.33 |
| 24 | Hex Dome | 193 → 206 | 13 | 3.25–4.33 |
| 25 | Arrowhead | 206 → 219 | 13 | 3.25–4.33 |
| 26 | Wide Jet | 219 → 233 | 14 | 3.5–4.67 |
| 27 | Ocean Depth | 233 → 247 | 14 | 3.5–4.67 |
| 28 | Violet Smoke | 247 → 261 | 14 | 3.5–4.67 |
| 29 | Box Frame | 261 → 276 | 15 | 3.75–5 |
| 30 | Cicada | 276 → 291 | 15 | 3.75–5 |
| 31 | Lizard Lime | 291 → 306 | 15 | 3.75–5 |
| 32 | Rainbow Dash | 306 → 322 | 16 | 4–5.33 |
| 33 | Crescent | 322 → 338 | 16 | 4–5.33 |
| 34 | Visor | 338 → 354 | 16 | 4–5.33 |
| 35 | Hammerhead | 354 → 371 | 17 | 4.25–5.67 |
| 36 | Side Turbines | 371 → 388 | 17 | 4.25–5.67 |
| 37 | Cobalt Knight | 388 → 405 | 17 | 4.25–5.67 |
| 38 | Ember Cinders | 405 → 423 | 18 | 4.5–6 |
| 39 | Lightning | 423 → 441 | 18 | 4.5–6 |
| 40 | Falcon | 441 → 459 | 18 | 4.5–6 |
| 41 | Copper Bolt | 459 → 478 | 19 | 4.75–6.33 |
| 42 | Pixel Hearts | 478 → 497 | 19 | 4.75–6.33 |
| 43 | Twin Blades | 497 → 516 | 19 | 4.75–6.33 |
| 44 | Bubble Pair | 516 → 536 | 20 | 5–6.67 |
| 45 | Scorpion | 536 → 556 | 20 | 5–6.67 |
| 46 | Ring Drive | 556 → 576 | 20 | 5–6.67 |
| 47 | Ruby Guard | 576 → 597 | 21 | 5.25–7 |
| 48 | Prism Shards | 597 → 618 | 21 | 5.25–7 |
| 49 | Glider | 618 → 639 | 21 | 5.25–7 |
| 50 | Saucer | 639 → 661 | 22 | 5.5–7.33 |
| 51 | Ghost Pearl | 661 → 683 | 22 | 5.5–7.33 |
| 52 | Lightning Tail | 683 → 705 | 22 | 5.5–7.33 |
| 53 | Sawtooth | 705 → 728 | 23 | 5.75–7.67 |
| 54 | Star Window | 728 → 751 | 23 | 5.75–7.67 |
| 55 | Atlas | 751 → 774 | 23 | 5.75–7.67 |
| 56 | Square Drive | 774 → 798 | 24 | 6–8 |
| 57 | Toxic Pop | 798 → 822 | 24 | 6–8 |
| 58 | Ghost Doubles | 822 → 846 | 24 | 6–8 |
| 59 | Petal | 846 → 871 | 25 | 6.25–8.33 |
| 60 | Mantis | 871 → 896 | 25 | 6.25–8.33 |
| 61 | Sunset Sorbet | 896 → 921 | 25 | 6.25–8.33 |
| 62 | Cosmic Feathers | 921 → 947 | 26 | 6.5–8.67 |
| 63 | Mantis Arms | 947 → 973 | 26 | 6.5–8.67 |
| 64 | Crystal Core | 973 → 999 | 26 | 6.5–8.67 |
| 65 | Blade | 999 → 1026 | 27 | 6.75–9 |
| 66 | Canted Jets | 1026 → 1053 | 27 | 6.75–9 |
| 67 | Arctic Blue | 1053 → 1080 | 27 | 6.75–9 |
| 68 | Asteroid Dust | 1080 → 1108 | 28 | 7–9.33 |
| 69 | Ring Wing | 1108 → 1136 | 28 | 7–9.33 |
| 70 | Beetle | 1136 → 1164 | 28 | 7–9.33 |
| 71 | Midnight Gold | 1164 → 1193 | 29 | 7.25–9.67 |
| 72 | Digital Rain | 1193 → 1222 | 29 | 7.25–9.67 |
| 73 | Dragonfly | 1222 → 1251 | 29 | 7.25–9.67 |
| 74 | Split Lens | 1251 → 1281 | 30 | 7.5–10 |
| 75 | Trident | 1281 → 1311 | 30 | 7.5–10 |
| 76 | Rotor Drive | 1311 → 1341 | 30 | 7.5–10 |
| 77 | Pumpkin Jet | 1341 → 1372 | 31 | 7.75–10.33 |
| 78 | Solar Flare | 1372 → 1403 | 31 | 7.75–10.33 |
| 79 | Kite | 1403 → 1434 | 31 | 7.75–10.33 |
| 80 | Phoenix | 1434 → 1466 | 32 | 8–10.67 |
| 81 | Neon Peach | 1466 → 1498 | 32 | 8–10.67 |
| 82 | Clockwork | 1498 → 1530 | 32 | 8–10.67 |
| 83 | Rocket Fins | 1530 → 1563 | 33 | 8.25–11 |
| 84 | Halo Eye | 1563 → 1596 | 33 | 8.25–11 |
| 85 | Monolith | 1596 → 1629 | 33 | 8.25–11 |
| 86 | Royal Engine | 1629 → 1663 | 34 | 8.5–11.33 |
| 87 | Plasma Purple | 1663 → 1697 | 34 | 8.5–11.33 |
| 88 | Aurora Weave | 1697 → 1731 | 34 | 8.5–11.33 |
| 89 | Royal | 1731 → 1766 | 35 | 8.75–11.67 |
| 90 | Crown | 1766 → 1801 | 35 | 8.75–11.67 |
| 91 | Emerald Armor | 1801 → 1836 | 35 | 8.75–11.67 |
| 92 | Void Motes | 1836 → 1872 | 36 | 9–12 |
| 93 | Specter | 1872 → 1908 | 36 | 9–12 |
| 94 | Voidrunner | 1908 → 1944 | 36 | 9–12 |
| 95 | Laser Lemon | 1944 → 1981 | 37 | 9.25–12.33 |
| 96 | Rose Steel | 1981 → 2018 | 37 | 9.25–12.33 |
| 97 | Black Opal | 2018 → 2055 | 37 | 9.25–12.33 |
| 98 | Galaxy Prism | 2055 → 2093 | 38 | 9.5–12.67 |

The 98th cosmetic is reached at 2093 Salvage. The first seven thresholds remain 4, 6, 8, 12, 15, 24, 30; later gaps use base 8, increasing by 1 every 3 ordinals. Do not interpret the required kill rates as measured performance.

## Weapon scaling and measurement

| Weapon | Enemies | HP each | Enemy speed |
|---|---:|---:|---:|
| Pulse Blaster | 7 | 1 | 150 |
| Twin Needles | 7 | 1 | 150 |
| Triple Spear | 7 | 1 | 150 |
| Quad Rail | 7 | 1 | 150 |
| Fivefold Fan | 7 | 1 | 150 |
| Stream Laser | 7 | 1 | 150 |
| Hookcaster | 7 | 1 | 155 |
| Boomerang Discs | 7 | 1 | 155 |
| Zigzag Volt | 8 | 2 | 155 |
| Prism Lance | 8 | 2 | 155 |
| Meteor Mortar | 8 | 2 | 155 |
| Helix Coils | 8 | 2 | 155 |
| Sidewinder | 8 | 2 | 160 |
| Crossfire | 8 | 2 | 160 |
| Seeker Drones | 8 | 2 | 160 |
| Orbit Blades | 8 | 2 | 160 |
| Ricochet Pins | 9 | 3 | 160 |
| Frost Lattice | 9 | 3 | 160 |
| Chain Spark | 9 | 3 | 165 |
| Firefly Swarm | 9 | 3 | 165 |
| Burst Cannon | 9 | 3 | 165 |
| Saw Discs | 9 | 3 | 165 |
| Wave Repeater | 9 | 3 | 165 |
| Comet Lance | 10 | 3 | 165 |

The runtime difficulty curve ranges from 7 targets at 1 HP and 150px/s to 10 targets at 3 HP and 165px/s. More targets can create Salvage opportunities, while greater durability and speed can lower kills/min. Static code does not establish hit rates, effective damage, enjoyment or mobile performance.

Measure on real devices before tuning: (1) effective child-play time and successful questions to each of the first seven Star unlocks, separated by subject mix and spelling; (2) Salvage run duration, weapon, tier, active aiming time, targets, kills, misses and awarded Salvage; (3) several players and repeated runs per tier; and (4) whether tougher weapon tiers still feel satisfying and remain readable with reduced effects and touch steering. Exclude Parent-area time and record help, retries and interruptions separately. No physical-device or audio behavior is verified by this analysis.
