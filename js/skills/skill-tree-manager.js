/**
 * DEBUG DUNGEON — Skill Tree Manager (Phase 11)
 * Builds structured 4-branch, 4-tier skill tree models with node states and prerequisite links.
 */

export class SkillTreeManager {
  constructor({ database, unlockManager }) {
    this.database = database;
    this.unlockManager = unlockManager;
  }

  getTreeView({ playerLevel = 1 } = {}) {
    return this.database.getBranches().map((branch) => {
      const tiers = branch.tiers.map((tierObj) => {
        const nodes = tierObj.nodes
          .map((skillId) => {
            const skill = this.database.getSkill(skillId);
            if (!skill) return null;
            const rank = this.unlockManager.getRank(skillId);
            const check = this.unlockManager.canUnlock(skillId, { playerLevel });
            const status =
              rank >= skill.maxRank
                ? 'maxed'
                : rank > 0
                  ? check.ok
                    ? 'upgradeable'
                    : 'unlocked'
                  : check.ok
                    ? 'available'
                    : 'locked';

            return {
              ...skill,
              rank,
              status,
              canUnlock: check.ok,
              lockReason: check.reason,
              prerequisiteNames: skill.prerequisites.map(
                (preId) => this.database.getSkill(preId)?.name || preId
              ),
            };
          })
          .filter(Boolean);

        return {
          tier: tierObj.tier,
          nodes,
        };
      });

      const unlockedCount = tiers
        .flatMap((t) => t.nodes)
        .filter((n) => n.rank > 0).length;
      const totalCount = tiers.flatMap((t) => t.nodes).length;

      return {
        ...branch,
        tiers,
        unlockedCount,
        totalCount,
      };
    });
  }
}
