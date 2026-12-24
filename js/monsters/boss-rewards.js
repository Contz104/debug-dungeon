/**
 * DEBUG DUNGEON — Elite, Mini Boss & Boss Reward Integration (Phase 07)
 * Routes all Elite/Mini Boss/Boss rewards directly through Phase 06 RewardManager.
 */

export function createEncounterRewardOffer({
  rewardManager,
  combatResult,
  enemy = null,
  floor = 1,
  rng = Math.random,
}) {
  if (!rewardManager || !combatResult) {
    return { created: false, reason: 'Missing rewardManager or combatResult.', offer: null };
  }

  if (!combatResult.victory || !combatResult.rewardEligible) {
    return rewardManager.createOfferFromCombatResult(combatResult);
  }

  const tier = enemy?.tier || combatResult.monster?.tier || 'normal';
  const rewardCfg = enemy?.rewardConfig || combatResult.monster?.rewardConfig || {};
  const monsterRarity =
    rewardCfg.monsterRarity ||
    (tier === 'boss' ? 'boss' : tier === 'elite' || tier === 'miniboss' ? 'elite' : 'normal');

  // Award immediate bonus victory gold scaled by player's gold multiplier relics
  const mods = rewardManager.getCombatModifiers();
  const bonusGold = Math.round((Number(rewardCfg.goldBonus) || 0) * Math.max(1, mods.goldMultiplier));
  if (bonusGold > 0) {
    rewardManager.currencyManager.addGold(bonusGold, `${tier}-victory-bonus`);
  }

  const res = rewardManager.createOfferFromCombatResult(combatResult, {
    floor,
    monsterRarity,
    rng,
  });

  // For Boss victories: guarantee the boss's exclusive relic appears in the 4-choice offer if unowned
  const exclusiveRelicId = enemy?.exclusiveRelicId || combatResult.monster?.exclusiveRelicId;
  if (
    res.created &&
    tier === 'boss' &&
    exclusiveRelicId &&
    !rewardManager.relicManager.hasRelic(exclusiveRelicId)
  ) {
    const relicDef = rewardManager.relicManager.getDefinition(exclusiveRelicId);
    if (relicDef) {
      const tierInfo = rewardManager.rarityManager.getTier(relicDef.rarity);
      const bossChoice = {
        rewardId: `rew-boss-${relicDef.id}`,
        uniqueKey: `relic-${relicDef.id}`,
        type: 'relic',
        name: relicDef.name,
        description: relicDef.description,
        rarity: tierInfo.id,
        rarityLabel: `${tierInfo.label} · BOSS RELIC`,
        rarityColor: tierInfo.color,
        rarityClass: tierInfo.cssClass,
        icon: relicDef.icon || 'BOSS',
        effectSummary: 'Unique Boss-Exclusive Relic',
        payload: { relicId: relicDef.id, relic: relicDef },
      };

      const pending = rewardManager.pendingOffer;
      if (pending && !pending.choices.some((c) => c.uniqueKey === bossChoice.uniqueKey)) {
        pending.choices[0] = bossChoice;
      }
      return {
        created: true,
        bonusGoldAwarded: bonusGold,
        offer: rewardManager.getPendingOffer(),
      };
    }
  }

  return {
    ...res,
    bonusGoldAwarded: bonusGold,
  };
}
