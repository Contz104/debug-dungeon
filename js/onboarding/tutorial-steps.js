/**
 * DEBUG DUNGEON — Interactive Onboarding Tutorial Steps & Contextual Hints (Phase 15)
 * Uses crisp in-modal visual UI previews (mini screenshots) instead of background screen switching,
 * ensuring tutorial buttons are NEVER blocked on desktop or mobile.
 */

export const TUTORIAL_STEPS = Object.freeze([
  {
    id: 'welcome',
    badge: 'STEP 1 OF 9 · OBJECTIVE',
    title: 'Welcome to DEBUG DUNGEON!',
    body: 'DEBUG DUNGEON is an Endless Coding Roguelike RPG. Descend infinite dungeon floors by solving short coding puzzles to attack monsters, raise your shield, and heal.',
    tip: 'There is no final floor — every run is a fresh climb to beat your personal best!',
    actionHint: 'Click "Next Step ->" below to see how to start your first run.',
    previewHtml: `
      <div class="dd-ss-frame">
        <div class="dd-ss-topbar"><span>DEBUG DUNGEON</span><span class="dd-ss-tag dd-ss-tag--gold">ENDLESS RPG</span></div>
        <div class="dd-ss-tower">
          <div class="dd-ss-floor-node dd-ss-floor-node--active">FLOOR 1<small>Normal Monster</small></div>
          <span class="dd-ss-arrow">-></span>
          <div class="dd-ss-floor-node">FLOOR 5<small>Mini Boss</small></div>
          <span class="dd-ss-arrow">-></span>
          <div class="dd-ss-floor-node dd-ss-floor-node--boss">FLOOR 10<small>Boss &amp; ∞</small></div>
        </div>
      </div>
    `,
  },
  {
    id: 'start-run',
    badge: 'STEP 2 OF 9 · STARTING A RUN',
    title: 'How to Start a Dungeon Run',
    body: 'On the Main Menu, press the golden "Start Run" button to begin a new run. If you saved mid-dungeon, a green "Continue Saved Run" button also appears at the top.',
    tip: 'You can replay this guide anytime from "How to Play (Tutorial)" on the Main Menu or in Settings.',
    actionHint: 'Click "Next Step ->" to compare Apprentice Mode and Veteran Mode.',
    previewHtml: `
      <div class="dd-ss-frame">
        <div class="dd-ss-topbar"><span>MAIN MENU PREVIEW</span><span class="dd-ss-tag dd-ss-tag--gold">CLICK HERE</span></div>
        <div class="dd-ss-menu-mock">
          <div class="dd-ss-btn dd-ss-btn--emerald">Continue Saved Run (if saved)</div>
          <div class="dd-ss-btn dd-ss-btn--gold dd-ss-btn--focus">&gt; START RUN &lt;</div>
          <div class="dd-ss-btn">Player Profile · Skills · Codex</div>
        </div>
      </div>
    `,
  },
  {
    id: 'coding-modes',
    badge: 'STEP 3 OF 9 · APPRENTICE VS VETERAN',
    title: 'Choose Apprentice or Veteran Mode',
    body: 'APPRENTICE MODE uses colorful Scratch-style drag-and-drop visual blocks (zero syntax typos!). VETERAN MODE gives you a Python-style code editor with syntax highlighting.',
    tip: '100% FAIR: Both modes face the exact same monsters, challenges, damage math, and rewards.',
    actionHint: 'New to coding? Pick Apprentice Mode! Click "Next Step ->" to see Dungeon Floors.',
    previewHtml: `
      <div class="dd-ss-frame">
        <div class="dd-ss-split">
          <div class="dd-ss-card dd-ss-card--gold">
            <div class="dd-ss-card-head">APPRENTICE (BLOCKS)</div>
            <div class="dd-ss-block dd-ss-block--loop">REPEAT 3 TIMES</div>
            <div class="dd-ss-block dd-ss-block--combat dd-ss-block--indent">ATTACK MONSTER</div>
          </div>
          <div class="dd-ss-card dd-ss-card--purple">
            <div class="dd-ss-card-head">VETERAN (PYTHON)</div>
            <div class="dd-ss-code">1 | <span class="dd-ss-kw">for</span> i <span class="dd-ss-kw">in</span> <span class="dd-ss-fn">range</span>(3):<br/>2 | &nbsp;&nbsp;&nbsp;&nbsp;<span class="dd-ss-fn">attack</span>()</div>
          </div>
        </div>
      </div>
    `,
  },
  {
    id: 'dungeon-floors',
    badge: 'STEP 4 OF 9 · DUNGEON FLOORS',
    title: 'How Endless Dungeon Floors Work',
    body: 'Every floor generates an encounter: a Normal Monster, an Elite Enemy, a Special Dungeon Event (Treasure / Shrine / Merchant), a Mini Boss, or a Floor Boss.',
    tip: 'Press the floor encounter button to enter battle or explore an event. Clearing it unlocks the stairs to the next floor.',
    actionHint: 'Click "Next Step ->" to see how Turn-Based Combat works.',
    previewHtml: `
      <div class="dd-ss-frame">
        <div class="dd-ss-topbar"><span>FLOOR 1 · FORGOTTEN CRYPT</span><span class="dd-ss-tag dd-ss-tag--purple">NORMAL</span></div>
        <div class="dd-ss-row">
          <div>
            <strong style="color: var(--dd-gold-300);">Syntax Slime</strong>
            <div style="font-size: 0.7rem; color: var(--dd-ink-secondary);">HP 45 · ATK 9 · DEF 2</div>
          </div>
          <span class="dd-ss-btn dd-ss-btn--gold dd-ss-btn--sm">Enter Combat -&gt;</span>
        </div>
      </div>
    `,
  },
  {
    id: 'combat-basics',
    badge: 'STEP 5 OF 9 · FIGHTING MONSTERS',
    title: 'Turn-Based Coding Combat',
    body: 'In combat, watch your HP bar (left) and the Monster\'s HP bar (right). Solving the coding challenge executes your turn action automatically.',
    tip: 'NO-MERCY RULE: If your code has an error or fails the check, the monster immediately counter-attacks you!',
    actionHint: 'Click "Next Step ->" to see how to solve a coding challenge.',
    previewHtml: `
      <div class="dd-ss-frame">
        <div class="dd-ss-split">
          <div class="dd-ss-card dd-ss-card--emerald">
            <div class="dd-ss-card-head">PLAYER · 100/100 HP</div>
            <div class="dd-ss-bar"><span class="dd-ss-bar-fill dd-ss-bar-fill--emerald" style="width: 100%;"></span></div>
          </div>
          <div class="dd-ss-card dd-ss-card--crimson">
            <div class="dd-ss-card-head">SYNTAX SLIME · 25/45 HP</div>
            <div class="dd-ss-bar"><span class="dd-ss-bar-fill dd-ss-bar-fill--crimson" style="width: 55%;"></span></div>
          </div>
        </div>
        <div class="dd-ss-warn">NO-MERCY: Wrong code triggers an instant monster counter-attack!</div>
      </div>
    `,
  },
  {
    id: 'coding-challenges',
    badge: 'STEP 6 OF 9 · SOLVING CHALLENGES',
    title: 'How Coding Challenges Work',
    body: 'Read the Challenge Instruction above the editor — it tells you the exact goal (e.g. "If HP < 40 heal(25), else attack(15)"). Build blocks or write Python code, then press RUN CODE.',
    tip: 'Stuck on a puzzle? Press the HINT button for a nudge without spoiling the full solution.',
    actionHint: 'Click "Next Step ->" to learn about Combat Actions & Active Skills.',
    previewHtml: `
      <div class="dd-ss-frame">
        <div class="dd-ss-topbar"><span>MISSION OBJECTIVE</span><span class="dd-ss-tag dd-ss-tag--gold">EASY · LOOPS</span></div>
        <div class="dd-ss-objective">Use a loop to call <code>attack()</code> 3 times.</div>
        <div class="dd-ss-row" style="margin-top: 6px;">
          <span class="dd-ss-btn dd-ss-btn--gold dd-ss-btn--sm">RUN CODE</span>
          <span class="dd-ss-btn dd-ss-btn--sm">RESET</span>
          <span class="dd-ss-btn dd-ss-btn--sm">HINT</span>
        </div>
      </div>
    `,
  },
  {
    id: 'actions-skills',
    badge: 'STEP 7 OF 9 · ACTIONS & SKILLS',
    title: 'Combat Actions & Active Skills',
    body: 'Passing the challenge triggers your programmed move — Attacking, Defending (cuts incoming damage), or Healing HP. You can also select an Active Skill before pressing Run Code!',
    tip: 'Check "Allowed functions" above the editor to see which commands are unlocked for that turn.',
    actionHint: 'Click "Next Step ->" to see Victory Rewards & Equipment.',
    previewHtml: `
      <div class="dd-ss-frame">
        <div class="dd-ss-topbar"><span>COMBAT ACTIONS &amp; SKILLS</span><span class="dd-ss-tag dd-ss-tag--purple">50 / 50 ENERGY</span></div>
        <div class="dd-ss-row">
          <span class="dd-ss-chip dd-ss-chip--crimson">attack()</span>
          <span class="dd-ss-chip dd-ss-chip--purple">defend()</span>
          <span class="dd-ss-chip dd-ss-chip--emerald">heal()</span>
          <span class="dd-ss-chip dd-ss-chip--gold">Power Strike</span>
        </div>
      </div>
    `,
  },
  {
    id: 'rewards-loot',
    badge: 'STEP 8 OF 9 · REWARDS & GEAR',
    title: 'Claim Rewards & Build Your Character',
    body: 'Defeating a monster opens Victory Rewards! Pick ONE of 3 randomized rewards: Gold, passive Relics, Weapons, Armour, Accessories, or Potions.',
    tip: 'Open Inventory between fights to equip gear across 7 slots and drink healing potions before Bosses.',
    actionHint: 'Click "Next Step ->" for the final step: Progression & Saving.',
    previewHtml: `
      <div class="dd-ss-frame">
        <div class="dd-ss-topbar"><span>VICTORY REWARDS</span><span class="dd-ss-tag dd-ss-tag--gold">PICK 1 OF 3</span></div>
        <div class="dd-ss-rewards">
          <div class="dd-ss-rcard"><strong>+35 Gold</strong><small>Common</small></div>
          <div class="dd-ss-rcard dd-ss-rcard--rare"><strong>Iron Sigil</strong><small>Rare Relic</small></div>
          <div class="dd-ss-rcard dd-ss-rcard--epic"><strong>Arcane Blade</strong><small>Epic Weapon</small></div>
        </div>
      </div>
    `,
  },
  {
    id: 'progression-save',
    badge: 'STEP 9 OF 9 · PROGRESSION & SAVE',
    title: 'Permanent Progression, Saves & Codex',
    body: 'Even after defeat, you keep permanent Player XP, Level-Ups, Skill Points, and Codex Shards! Your progress auto-saves across 3 Save Slots, and every discovery unlocks in the Codex.',
    tip: 'You are ready! Click "Finish Tutorial", then press Start Run to enter Floor 1.',
    actionHint: 'Every Error Has a Source. Every Source Has a Solution!',
    previewHtml: `
      <div class="dd-ss-frame">
        <div class="dd-ss-topbar"><span>PERMANENT PROFILE</span><span class="dd-ss-tag dd-ss-tag--emerald">AUTO-SAVED</span></div>
        <div class="dd-ss-row">
          <span class="dd-ss-chip dd-ss-chip--gold">Lv. &amp; XP</span>
          <span class="dd-ss-chip dd-ss-chip--purple">Codex Shards</span>
          <span class="dd-ss-chip dd-ss-chip--emerald">3 Save Slots</span>
        </div>
      </div>
    `,
  },
]);

export const CONTEXTUAL_HINTS = Object.freeze({
  'first-dungeon': {
    id: 'first-dungeon',
    title: 'Dungeon Tip — Floor Progression',
    text: 'Each floor holds a monster or special event. Click the Encounter button to fight or explore, and use "Save Checkpoint" anytime if you want to continue later.',
  },
  'first-combat-apprentice': {
    id: 'first-combat-apprentice',
    title: 'Apprentice Mode Tip — Visual Blocks',
    text: '1) Read the Challenge Objective -> 2) Pick a color category & tap/drag blocks to snap them -> 3) Click RUN CODE to strike the monster!',
  },
  'first-combat-veteran': {
    id: 'first-combat-veteran',
    title: 'Veteran Mode Tip — Python Editor',
    text: 'Read the Challenge Objective & Allowed Functions, write Python-style code in the editor, and click RUN CODE. Use +Indent / -Outdent or Tab for blocks.',
  },
  'first-code-fail': {
    id: 'first-code-fail',
    title: 'Combat Tip — Debugging Failed Code',
    text: 'Wrong code triggers a monster counter-attack! Read the red Error Feedback below the editor or press HINT to spot what went wrong, then fix and re-run.',
  },
  'first-reward': {
    id: 'first-reward',
    title: 'Reward Tip — Pick 1 of 3',
    text: 'Victory! Compare the 3 reward cards carefully — Relics give permanent passive buffs for this entire run, while Weapons and Armour boost your combat stats.',
  },
  'first-boss': {
    id: 'first-boss',
    title: 'Boss Warning — Multi-Phase Enemy',
    text: 'Bosses shift phases at low HP and unleash special abilities. Watch the Enemy Intent indicator, defend heavy strikes, and use potions or skills when needed!',
  },
  'first-special-event': {
    id: 'first-special-event',
    title: 'Special Chamber Tip',
    text: 'Special Dungeon Events offer unique choices with clear costs and rewards. Read each option carefully before deciding.',
  },
  'first-inventory': {
    id: 'first-inventory',
    title: 'Inventory & Equipment Tip',
    text: 'Select any weapon, armour, or accessory to compare stat changes before equipping it. Consumables can restore HP or boost stats before battle.',
  },
});
