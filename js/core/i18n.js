/**
 * DEBUG DUNGEON — Lightweight Localization Dictionary (English & Bahasa Melayu)
 * Enables Settings -> Language Selection to update live UI copy immediately.
 */

export const TRANSLATIONS = Object.freeze({
  en: Object.freeze({
    subtitle: 'ENDLESS CODING ROGUELIKE RPG',
    menuStartRun: 'Start Run',
    menuProfile: 'Player Profile',
    menuStatistics: 'Statistics',
    menuCodex: 'Codex',
    menuSettings: 'Settings',
    menuCredits: 'Credits',
    backToMenu: 'Back to Main Menu',
    modeTitle: 'Select Coding Mode',
    modeFairness:
      'FAIRNESS GUARANTEE: Both modes share identical challenges, monsters, combat math, rewards, and endless floor scaling. Only the coding interface differs.',
    enterDungeon: 'Prepare Run & Enter Dungeon',
    settingsTitle: 'Game Settings',
    settingsReset: 'Reset to Defaults',
    profileTitle: 'Player Profile',
    profileSave: 'Save Profile',
  }),
  ms: Object.freeze({
    subtitle: 'RPG ROGUELIKE PENGATURCARAAN TANPA PENGHUJUNG',
    menuStartRun: 'Mula Larian',
    menuProfile: 'Profil Pemain',
    menuStatistics: 'Statistik',
    menuCodex: 'Kodeks',
    menuSettings: 'Tetapan',
    menuCredits: 'Kredit',
    backToMenu: 'Kembali ke Menu Utama',
    modeTitle: 'Pilih Mod Pengaturcaraan',
    modeFairness:
      'JAMINAN KESAKSAMAAN: Kedua-dua mod berkongsi cabaran, raksasa, peraturan pertempuran, ganjaran, dan peningkatan lantai yang sama. Hanya antara muka kod berbeza.',
    enterDungeon: 'Sedia Larian & Masuk Dungeon',
    settingsTitle: 'Tetapan Permainan',
    settingsReset: 'Set Semula Tetapan',
    profileTitle: 'Profil Pemain',
    profileSave: 'Simpan Profil',
  }),
});

export function getTranslation(lang, key) {
  const pack = TRANSLATIONS[lang] || TRANSLATIONS.en;
  return pack[key] || TRANSLATIONS.en[key] || key;
}

export function applyTranslations(lang, root = typeof document !== 'undefined' ? document : null) {
  if (!root) return;
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key) {
      el.textContent = getTranslation(lang, key);
    }
  });
}
