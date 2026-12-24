/**
 * DEBUG DUNGEON — Profile Title Manager (Phase 09)
 * Allows equipping one unlocked title at a time; blocks equipping locked titles.
 */

export class TitleManager {
  constructor(profileStore, catalog = []) {
    this.profileStore = profileStore;
    this._catalog = [];
    this.setCatalog(catalog);
  }

  setCatalog(list = []) {
    this._catalog = Array.isArray(list) ? list.map((t) => ({ ...t })) : [];
  }

  getAllTitles() {
    const prof = this.profileStore.getProfile();
    const unlockedSet = new Set(prof.unlockedContent || []);
    return this._catalog.map((t) => ({
      ...t,
      unlocked: Boolean(t.defaultUnlocked) || unlockedSet.has(t.id),
      selected: prof.selectedTitleId === t.id,
    }));
  }

  getSelectedTitle() {
    const prof = this.profileStore.getProfile();
    return (
      this._catalog.find((t) => t.id === prof.selectedTitleId) ||
      this._catalog[0] || { id: 'title-the-debugger', name: 'The Debugger' }
    );
  }

  equipTitle(titleId) {
    const title = this._catalog.find((t) => t.id === titleId);
    if (!title) {
      return { success: false, reason: `Unknown title "${titleId}".` };
    }
    const prof = this.profileStore.getProfile();
    const unlocked = Boolean(title.defaultUnlocked) || (prof.unlockedContent || []).includes(title.id);
    if (!unlocked) {
      return { success: false, reason: `Title "${title.name}" is still locked.` };
    }
    this.profileStore.update({ selectedTitleId: title.id });
    return { success: true, title };
  }
}
