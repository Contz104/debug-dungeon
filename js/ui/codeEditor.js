/**
 * DEBUG DUNGEON — VS Code-Inspired Syntax-Highlighted Code Editor (Zero Dependencies)
 * Features: Live line numbers, active line highlight, Python syntax highlighting,
 * rainbow bracket pair colorization, auto-indent after ":", Tab -> 4 spaces, and Ln/Col readout.
 */

const PYTHON_KEYWORDS = new Set([
  'if', 'elif', 'else', 'for', 'in', 'while', 'def', 'return',
  'and', 'or', 'not', 'break', 'continue', 'pass',
]);

const PYTHON_CONSTANTS = new Set(['True', 'False', 'None']);

const GAME_AND_BUILTINS = new Set([
  'attack', 'defend', 'heal', 'get_enemy_hp', 'get_player_hp', 'print',
  'range', 'len', 'abs', 'min', 'max', 'sum', 'int', 'str', 'bool', 'sorted',
]);

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Formats challenge instruction text by turning `inline code` spans into styled <code> chips safely.
 */
export function formatInlineCodeHtml(text) {
  const escaped = escapeHtml(text || '');
  return escaped.replace(/`([^`]+)`/g, '<code class="dd-inline-code">$1</code>');
}

/**
 * Pure Python syntax highlighter with VS Code-style token colors and rainbow bracket pairs.
 */
export function highlightPythonCode(source) {
  const text = String(source ?? '').replace(/\r\n?/g, '\n');
  let html = '';
  let i = 0;
  let bracketDepth = 0;

  while (i < text.length) {
    const ch = text[i];

    // Comment (# to end of line)
    if (ch === '#') {
      let end = text.indexOf('\n', i);
      if (end === -1) end = text.length;
      html += `<span class="dd-tok-comment">${escapeHtml(text.slice(i, end))}</span>`;
      i = end;
      continue;
    }

    // String literals ('...' or "...")
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      while (j < text.length && text[j] !== '\n') {
        if (text[j] === '\\' && j + 1 < text.length) {
          j += 2;
          continue;
        }
        if (text[j] === quote) {
          j += 1;
          break;
        }
        j += 1;
      }
      html += `<span class="dd-tok-string">${escapeHtml(text.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_]/.test(text[i - 1]))) {
      let j = i;
      let hasDot = false;
      while (j < text.length && (/[0-9]/.test(text[j]) || (!hasDot && text[j] === '.'))) {
        if (text[j] === '.') hasDot = true;
        j += 1;
      }
      html += `<span class="dd-tok-number">${escapeHtml(text.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    // Identifiers, keywords, constants, functions
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < text.length && /[A-Za-z0-9_]/.test(text[j])) {
        j += 1;
      }
      const word = text.slice(i, j);
      const nextNonSpace = text.slice(j).match(/^\s*\(/);

      if (PYTHON_KEYWORDS.has(word)) {
        html += `<span class="dd-tok-keyword">${escapeHtml(word)}</span>`;
      } else if (PYTHON_CONSTANTS.has(word)) {
        html += `<span class="dd-tok-const">${escapeHtml(word)}</span>`;
      } else if (GAME_AND_BUILTINS.has(word)) {
        html += `<span class="dd-tok-func">${escapeHtml(word)}</span>`;
      } else if (nextNonSpace) {
        html += `<span class="dd-tok-func">${escapeHtml(word)}</span>`;
      } else {
        html += `<span class="dd-tok-ident">${escapeHtml(word)}</span>`;
      }
      i = j;
      continue;
    }

    // Rainbow bracket pairs (VS Code Gold -> Orchid -> Cyan)
    if (ch === '(' || ch === '[') {
      const colorIdx = bracketDepth % 3;
      bracketDepth += 1;
      html += `<span class="dd-tok-br-${colorIdx}">${escapeHtml(ch)}</span>`;
      i += 1;
      continue;
    }
    if (ch === ')' || ch === ']') {
      bracketDepth = Math.max(0, bracketDepth - 1);
      const colorIdx = bracketDepth % 3;
      html += `<span class="dd-tok-br-${colorIdx}">${escapeHtml(ch)}</span>`;
      i += 1;
      continue;
    }

    // Operators
    if ('+-*/%=<>!:,.'.includes(ch)) {
      html += `<span class="dd-tok-op">${escapeHtml(ch)}</span>`;
      i += 1;
      continue;
    }

    html += escapeHtml(ch);
    i += 1;
  }

  // Ensure trailing newline renders an empty visual line matching textarea height
  if (text.endsWith('\n') || text.length === 0) {
    html += '\n';
  }

  return html;
}

/**
 * Pure indentation helpers for Veteran Code Editor toolbar & keyboard controls.
 */
export function indentCodeSelection(value, selectionStart = 0, selectionEnd = 0, spaces = 4) {
  const text = String(value ?? '');
  const pad = ' '.repeat(spaces);
  const lineStart = text.lastIndexOf('\n', Math.max(0, selectionStart - 1)) + 1;
  const lineEndIdx = text.indexOf('\n', selectionEnd);
  const blockEnd = lineEndIdx === -1 ? text.length : lineEndIdx;
  const segment = text.slice(lineStart, blockEnd);
  const indented = segment
    .split('\n')
    .map((line) => `${pad}${line}`)
    .join('\n');
  const linesAffected = segment.split('\n').length;
  return {
    value: `${text.slice(0, lineStart)}${indented}${text.slice(blockEnd)}`,
    selectionStart: selectionStart + spaces,
    selectionEnd: selectionEnd + spaces * linesAffected,
  };
}

export function outdentCodeSelection(value, selectionStart = 0, selectionEnd = 0, spaces = 4) {
  const text = String(value ?? '');
  const lineStart = text.lastIndexOf('\n', Math.max(0, selectionStart - 1)) + 1;
  const lineEndIdx = text.indexOf('\n', selectionEnd);
  const blockEnd = lineEndIdx === -1 ? text.length : lineEndIdx;
  const segment = text.slice(lineStart, blockEnd);
  let removedTotal = 0;
  let removedFirst = 0;
  const outdented = segment
    .split('\n')
    .map((line, idx) => {
      const m = line.match(new RegExp(`^ {1,${spaces}}`));
      const cut = m ? m[0].length : 0;
      if (idx === 0) removedFirst = cut;
      removedTotal += cut;
      return line.slice(cut);
    })
    .join('\n');
  return {
    value: `${text.slice(0, lineStart)}${outdented}${text.slice(blockEnd)}`,
    selectionStart: Math.max(lineStart, selectionStart - removedFirst),
    selectionEnd: Math.max(lineStart, selectionEnd - removedTotal),
  };
}

/**
 * Enhances an existing <textarea> inside a .dd-code-editor shell with synced
 * line numbers, syntax highlighting, error line highlighting, Tab->4 spaces,
 * auto-indent, and programmatic Indent/Outdent/Clear controls.
 */
export function attachCodeEditor({
  textarea,
  gutterEl,
  highlightEl,
  cursorEl = null,
}) {
  if (!textarea || !gutterEl || !highlightEl) return null;
  let errorLine = null;

  const getCursorPosition = () => {
    const pos = textarea.selectionStart || 0;
    const before = textarea.value.slice(0, pos);
    const lines = before.split('\n');
    return {
      line: lines.length,
      col: lines[lines.length - 1].length + 1,
    };
  };

  const render = () => {
    const value = textarea.value;
    const lineCount = Math.max(1, value.split('\n').length);
    const cursor = getCursorPosition();

    // Update highlighted code layer
    highlightEl.innerHTML = highlightPythonCode(value);

    // Update line number gutter with active line & error line highlights
    let gutterHtml = '';
    for (let ln = 1; ln <= lineCount; ln += 1) {
      const classes = ['dd-ce-ln'];
      if (ln === cursor.line) classes.push('dd-ce-ln--active');
      if (errorLine && ln === errorLine) classes.push('dd-ce-ln--error');
      gutterHtml += `<span class="${classes.join(' ')}">${ln}</span>`;
    }
    gutterEl.innerHTML = gutterHtml;

    if (cursorEl) {
      cursorEl.textContent = errorLine
        ? `Ln ${cursor.line}, Col ${cursor.col} · Error on Ln ${errorLine}`
        : `Ln ${cursor.line}, Col ${cursor.col}`;
    }

    syncScroll();
  };

  const syncScroll = () => {
    highlightEl.scrollTop = textarea.scrollTop;
    highlightEl.scrollLeft = textarea.scrollLeft;
    gutterEl.scrollTop = textarea.scrollTop;
  };

  const applyIndent = () => {
    const res = indentCodeSelection(textarea.value, textarea.selectionStart, textarea.selectionEnd, 4);
    textarea.value = res.value;
    textarea.selectionStart = res.selectionStart;
    textarea.selectionEnd = res.selectionEnd;
    errorLine = null;
    render();
  };

  const applyOutdent = () => {
    const res = outdentCodeSelection(textarea.value, textarea.selectionStart, textarea.selectionEnd, 4);
    textarea.value = res.value;
    textarea.selectionStart = res.selectionStart;
    textarea.selectionEnd = res.selectionEnd;
    errorLine = null;
    render();
  };

  textarea.addEventListener('input', () => {
    errorLine = null;
    render();
  });
  textarea.addEventListener('scroll', syncScroll);
  textarea.addEventListener('click', render);
  textarea.addEventListener('keyup', render);
  textarea.addEventListener('focus', render);

  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) {
        applyOutdent();
      } else {
        applyIndent();
      }
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const before = textarea.value.slice(0, start);
      const after = textarea.value.slice(end);
      const currentLine = before.split('\n').pop() || '';
      const baseIndent = (currentLine.match(/^[ \t]*/) || [''])[0];
      const extraIndent = currentLine.trim().endsWith(':') ? '    ' : '';
      const insertion = `\n${baseIndent}${extraIndent}`;
      textarea.value = `${before}${insertion}${after}`;
      textarea.selectionStart = textarea.selectionEnd = start + insertion.length;
      errorLine = null;
      render();
    }
  });

  render();

  return {
    refresh: render,
    setValue(nextCode) {
      textarea.value = String(nextCode ?? '');
      errorLine = null;
      render();
    },
    getValue() {
      return textarea.value;
    },
    clear() {
      textarea.value = '';
      errorLine = null;
      render();
    },
    indent: applyIndent,
    outdent: applyOutdent,
    setErrorLine(ln) {
      errorLine = Number.isFinite(Number(ln)) && Number(ln) >= 1 ? Math.floor(Number(ln)) : null;
      render();
    },
    clearErrorLine() {
      errorLine = null;
      render();
    },
    setReadOnly(flag) {
      textarea.readOnly = Boolean(flag);
    },
  };
}
