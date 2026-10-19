import { writeFile } from 'node:fs/promises';
import { createServer } from 'vite';

const server = await createServer({
  configFile: false,
  root: process.cwd(),
  envDir: './scripts/no-env',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
});
try {
  const progression = await server.ssrLoadModule('/src/learning/progression.ts');
  const catalog = await server.ssrLoadModule('/src/expansion/catalog.ts');
  const combat = await server.ssrLoadModule('/src/expansion/combat.ts');
  const subjects = await server.ssrLoadModule('/src/learning/subjects.ts');
  const defaults = (await import('../default-config.json', { with: { type: 'json' } })).default;
  const { gameplayUnlockIds, cosmeticUnlockIds, catalogById } = catalog;
  const { equipment, requirementForOrdinal } = progression;
  const rates = [2, 4, 6];
  const slotByCategory = { hull: 'hull', wing: 'wings', canopy: 'canopy', nozzle: 'nozzle', palette: 'paint', trail: 'trail', weapon: 'weapon', pulse: 'power', map: 'map' };
  const displayName = id => {
    const entity = catalogById.get(id);
    return equipment[slotByCategory[entity.category]]?.find(candidate => candidate.id === id)?.name ?? entity.name;
  };
  const gapFor = (track, ordinal) => {
    const threshold = requirementForOrdinal(track, ordinal).amount;
    const previous = ordinal === 1 ? 0 : requirementForOrdinal(track, ordinal - 1).amount;
    return { threshold, previous, gap: threshold - previous };
  };
  const starRows = gameplayUnlockIds.map((id, i) => {
    const { threshold, previous, gap } = gapFor('gameplay', i + 1);
    return `| ${i + 1} | ${displayName(id)} | ${previous} → ${threshold} | ${gap} | ${rates.map(rate => fmt(gap / rate)).join(' | ')} |`;
  });
  const salvageRows = cosmeticUnlockIds.map((id, i) => {
    const { threshold, previous, gap } = gapFor('cosmetic', i + 1);
    return `| ${i + 1} | ${displayName(id)} | ${previous} → ${threshold} | ${gap} | ${fmt(gap / 4)}–${fmt(gap / 3)} |`;
  });
  const weapons = combat.WEAPON_IDS.map(id => {
    const d = combat.weaponCombatDifficulty(id);
    return `| ${displayName(id)} | ${d.enemyCount} | ${d.enemyHealth} | ${d.enemySpeed} |`;
  });
  const starTotal = requirementForOrdinal('gameplay', gameplayUnlockIds.length).amount;
  const gameplayGaps = gameplayUnlockIds.map((_, i) => gapFor('gameplay', i + 1).gap);
  const laterGameplayGaps = gameplayGaps.slice(7);
  const minGameplayGap = Math.min(...laterGameplayGaps);
  const maxGameplayGap = Math.max(...laterGameplayGaps);
  const cosmeticTotal = requirementForOrdinal('cosmetic', cosmeticUnlockIds.length).amount;
  const combatSeconds = subjectTier => subjects.combatBurstDuration(subjectTier);
  const spellingSeconds = subjectTier => combatSeconds(subjectTier) / 1000 + defaults.spelling.combatTransitionExtraMs / 1000;
  const tierRows = Array.from({ length: 6 }, (_, tier) => {
    const ordinary = combatSeconds(tier) / 1000, spelling = spellingSeconds(tier);
    return `| ${tier + 1} | ${ordinary} | ${fmt(60 / ordinary)} | ${spelling} | ${fmt(60 / spelling)} |`;
  });
  const combatOnlyRows = Array.from({ length: 6 }, (_, tier) => {
    const ordinary = combatSeconds(tier) / 1000, spelling = spellingSeconds(tier);
    return `| ${tier + 1} | ${fmt(minGameplayGap * ordinary / 60)} | ${fmt(maxGameplayGap * ordinary / 60)} | ${fmt(minGameplayGap * spelling / 60)} | ${fmt(maxGameplayGap * spelling / 60)} |`;
  });
  const scenarioRows = rates.map(rate => {
    const ordinaryBudget = 60 / rate - combatSeconds(5) / 1000;
    const spellingBudget = 60 / rate - spellingSeconds(5);
    return `| ${rate} | ${fmt(60 / rate)} | ${fmt(ordinaryBudget)} | ${fmt(spellingBudget)} | ${rate > 60 / spellingSeconds(5) ? 'Impossible for late spelling' : 'Below the combat-only ceiling'} |`;
  });
  const report = `# Progression and pacing analysis

Regenerate with \`node scripts/analyze-progression.mjs\`. The report uses runtime progression, catalog, combat-difficulty and combat-duration APIs plus \`default-config.json\`; it needs no network or local Vite config.

## Adventure Star pacing

Each player-completed learning question awards one Star, including assisted or modeled completion; elapsed time and combat award none. The table shows each ordinal’s cumulative threshold and the gap from the previous reward. The 2/4/6 questions-per-minute columns are hypothetical total effective-time scenarios, including prompt, response, saving and mandatory combat. They assume that rate can be sustained; the combat ceiling below makes clear where it cannot be. These estimates are conditional, not predictions of learner speed.

| Ordinal | Reward | Cumulative Stars | Gap | Min at 2/min | Min at 4/min | Min at 6/min |
|---:|---|---:|---:|---:|---:|---:|
${starRows.join('\n')}

The 45th reward is reached at ${starTotal} Stars. The first seven cumulative thresholds are ${Array.from({ length: 7 }, (_, i) => requirementForOrdinal('gameplay', i + 1).amount).join(', ')} and remain fixed. Later gameplay gaps use base ${defaults.progression.expandedGameplay.baseGap}, increasing by ${defaults.progression.expandedGameplay.gapIncrease} every ${defaults.progression.expandedGameplay.gapIncreaseEvery} ordinals. At the hypothetical 4 completed questions/minute, later gaps of ${minGameplayGap}–${maxGameplayGap} Stars represent ${fmt(minGameplayGap / 4)}–${fmt(maxGameplayGap / 4)} minutes. This is an arithmetic illustration, not a measured outcome or guaranteed unlock schedule.

## Combat limits on question throughput

The post-answer burst is already part of every completed question’s normal play cycle. These ceilings assume the player lets each burst finish; landing early can cut a burst short. The combat-only ceiling below assumes zero time for hearing/reading the prompt, answering, saving, feedback, transitions or other pauses, so a real sustained rate through full cycles must be lower. Durations come from \`combatBurstDuration(completedMissions)\`; spelling adds the runtime-configured transition bonus.

| Completed-mission tier | Ordinary combat seconds | Ordinary combat-only ceiling (q/min) | Spelling combat seconds | Spelling combat-only ceiling (q/min) |
|---:|---:|---:|---:|---:|
${tierRows.join('\n')}

At the latest tier, the combat-only ceilings are ${fmt(60 / (combatSeconds(5) / 1000))} ordinary and ${fmt(60 / spellingSeconds(5))} spelling questions/minute. Therefore 6/min is impossible for late-tier spelling: it allocates 10 seconds per question, while combat alone takes ${spellingSeconds(5)} seconds. At tier 5, spelling combat alone uses all 10 seconds, leaving no time for the prompt or response. Even 4/min leaves only ${fmt(15 - spellingSeconds(5))} seconds per latest-tier spelling question for all other work; 2/min leaves ${fmt(30 - spellingSeconds(5))} seconds. At earlier tiers, 6/min also leaves little non-combat time after the required burst. The scenarios do not establish that these budgets suffice.

| Hypothetical total rate (q/min) | Total time/question | Other time after latest ordinary combat | Other time after latest spelling combat | Feasibility note |
|---:|---:|---:|---:|---|
${scenarioRows.join('\n')}

## What the 3–4 minute target implies

For later gameplay gaps of ${minGameplayGap}–${maxGameplayGap} Stars, hitting a 3–4 minute interval requires the following successful-question rates. The second table shows the mandatory combat floor at each tier, before any learning prompt or answer time.

| Star gap | Rate for 4 min | Rate for 3 min |
|---:|---:|---:|
${[minGameplayGap, maxGameplayGap].map((gap, i) => {
  return `| ${gap} | ${fmt(gap / 4)} | ${fmt(gap / 3)} |`;
}).join('\n')}

| Completed-mission tier | Combat minutes for ${minGameplayGap} Stars, ordinary | Combat minutes for ${maxGameplayGap} Stars, ordinary | Combat minutes for ${minGameplayGap} Stars, spelling | Combat minutes for ${maxGameplayGap} Stars, spelling |
|---:|---:|---:|---:|---:|
${combatOnlyRows.join('\n')}

The lower end of the later range is a provisional 3-minute illustration at 4 questions/minute; the upper end is 3.75 minutes at that same hypothetical rate. Actual unlock timing depends on learner pace, subject mix, retries, help, pauses and effective play. These values do not guarantee a reward every 3–4 minutes. Keep the established first seven thresholds unchanged, and gather learner evidence before further tuning. Star earning semantics are unchanged: one per completed learning question, with no passive-time or combat rewards. These estimates do not establish learner speed or educational progress.

## Salvage cosmetics

Salvage awards one point per destroyed alien during the optional untimed run. The final column is the kill rate needed to earn that ordinal’s gap in 3–4 minutes. It is arithmetic only: actual rates depend on aim, target movement, missed shots and the weapon’s combat difficulty.

| Ordinal | Reward | Cumulative Salvage | Gap | Required kills/min for 3–4 min |
|---:|---|---:|---:|---:|
${salvageRows.join('\n')}

The 98th cosmetic is reached at ${cosmeticTotal} Salvage. The first seven thresholds remain ${[...new Set(Object.values(defaults.progression.salvageThresholds))].sort((a, b) => a - b).join(', ')}; later gaps use base ${defaults.progression.expandedCosmetic.baseGap}, increasing by ${defaults.progression.expandedCosmetic.gapIncrease} every ${defaults.progression.expandedCosmetic.gapIncreaseEvery} ordinals. Do not interpret the required kill rates as measured performance.

## Weapon scaling and measurement

| Weapon | Enemies | HP each | Enemy speed |
|---|---:|---:|---:|
${weapons.join('\n')}

The runtime difficulty curve ranges from ${combat.weaponCombatDifficulty(combat.WEAPON_IDS[0]).enemyCount} targets at ${combat.weaponCombatDifficulty(combat.WEAPON_IDS[0]).enemyHealth} HP and ${combat.weaponCombatDifficulty(combat.WEAPON_IDS[0]).enemySpeed}px/s to ${combat.weaponCombatDifficulty(combat.WEAPON_IDS.at(-1)).enemyCount} targets at ${combat.weaponCombatDifficulty(combat.WEAPON_IDS.at(-1)).enemyHealth} HP and ${combat.weaponCombatDifficulty(combat.WEAPON_IDS.at(-1)).enemySpeed}px/s. More targets can create Salvage opportunities, while greater durability and speed can lower kills/min. Static code does not establish hit rates, effective damage, enjoyment or mobile performance.

Measure on real devices before tuning: (1) effective child-play time and successful questions to each of the first seven Star unlocks, separated by subject mix and spelling; (2) Salvage run duration, weapon, tier, active aiming time, targets, kills, misses and awarded Salvage; (3) several players and repeated runs per tier; and (4) whether tougher weapon tiers still feel satisfying and remain readable with reduced effects and touch steering. Exclude Parent-area time and record help, retries and interruptions separately. No physical-device or audio behavior is verified by this analysis.
`;
  const target = new URL('../docs/PROGRESSION_PACING_REPORT.md', import.meta.url);
  await writeFile(target, report, 'utf8');
  process.stdout.write(`Wrote ${target.pathname}\nAdventure rewards: ${gameplayUnlockIds.length}; final threshold ${starTotal} Stars\nSalvage rewards: ${cosmeticUnlockIds.length}; final threshold ${cosmeticTotal} Salvage\n`);
} finally {
  await server.close();
}

function fmt(value) { return Number(value.toFixed(2)).toString(); }
