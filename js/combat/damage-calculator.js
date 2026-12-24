/**
 * DEBUG DUNGEON — Centralized Damage & Healing Calculator (Phase 05)
 * Pure, deterministic-friendly combat formulas decoupled from UI components.
 */

export const COMBAT_BALANCE = Object.freeze({
  defendDamageMultiplier: 0.65,
  minPositiveDamage: 1,
  maxHealRatioPerTurn: 0.3,
  minHealAmount: 10,
  defaultCritDamage: 1.5,
});

/**
 * Calculates attack damage accounting for attacker ATK, optional skill/challenge multiplier,
 * defender DEF, active defensive stance, and optional critical hit roll.
 */
export function calculateAttackDamage({
  attackerAttack = 10,
  defenderDefense = 0,
  defenderDefending = false,
  actionMultiplier = 1,
  allowCrit = false,
  critChance = 0,
  critDamage = COMBAT_BALANCE.defaultCritDamage,
  rng = Math.random,
}) {
  const atk = Math.max(0, Number(attackerAttack) || 0);
  const def = Math.max(0, Number(defenderDefense) || 0);
  const mult = Math.max(0.25, Math.min(2.5, Number(actionMultiplier) || 1));

  if (atk === 0) {
    return {
      damage: 0,
      baseDamage: 0,
      mitigatedByDefense: 0,
      isCritical: false,
      blockedByDefend: Boolean(defenderDefending),
    };
  }

  const rawAttack = atk * mult;
  const reduced = Math.max(COMBAT_BALANCE.minPositiveDamage, rawAttack - def);
  const mitigatedByDefense = Math.max(0, Math.round(rawAttack - reduced));

  let isCritical = false;
  let computed = reduced;

  if (allowCrit && critChance > 0 && rng() < critChance) {
    isCritical = true;
    computed = reduced * Math.max(1, Number(critDamage) || COMBAT_BALANCE.defaultCritDamage);
  }

  if (defenderDefending) {
    computed = computed * COMBAT_BALANCE.defendDamageMultiplier;
  }

  const finalDamage = Math.max(COMBAT_BALANCE.minPositiveDamage, Math.round(computed));

  return {
    damage: finalDamage,
    baseDamage: Math.round(rawAttack),
    mitigatedByDefense,
    isCritical,
    blockedByDefend: Boolean(defenderDefending),
  };
}

/**
 * Computes bounded heal amount so healing cannot exceed per-turn cap or player max HP.
 */
export function calculateHealAmount({ requestedAmount = 15, maxHp = 100 }) {
  const cap = Math.max(
    COMBAT_BALANCE.minHealAmount,
    Math.floor(Math.max(1, Number(maxHp) || 100) * COMBAT_BALANCE.maxHealRatioPerTurn)
  );
  const req = Number.isFinite(Number(requestedAmount)) && Number(requestedAmount) > 0
    ? Math.floor(Number(requestedAmount))
    : Math.floor(cap * 0.65);

  return Math.max(1, Math.min(cap, req));
}
