/**
 * DEBUG DUNGEON — Skill Database Loader & Registry (Phase 11)
 * Loads Active (12), Passive (12), Utility (4), Skill Trees (4 branches x 4 tiers), and Build config.
 */

export class SkillDatabase {
  constructor() {
    this._skills = new Map();
    this._trees = [];
    this._buildConfig = {
      maxEquippedActiveSkills: 4,
      maxEquippedPassiveSkills: 6,
      maxBuildPresets: 6,
      startingSkillPoints: 3,
      skillPointsPerLevel: 1,
      baseMaxEnergy: 50,
      baseEnergyRegenPerTurn: 10,
      defaultPresetName: 'Balanced Adventurer',
    };
    this.loaded = false;
  }

  async loadData({ baseUrl = './data', readJson = null } = {}) {
    if (this.loaded) return true;
    const fetcher =
      readJson ||
      (async (relPath) => {
        const res = await fetch(`${baseUrl.replace(/\/$/, '')}/${relPath}`);
        if (!res.ok) throw new Error(`Failed to load ${relPath} (HTTP ${res.status}).`);
        return res.json();
      });

    const [active, passive, utility, trees, buildCfg] = await Promise.all([
      fetcher('skills/active/active-skills.json'),
      fetcher('skills/passive/passive-skills.json'),
      fetcher('skills/utility/utility-skills.json'),
      fetcher('skills/skill-trees/trees.json'),
      fetcher('builds/presets.json'),
    ]);

    this._skills.clear();
    for (const s of [...(active || []), ...(passive || []), ...(utility || [])]) {
      if (s && typeof s.id === 'string') {
        this._skills.set(s.id, {
          ...s,
          maxRank: Math.max(1, Number(s.maxRank) || 1),
          skillPointCost: Math.max(1, Number(s.skillPointCost) || 1),
          requiredLevel: Math.max(1, Number(s.requiredLevel) || 1),
          prerequisites: Array.isArray(s.prerequisites) ? s.prerequisites.slice() : [],
        });
      }
    }

    this._trees = Array.isArray(trees?.branches) ? trees.branches.map((b) => ({ ...b })) : [];
    if (buildCfg && typeof buildCfg === 'object') {
      this._buildConfig = { ...this._buildConfig, ...buildCfg };
    }

    this.loaded = true;
    return true;
  }

  getSkill(skillId) {
    const found = this._skills.get(skillId);
    return found ? { ...found, prerequisites: found.prerequisites.slice() } : null;
  }

  getAllSkills() {
    return Array.from(this._skills.values()).map((s) => ({
      ...s,
      prerequisites: s.prerequisites.slice(),
    }));
  }

  getSkillsByCategory(category) {
    return this.getAllSkills().filter((s) => s.category === category);
  }

  getBranches() {
    return this._trees.map((b) => ({ ...b, tiers: b.tiers.map((t) => ({ ...t, nodes: t.nodes.slice() })) }));
  }

  getBuildConfig() {
    return { ...this._buildConfig };
  }
}
