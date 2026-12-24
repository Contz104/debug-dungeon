/**
 * DEBUG DUNGEON — Internal Challenge Testing Interface Controller (Phase 04)
 */

import {
  loadChallengeDatabase,
  ChallengeManager,
  runChallenge,
} from '../../js/coding-engine/index.js';
import { attachCodeEditor, formatInlineCodeHtml } from '../../js/ui/codeEditor.js';

const manager = new ChallengeManager();
let codeEditor = null;

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function populateFilters() {
  const conceptSel = document.getElementById('ct-filter-concept');
  const diffSel = document.getElementById('ct-filter-difficulty');

  if (conceptSel) {
    conceptSel.innerHTML =
      `<option value="all">All Concepts</option>` +
      manager.getConcepts().map((c) => `<option value="${c}">${c}</option>`).join('');
  }
  if (diffSel) {
    diffSel.innerHTML =
      `<option value="all">All Difficulties</option>` +
      manager.getDifficulties().map((d) => `<option value="${d}">${d}</option>`).join('');
  }
}

function renderChallengeList() {
  const concept = document.getElementById('ct-filter-concept')?.value || 'all';
  const difficulty = document.getElementById('ct-filter-difficulty')?.value || 'all';
  const list = manager.filter({ concept, difficulty });
  const select = document.getElementById('ct-challenge-select');
  if (!select) return;

  const currentId = manager.getSelected()?.id;
  select.innerHTML = list
    .map((ch) => `<option value="${ch.id}" ${ch.id === currentId ? 'selected' : ''}>[${ch.difficulty}] ${ch.name} (${ch.concept})</option>`)
    .join('');

  if (list.length > 0 && !list.some((c) => c.id === currentId)) {
    manager.select(list[0].id);
  }
  renderSelectedChallenge();
}

function renderSelectedChallenge() {
  const ch = manager.getSelected();
  if (!ch) return;

  setText('ct-ch-name', ch.name);
  setText('ct-ch-concept', ch.concept.toUpperCase());
  setText('ct-diff-badge', ch.difficulty.toUpperCase());
  setText('ct-ch-desc', ch.description);
  const instrEl = document.getElementById('ct-ch-instructions');
  if (instrEl) instrEl.innerHTML = formatInlineCodeHtml(ch.instructions);
  setText('ct-ch-id', ch.id);
  setText('ct-ch-allowed', ch.allowedOperations.join(', ') || 'None');
  setText('ct-ch-actions', ch.requiredGameActions.join(', ') || 'None');
  setText('ct-ch-hint', `Hint: ${ch.hint}`);

  document.getElementById('ct-ch-hint')?.classList.add('hidden');
  if (codeEditor) {
    codeEditor.setValue(ch.starterCode);
  } else {
    const editor = document.getElementById('ct-code-input');
    if (editor) editor.value = ch.starterCode;
  }

  clearResultDisplay();
}

function clearResultDisplay() {
  const badge = document.getElementById('ct-result-badge');
  if (badge) {
    badge.className = 'pixel-badge';
    badge.textContent = 'READY';
  }
  document.getElementById('ct-error-box')?.classList.add('hidden');
  const casesEl = document.getElementById('ct-test-results');
  if (casesEl) casesEl.innerHTML = '';
  setText('ct-console-output', '// Click "Run & Validate" to execute.');
  setText('ct-actions-output', '[]');
}

function executeCurrentCode() {
  const ch = manager.getSelected();
  const code = document.getElementById('ct-code-input')?.value ?? '';
  if (!ch) return;

  const result = runChallenge({
    challenge: ch,
    codingMode: 'veteran',
    code,
  });

  const badge = document.getElementById('ct-result-badge');
  if (badge) {
    badge.className = result.success
      ? 'pixel-badge pixel-badge--emerald'
      : 'pixel-badge pixel-badge--crimson';
    badge.textContent = `${result.validationStatus.toUpperCase()} (${result.passed}/${result.total})`;
  }

  const errBox = document.getElementById('ct-error-box');
  if (errBox) {
    if (result.errors.length > 0) {
      const first = result.errors[0];
      const loc = first.location ? ` (Line ${first.location.line}, Col ${first.location.column})` : '';
      errBox.innerHTML = `
        <strong>[${first.category}]${loc}</strong><br />
        ${first.explanation}<br />
        <span class="text-gold">Hint: ${first.hint}</span>
      `;
      errBox.classList.remove('hidden');
    } else {
      errBox.classList.add('hidden');
    }
  }

  const casesEl = document.getElementById('ct-test-results');
  if (casesEl) {
    casesEl.innerHTML = '';
    for (const tc of result.testResults) {
      const row = document.createElement('div');
      row.className = `ct-case ${tc.passed ? 'ct-case--pass' : 'ct-case--fail'}`;
      row.textContent = `${tc.passed ? 'PASS' : 'FAIL'} · ${tc.label}${tc.error ? ` — ${tc.error.explanation}` : ''}`;
      casesEl.appendChild(row);
    }
  }

  setText(
    'ct-console-output',
    result.executionResults.outputs.length
      ? result.executionResults.outputs.join('\n')
      : `(no printed output · ${result.executionResults.instructionsUsed} ops)`
  );
  setText('ct-actions-output', JSON.stringify(result.generatedGameActions, null, 2));
}

async function init() {
  codeEditor = attachCodeEditor({
    textarea: document.getElementById('ct-code-input'),
    gutterEl: document.getElementById('ct-code-gutter'),
    highlightEl: document.getElementById('ct-code-highlight'),
    cursorEl: document.getElementById('ct-code-cursor'),
  });

  try {
    const challenges = await loadChallengeDatabase({ baseUrl: '../../data/challenges' });
    manager.setChallenges(challenges);
    setText('ct-count-badge', `${manager.getCount()} CHALLENGES`);
    populateFilters();
    renderChallengeList();
  } catch (err) {
    setText('ct-count-badge', 'LOAD ERROR');
    setText('ct-console-output', `Failed to load challenges: ${err.message}`);
    return;
  }

  document.getElementById('ct-filter-concept')?.addEventListener('change', renderChallengeList);
  document.getElementById('ct-filter-difficulty')?.addEventListener('change', renderChallengeList);
  document.getElementById('ct-challenge-select')?.addEventListener('change', (e) => {
    manager.select(e.target.value);
    renderSelectedChallenge();
  });

  document.getElementById('ct-btn-run')?.addEventListener('click', executeCurrentCode);
  document.getElementById('ct-btn-reset')?.addEventListener('click', renderSelectedChallenge);
  document.getElementById('ct-btn-load-solution')?.addEventListener('click', () => {
    const ch = manager.getSelected();
    if (ch) {
      if (codeEditor) codeEditor.setValue(ch.solutionReference);
      else {
        const editor = document.getElementById('ct-code-input');
        if (editor) editor.value = ch.solutionReference;
      }
    }
  });
  document.getElementById('ct-btn-hint')?.addEventListener('click', () => {
    document.getElementById('ct-ch-hint')?.classList.toggle('hidden');
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}
