/**
 * DEBUG DUNGEON — Content Database Validation Tool (Phase 13)
 * Validates every content catalog across monsters, abilities, challenges, environments,
 * dungeon events, special encounters, relics, items, equipment, and skills.
 * Detects duplicate IDs, missing fields, broken cross-references, and invalid rarities.
 */

import { RARITY_ORDER } from '../rewards/rarity-manager.js';
import { validateChallengeDefinition } from '../coding-engine/challenge-loader.js';
import { TEST_MONSTERS } from '../combat/monster-combat.js';

export function validateGameContentDatabase(bundle = {}) {
  const errors = [];
  const warnings = [];

  const {
    abilities = [],
    elites = [],
    miniBosses = [],
    bosses = [],
    expandedMonsters = [],
    challenges = [],
    environments = [],
    events = [],
    specialEncounters = [],
    relics = [],
    items = [],
    weapons = [],
    armour = [],
    accessories = [],
    consumables = [],
    skills = [],
  } = bundle;

  const checkUniqueIds = (list, label) => {
    const seen = new Set();
    for (const entry of list) {
      if (!entry || typeof entry.id !== 'string' || !entry.id.trim()) {
        errors.push(`[${label}] Entry missing valid string id.`);
        continue;
      }
      if (seen.has(entry.id)) {
        errors.push(`[${label}] Duplicate ID detected: "${entry.id}".`);
      }
      seen.add(entry.id);
    }
    return seen;
  };

  const abilityIds = checkUniqueIds(abilities, 'abilities');
  const eliteIds = checkUniqueIds(elites, 'elites');
  const miniBossIds = checkUniqueIds(miniBosses, 'miniBosses');
  const bossIds = checkUniqueIds(bosses, 'bosses');
  const expandedIds = checkUniqueIds(expandedMonsters, 'expandedMonsters');
  const challengeIds = checkUniqueIds(challenges, 'challenges');
  const envIds = checkUniqueIds(environments, 'environments');
  const eventIds = checkUniqueIds(events, 'events');
  const specialIds = checkUniqueIds(specialEncounters, 'specialEncounters');
  const relicIds = checkUniqueIds(relics, 'relics');
  const skillIds = checkUniqueIds(skills, 'skills');

  const allItemsCombined = [...items, ...weapons, ...armour, ...accessories, ...consumables];
  const allItemIds = checkUniqueIds(allItemsCombined, 'items+equipment+consumables');

  const allMonsterIds = new Set([
    ...TEST_MONSTERS.map((m) => m.id),
    ...eliteIds,
    ...miniBossIds,
    ...bossIds,
    ...expandedIds,
  ]);

  // 1. Validate monsters & ability references
  for (const m of [...elites, ...miniBosses, ...bosses, ...expandedMonsters]) {
    if (!m.name || !m.maxHp || m.maxHp <= 0) {
      errors.push(`[monster:${m.id}] Missing name or invalid maxHp.`);
    }
    for (const abId of m.abilityIds || []) {
      if (!abilityIds.has(abId)) {
        errors.push(`[monster:${m.id}] References unknown ability "${abId}".`);
      }
    }
  }

  // 2. Validate challenges
  for (const ch of challenges) {
    const res = validateChallengeDefinition(ch);
    if (!res.valid) {
      errors.push(`[challenge:${ch?.id}] ${res.errors.join(' | ')}`);
    }
  }

  // 3. Validate rarities across relics & all items/equipment
  for (const r of relics) {
    if (!RARITY_ORDER.includes(r.rarity)) {
      errors.push(`[relic:${r.id}] Invalid rarity "${r.rarity}".`);
    }
  }
  for (const it of allItemsCombined) {
    if (!RARITY_ORDER.includes(it.rarity)) {
      errors.push(`[item:${it.id}] Invalid rarity "${it.rarity}".`);
    }
  }

  // 4. Validate Dungeon Events & Special Encounters (choices, clear info, valid reward item refs)
  for (const ev of [...events, ...specialEncounters]) {
    if (!ev.name || !ev.description) {
      errors.push(`[event:${ev.id}] Missing name or description.`);
    }
    if (!Array.isArray(ev.choices) || ev.choices.length === 0) {
      errors.push(`[event:${ev.id}] Must define at least one player choice.`);
      continue;
    }
    for (const ch of ev.choices) {
      if (!ch.id || !ch.label || !ch.effectText) {
        errors.push(`[event:${ev.id}] Choice "${ch?.id}" missing clear label or effectText.`);
      }
      for (const itemGrant of ch.rewards?.items || []) {
        if (!allItemIds.has(itemGrant.id)) {
          errors.push(`[event:${ev.id}] Choice "${ch.id}" references unknown reward item "${itemGrant.id}".`);
        }
      }
    }
  }

  // 5. Validate Environment encounter pools & special encounter pools
  for (const env of environments) {
    for (const monId of env.encounterPool || []) {
      if (!allMonsterIds.has(monId)) {
        errors.push(`[environment:${env.id}] References unknown monster "${monId}".`);
      }
    }
    for (const spId of env.specialEncounterPool || []) {
      if (!specialIds.has(spId)) {
        errors.push(`[environment:${env.id}] References unknown special encounter "${spId}".`);
      }
    }
  }

  const counts = {
    abilities: abilityIds.size,
    elites: eliteIds.size,
    miniBosses: miniBossIds.size,
    bosses: bossIds.size,
    expandedMonsters: expandedIds.size,
    challenges: challengeIds.size,
    environments: envIds.size,
    events: eventIds.size,
    specialEncounters: specialIds.size,
    relics: relicIds.size,
    itemsAndEquipment: allItemIds.size,
    skills: skillIds.size,
  };

  const formattedReport = [
    `DEBUG DUNGEON Content Validation: ${errors.length === 0 ? 'PASSED' : 'FAILED'}`,
    `Counts: ${JSON.stringify(counts)}`,
    `Errors: ${errors.length} | Warnings: ${warnings.length}`,
    ...errors.map((e) => `  ERROR: ${e}`),
  ].join('\n');

  return {
    valid: errors.length === 0,
    counts,
    errors,
    warnings,
    formattedReport,
  };
}
