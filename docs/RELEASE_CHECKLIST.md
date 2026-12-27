# DEBUG DUNGEON — FINAL RELEASE CHECKLIST (`v1.0.0`)

**Project:** DEBUG DUNGEON — *Endless Coding Roguelike RPG*
**Developer:** CONTZ104 | **Studio:** Starless Studio
**Release Version:** `1.0.0`
**Hosting Target:** GitHub Pages (`https://contz104.github.io/debug-dungeon/`)

---

## 1. Issue Classification & Resolution Status

### CRITICAL (Release Blockers) — 0 Remaining
| # | Issue | Status | Resolution |
|---|---|---|---|
| C1 | Tutorial spotlight `z-index: 1210` overlapped modal buttons (`z-index: 1200`) | **FIXED** | Removed background spotlight overlay and screen switching; replaced with crisp in-modal mini-screenshot visual previews (`#dd-tut-preview`) and sticky header/footer modal actions (`z-index: 1300`). |
| C2 | Unsafe JS execution (`eval` / `new Function`) in coding engine or save import | **VERIFIED SAFE** | Zero `eval()` or `new Function()` anywhere in `js/**/*.js`. Custom restricted AST parser/interpreter enforces strict instruction, loop, and function allowlists. |
| C3 | Corrupted or incompatible save JSON breaking boot or active run restore | **VERIFIED SAFE** | Versioned schema (`SAVE_FORMAT_VERSION = 2`), prototype-pollution key stripping, malformed JSON rejection, future-version rejection, and snapshot validation before restore. |
| C4 | Internal developer tools exposed to players | **VERIFIED SAFE** | **STARLESS SPRITE FORGE** (`tools/sprite-forge/`) and **Challenge Dev Tester** (`tools/challenge-tester/`) have zero references in `index.html` or any player-facing navigation. |

### HIGH (Significant Gameplay / Security Impact) — 0 Remaining
| # | Issue | Status | Resolution |
|---|---|---|---|
| H1 | Potential stored XSS when user-typed/imported strings (`slot.name`, `run.seed`, build preset `name`, player code error messages) rendered into `innerHTML` | **FIXED** | Added `escapeHtml()` sanitization in `js/save-system/save-codex-controller.js`, `js/skills/skills-controller.js`, and `js/combat/combat-controller.js`. |
| H2 | Floor 5 Mini Boss (`238 HP / 25 ATK`) & Floor 10 Boss (`505 HP / 39 ATK`) scaling created an overly steep early difficulty wall | **FIXED** | Tuned `DifficultyScaler` & `data/dungeon/dungeon-config.json` (`hpPerFloor: 0.09`, `attackPerFloor: 0.055`, `defensePerFloor: 0.045`, `eliteExtraMultiplier: 1.04`, `bossExtraMultiplier: 1.06`, gentler logarithmic curve) so Floors 1–10 are tense and fair while Floors 20–50+ remain deeply challenging. |
| H3 | First-time player onboarding confusion ("what am I supposed to do?") | **FIXED** | Added 9-step Interactive Tutorial with in-modal visual UI previews, Skip/Replay controls, 8 one-time Contextual Hints, and concise helper strips on Dungeon, Combat, and Reward screens. |

### MEDIUM (Usability & Presentation) — Documented / Fixed
| # | Issue | Status | Notes |
|---|---|---|---|
| M1 | Leftover dev/placeholder strings in player-facing UI (`PLACEHOLDER ARCHETYPES`, `Sandbox Arena`, `Phase 04` settings note, `Select test monster`) | **FIXED** | Cleaned up all player-facing copy in `index.html`. |
| M2 | Missing dedicated visual celebration cues for Elite introductions and Achievement/Milestone unlocks | **FIXED** | Added `triggerEliteEntrance()` and `triggerAchievementUnlock()` in `js/ui/vfx-manager.js`. |
| M3 | Physical mobile hardware & live browser DevTools verification | **OPEN (MANUAL QA NEEDED)** | Automated tests and CSS/HTML audits pass across all breakpoints (`360x800` to `1920x1080`), but physical iOS Safari / Android Chrome / live DevTools verification could not run in this headless local environment and should be verified by the developer on device. |

### LOW (Future Optional Enhancements — Post-`v1.0.0`)
| # | Opportunity | Notes |
|---|---|---|
| L1 | Service Worker offline asset caching | Game already runs with zero backend/Firebase and falls back cleanly offline for fonts; a Service Worker cache can optionally be added post-release for 100% airplane-mode reloads. |
| L2 | Custom multi-channel studio audio stems | Procedural Web Audio chiptune synthesizer works with 0 KB asset download; studio-recorded OGG/MP3 stems can optionally be swapped in later. |
| L3 | Full Bahasa Melayu (`ms`) translation of every challenge/relic description | Core UI navigation supports `en` / `ms`; challenge & item descriptions remain primarily English in `v1.0.0`. |

---

## 2. GitHub Pages Release Deployment Checklist

1. Confirm all 16 automated test suites pass:
   ```bash
   node --test tests/phase01.test.mjs tests/phase02.test.mjs tests/phase03.test.mjs tests/phase04.test.mjs tests/phase05.test.mjs tests/phase06.test.mjs tests/phase07.test.mjs tests/phase08.test.mjs tests/phase09.test.mjs tests/phase10.test.mjs tests/phase11.test.mjs tests/phase12.test.mjs tests/phase13.test.mjs tests/phase14.test.mjs tests/phase15.test.mjs tests/phase16.test.mjs
   ```
2. Review `git log -1` and `git status` locally to verify clean release commit (`v1.0.0`).
3. Once approved by CONTZ104, push to GitHub Pages (`origin/main`) and optionally tag `v1.0.0`:
   ```bash
   git push origin main
   git tag -a v1.0.0 -m "DEBUG DUNGEON v1.0.0 Public Release"
   git push origin v1.0.0
   ```
4. Hard-refresh `https://contz104.github.io/debug-dungeon/` (`Ctrl + F5`) and perform quick physical smoke test on desktop + mobile browser.
