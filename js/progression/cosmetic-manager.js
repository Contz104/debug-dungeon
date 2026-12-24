/**
 * DEBUG DUNGEON — Visual-Only Profile Cosmetic Manager (Phase 09)
 * Cosmetics affect profile visual presentation only and grant zero gameplay advantages.
 */

export class CosmeticManager {
  constructor(profileStore, catalog = []) {
    this.profileStore = profileStore;
    this._catalog = [];
    this.setCatalog(catalog);
  }

  setCatalog(list = []) {
    this._catalog = Array.isArray(list) ? list.map((c) => ({ ...c })) : [];
  }

  getAllCosmetics() {
    const prof = this.profileStore.getProfile();
    const unlockedSet = new Set(prof.unlockedContent || []);
    return this._catalog.map((c) => ({
      ...c,
      unlocked: Boolean(c.defaultUnlocked) || unlockedSet.has(c.id),
      selected: prof.selectedCosmeticId === c.id,
    }));
  }

  getSelectedCosmetic() {
    const prof = this.profileStore.getProfile();
    return (
      this._catalog.find((c) => c.id === prof.selectedCosmeticId) ||
      this._catalog[0] || {
        id: 'cos-frame-obsidian',
        name: 'Obsidian Border',
        cssClass: 'dd-cosmetic--obsidian',
      }
    );
  }

  equipCosmetic(cosmeticId) {
    const cos = this._catalog.find((c) => c.id === cosmeticId);
    if (!cos) {
      return { success: false, reason: `Unknown cosmetic "${cosmeticId}".` };
    }
    const prof = this.profileStore.getProfile();
    const unlocked = Boolean(cos.defaultUnlocked) || (prof.unlockedContent || []).includes(cos.id);
    if (!unlocked) {
      return { success: false, reason: `Cosmetic "${cos.name}" is still locked.` };
    }
    this.profileStore.update({ selectedCosmeticId: cos.id });
    return { success: true, cosmetic: cos };
  }
}
