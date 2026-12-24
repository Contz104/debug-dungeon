/**
 * DEBUG DUNGEON — Accessible Screen Manager / Router
 * Controls active screen switching, ARIA states, nav button highlighting, and URL hash sync.
 */

export class ScreenManager {
  constructor({ eventBus = null, defaultScreen = 'overview' } = {}) {
    this._screens = new Map();
    this._navButtons = new Map();
    this._eventBus = eventBus;
    this._defaultScreen = defaultScreen;
    this._activeScreen = null;
  }

  register(screenId, element, navButton = null) {
    if (!screenId || !element) {
      throw new TypeError('ScreenManager.register requires a screenId and DOM element.');
    }
    this._screens.set(screenId, element);
    if (navButton) {
      this._navButtons.set(screenId, navButton);
      navButton.addEventListener('click', () => this.navigate(screenId));
    }
  }

  navigate(screenId, { updateHash = true } = {}) {
    const targetId = this._screens.has(screenId) ? screenId : this._defaultScreen;
    if (!this._screens.has(targetId)) {
      return null;
    }

    const previous = this._activeScreen;
    this._activeScreen = targetId;

    for (const [id, el] of this._screens.entries()) {
      const isActive = id === targetId;
      el.classList.toggle('dd-screen--active', isActive);
      el.setAttribute('aria-hidden', String(!isActive));
    }

    for (const [id, btn] of this._navButtons.entries()) {
      const isActive = id === targetId;
      btn.classList.toggle('pixel-btn--active', isActive);
      btn.setAttribute('aria-current', isActive ? 'page' : 'false');
    }

    if (updateHash && typeof window !== 'undefined' && window.location) {
      const targetHash = `#${targetId}`;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    }

    if (this._eventBus) {
      this._eventBus.emit('screen:changed', { from: previous, to: targetId });
    }

    return targetId;
  }

  initFromHash() {
    const hashId =
      typeof window !== 'undefined' && window.location && window.location.hash
        ? window.location.hash.replace(/^#/, '')
        : this._defaultScreen;

    return this.navigate(hashId, { updateHash: false });
  }

  getActiveScreen() {
    return this._activeScreen;
  }
}
