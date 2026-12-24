/**
 * DEBUG DUNGEON — Restricted Python-Style Lexer & Recursive-Descent Parser (Phase 04)
 * Compiles restricted Python-like source code into the canonical Shared Program Representation (AST).
 * Uses a custom hand-written tokenizer & parser (no dynamic JS execution). Explicitly rejects forbidden Python constructs.
 */

import { CodingEngineError, ERROR_CATEGORIES } from './error-handler.js';
import { NODE_TYPES, createProgram } from './shared-program.js';

const KEYWORDS = new Set([
  'if', 'elif', 'else', 'for', 'in', 'while', 'def', 'return',
  'and', 'or', 'not', 'True', 'False', 'None', 'break', 'continue', 'pass',
]);

const FORBIDDEN_KEYWORDS = new Set([
  'import', 'from', 'class', 'lambda', 'global', 'nonlocal',
  'with', 'try', 'except', 'finally', 'raise', 'del', 'yield',
  'async', 'await', 'assert', 'exec', 'eval', 'open', '__import__',
]);

const TWO_CHAR_OPS = new Set(['==', '!=', '<=', '>=', '//', '**', '+=', '-=', '*=', '/=']);
const SINGLE_CHAR_TOKENS = new Set(['+', '-', '*', '/', '%', '<', '>', '=', '(', ')', '[', ']', ',', ':', '.']);

export function tokenizePython(source) {
  if (typeof source !== 'string') {
    throw new CodingEngineError({
      category: ERROR_CATEGORIES.SYNTAX,
      message: 'Source code must be a string.',
      line: 1,
      column: 1,
    });
  }

  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const tokens = [];
  const indentStack = [0];
  let bracketDepth = 0;

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
    const lineNum = lineIdx + 1;
    const rawLine = lines[lineIdx];

    // Skip blank or comment-only lines when outside brackets
    const trimmed = rawLine.trim();
    if (trimmed === '' || trimmed.startsWith('#')) {
      continue;
    }

    // Indentation handling (only at top-level bracket depth 0)
    let pos = 0;
    let indent = 0;
    while (pos < rawLine.length && (rawLine[pos] === ' ' || rawLine[pos] === '\t')) {
      indent += rawLine[pos] === '\t' ? 4 : 1;
      pos += 1;
    }

    if (bracketDepth === 0) {
      const currentIndent = indentStack[indentStack.length - 1];
      if (indent > currentIndent) {
        indentStack.push(indent);
        tokens.push({ type: 'INDENT', value: indent, line: lineNum, column: 1 });
      } else if (indent < currentIndent) {
        while (indentStack.length > 1 && indent < indentStack[indentStack.length - 1]) {
          indentStack.pop();
          tokens.push({ type: 'DEDENT', value: indent, line: lineNum, column: 1 });
        }
        if (indent !== indentStack[indentStack.length - 1]) {
          throw new CodingEngineError({
            category: ERROR_CATEGORIES.SYNTAX,
            message: `Inconsistent indentation on line ${lineNum}.`,
            line: lineNum,
            column: 1,
            hint: 'Use consistent 4-space indentation for blocks inside if, for, while, and def.',
          });
        }
      }
    }

    // Tokenize line characters
    while (pos < rawLine.length) {
      const ch = rawLine[pos];
      const col = pos + 1;

      if (ch === ' ' || ch === '\t') {
        pos += 1;
        continue;
      }

      if (ch === '#') {
        break; // Rest of line is comment
      }

      // String literal ('...' or "...")
      if (ch === '"' || ch === "'") {
        const quote = ch;
        pos += 1;
        let strVal = '';
        let closed = false;
        while (pos < rawLine.length) {
          const c = rawLine[pos];
          if (c === '\\' && pos + 1 < rawLine.length) {
            const next = rawLine[pos + 1];
            if (next === 'n') strVal += '\n';
            else if (next === 't') strVal += '\t';
            else strVal += next;
            pos += 2;
            continue;
          }
          if (c === quote) {
            closed = true;
            pos += 1;
            break;
          }
          strVal += c;
          pos += 1;
        }
        if (!closed) {
          throw new CodingEngineError({
            category: ERROR_CATEGORIES.SYNTAX,
            message: `Unterminated string literal on line ${lineNum}.`,
            line: lineNum,
            column: col,
            hint: `Add a matching closing quote (${quote}) at the end of your string.`,
          });
        }
        tokens.push({ type: 'STRING', value: strVal, line: lineNum, column: col });
        continue;
      }

      // Number literal (integer or float)
      if (/[0-9]/.test(ch)) {
        let start = pos;
        let hasDot = false;
        while (pos < rawLine.length && (/[0-9]/.test(rawLine[pos]) || (!hasDot && rawLine[pos] === '.'))) {
          if (rawLine[pos] === '.') hasDot = true;
          pos += 1;
        }
        const rawNum = rawLine.slice(start, pos);
        tokens.push({ type: 'NUMBER', value: Number(rawNum), line: lineNum, column: col });
        continue;
      }

      // Identifier or keyword
      if (/[A-Za-z_]/.test(ch)) {
        let start = pos;
        while (pos < rawLine.length && /[A-Za-z0-9_]/.test(rawLine[pos])) {
          pos += 1;
        }
        const word = rawLine.slice(start, pos);

        if (word.startsWith('__') || FORBIDDEN_KEYWORDS.has(word)) {
          throw new CodingEngineError({
            category: ERROR_CATEGORIES.INVALID_OPERATION,
            message: `"${word}" is not allowed in DEBUG DUNGEON's safe coding sandbox.`,
            line: lineNum,
            column: col,
            hint: 'Use only basic Python syntax and approved challenge functions.',
          });
        }

        if (KEYWORDS.has(word)) {
          tokens.push({ type: 'KEYWORD', value: word, line: lineNum, column: col });
        } else {
          tokens.push({ type: 'IDENT', value: word, line: lineNum, column: col });
        }
        continue;
      }

      // Two-character operators
      const two = rawLine.slice(pos, pos + 2);
      if (TWO_CHAR_OPS.has(two)) {
        tokens.push({ type: 'OP', value: two, line: lineNum, column: col });
        pos += 2;
        continue;
      }

      // Single-character operators & punctuation
      if (SINGLE_CHAR_TOKENS.has(ch)) {
        if (ch === '(' || ch === '[') bracketDepth += 1;
        if (ch === ')' || ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
        tokens.push({ type: 'OP', value: ch, line: lineNum, column: col });
        pos += 1;
        continue;
      }

      throw new CodingEngineError({
        category: ERROR_CATEGORIES.SYNTAX,
        message: `Unexpected character "${ch}" on line ${lineNum}, column ${col}.`,
        line: lineNum,
        column: col,
        hint: 'Check for stray punctuation or unsupported symbols.',
      });
    }

    if (bracketDepth === 0) {
      tokens.push({ type: 'NEWLINE', value: '\n', line: lineNum, column: rawLine.length + 1 });
    }
  }

  while (indentStack.length > 1) {
    indentStack.pop();
    tokens.push({ type: 'DEDENT', value: 0, line: lines.length, column: 1 });
  }
  tokens.push({ type: 'EOF', value: null, line: lines.length, column: 1 });
  return tokens;
}

class PythonParser {
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
  }

  peek(offset = 0) {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }

  advance() {
    const tok = this.peek();
    if (this.pos < this.tokens.length - 1) this.pos += 1;
    return tok;
  }

  match(type, value = null) {
    const tok = this.peek();
    if (tok.type !== type) return false;
    if (value !== null && tok.value !== value) return false;
    this.advance();
    return true;
  }

  expect(type, value = null, hint = null) {
    const tok = this.peek();
    if (tok.type !== type || (value !== null && tok.value !== value)) {
      const expectedText = value !== null ? `"${value}"` : type;
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.SYNTAX,
        message: `Expected ${expectedText} on line ${tok.line}, found ${tok.value ?? tok.type}.`,
        line: tok.line,
        column: tok.column,
        hint: hint || `Check syntax near line ${tok.line}.`,
      });
    }
    return this.advance();
  }

  parseProgram() {
    const body = [];
    while (this.peek().type !== 'EOF') {
      if (this.match('NEWLINE')) continue;
      body.push(this.parseStatement());
    }
    return createProgram(body, 'veteran');
  }

  parseBlock() {
    this.expect('OP', ':', 'Missing ":" at the end of a block header (if, elif, else, for, while, def).');
    this.expect('NEWLINE', null, 'Place block statements on an indented new line after ":".');
    this.expect('INDENT', null, 'Indent the statements inside this block (e.g. 4 spaces).');

    const stmts = [];
    while (this.peek().type !== 'DEDENT' && this.peek().type !== 'EOF') {
      if (this.match('NEWLINE')) continue;
      stmts.push(this.parseStatement());
    }
    this.expect('DEDENT');
    if (stmts.length === 0) {
      const tok = this.peek();
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.SYNTAX,
        message: `Empty block near line ${tok.line}.`,
        line: tok.line,
        column: tok.column,
        hint: 'Add at least one statement or "pass" inside every indented block.',
      });
    }
    return stmts;
  }

  parseStatement() {
    const tok = this.peek();

    if (tok.type === 'KEYWORD') {
      switch (tok.value) {
        case 'if':
          return this.parseIf();
        case 'for':
          return this.parseFor();
        case 'while':
          return this.parseWhile();
        case 'def':
          return this.parseFunctionDef();
        case 'return': {
          this.advance();
          let value = null;
          if (this.peek().type !== 'NEWLINE' && this.peek().type !== 'EOF' && this.peek().type !== 'DEDENT') {
            value = this.parseExpression();
          }
          this.consumeStatementEnd();
          return { type: NODE_TYPES.RETURN, value, line: tok.line };
        }
        case 'break':
          this.advance();
          this.consumeStatementEnd();
          return { type: NODE_TYPES.BREAK, line: tok.line };
        case 'continue':
          this.advance();
          this.consumeStatementEnd();
          return { type: NODE_TYPES.CONTINUE, line: tok.line };
        case 'pass':
          this.advance();
          this.consumeStatementEnd();
          return { type: NODE_TYPES.PASS, line: tok.line };
        default:
          break;
      }
    }

    // Assignment or Expression Statement
    const expr = this.parseExpression();
    const next = this.peek();

    if (next.type === 'OP' && next.value === '=') {
      this.advance();
      const value = this.parseExpression();
      this.consumeStatementEnd();

      if (expr.type === NODE_TYPES.IDENTIFIER) {
        return { type: NODE_TYPES.ASSIGN, target: expr.name, value, line: tok.line };
      }
      if (expr.type === NODE_TYPES.INDEX_ACCESS) {
        return {
          type: NODE_TYPES.INDEX_ASSIGN,
          object: expr.object,
          index: expr.index,
          value,
          line: tok.line,
        };
      }
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.SYNTAX,
        message: `Invalid assignment target on line ${tok.line}.`,
        line: tok.line,
        column: tok.column,
        hint: 'Assign values to a variable name (e.g. score = 10) or list index (e.g. items[0] = 5).',
      });
    }

    if (next.type === 'OP' && ['+=', '-=', '*=', '/='].includes(next.value)) {
      const op = this.advance().value;
      if (expr.type !== NODE_TYPES.IDENTIFIER) {
        throw new CodingEngineError({
          category: ERROR_CATEGORIES.SYNTAX,
          message: `Augmented assignment "${op}" requires a variable name on line ${tok.line}.`,
          line: tok.line,
          column: tok.column,
        });
      }
      const value = this.parseExpression();
      this.consumeStatementEnd();
      return {
        type: NODE_TYPES.AUG_ASSIGN,
        target: expr.name,
        operator: op[0],
        value,
        line: tok.line,
      };
    }

    this.consumeStatementEnd();
    return { type: NODE_TYPES.EXPR_STMT, expression: expr, line: tok.line };
  }

  consumeStatementEnd() {
    const tok = this.peek();
    if (tok.type === 'NEWLINE') {
      this.advance();
      return;
    }
    if (tok.type === 'EOF' || tok.type === 'DEDENT') {
      return;
    }
    throw new CodingEngineError({
      category: ERROR_CATEGORIES.SYNTAX,
      message: `Unexpected token "${tok.value}" on line ${tok.line}.`,
      line: tok.line,
      column: tok.column,
      hint: 'Put each statement on its own line and verify parentheses and operators.',
    });
  }

  parseIf() {
    const startTok = this.expect('KEYWORD', 'if');
    const branches = [];
    const test = this.parseExpression();
    const body = this.parseBlock();
    branches.push({ test, body, line: startTok.line });

    while (this.peek().type === 'KEYWORD' && this.peek().value === 'elif') {
      const elifTok = this.advance();
      const elifTest = this.parseExpression();
      const elifBody = this.parseBlock();
      branches.push({ test: elifTest, body: elifBody, line: elifTok.line });
    }

    let elseBody = [];
    if (this.peek().type === 'KEYWORD' && this.peek().value === 'else') {
      this.advance();
      elseBody = this.parseBlock();
    }

    return { type: NODE_TYPES.IF, branches, elseBody, line: startTok.line };
  }

  parseFor() {
    const startTok = this.expect('KEYWORD', 'for');
    const targetTok = this.expect('IDENT', null, 'Specify a loop variable after "for" (e.g. for i in range(3):).');
    this.expect('KEYWORD', 'in', 'Use "in" after the loop variable (e.g. for i in range(3):).');
    const iterable = this.parseExpression();
    const body = this.parseBlock();
    return { type: NODE_TYPES.FOR, target: targetTok.value, iterable, body, line: startTok.line };
  }

  parseWhile() {
    const startTok = this.expect('KEYWORD', 'while');
    const test = this.parseExpression();
    const body = this.parseBlock();
    return { type: NODE_TYPES.WHILE, test, body, line: startTok.line };
  }

  parseFunctionDef() {
    const startTok = this.expect('KEYWORD', 'def');
    const nameTok = this.expect('IDENT', null, 'Provide a function name after "def".');
    this.expect('OP', '(');
    const params = [];
    if (!(this.peek().type === 'OP' && this.peek().value === ')')) {
      do {
        const paramTok = this.expect('IDENT', null, 'Function parameters must be valid variable names.');
        params.push(paramTok.value);
      } while (this.match('OP', ','));
    }
    this.expect('OP', ')');
    const body = this.parseBlock();
    return { type: NODE_TYPES.FUNCTION_DEF, name: nameTok.value, params, body, line: startTok.line };
  }

  // ---------- EXPRESSIONS (PRECEDENCE CLIMBING) ----------

  parseExpression() {
    return this.parseOr();
  }

  parseOr() {
    let left = this.parseAnd();
    while (this.peek().type === 'KEYWORD' && this.peek().value === 'or') {
      const op = this.advance();
      const right = this.parseAnd();
      left = { type: NODE_TYPES.LOGICAL_OP, operator: 'or', left, right, line: op.line };
    }
    return left;
  }

  parseAnd() {
    let left = this.parseNot();
    while (this.peek().type === 'KEYWORD' && this.peek().value === 'and') {
      const op = this.advance();
      const right = this.parseNot();
      left = { type: NODE_TYPES.LOGICAL_OP, operator: 'and', left, right, line: op.line };
    }
    return left;
  }

  parseNot() {
    if (this.peek().type === 'KEYWORD' && this.peek().value === 'not') {
      const op = this.advance();
      return { type: NODE_TYPES.UNARY_OP, operator: 'not', operand: this.parseNot(), line: op.line };
    }
    return this.parseComparison();
  }

  parseComparison() {
    let left = this.parseAdditive();
    while (true) {
      const tok = this.peek();
      if (tok.type === 'OP' && ['==', '!=', '<', '<=', '>', '>='].includes(tok.value)) {
        this.advance();
        const right = this.parseAdditive();
        left = { type: NODE_TYPES.COMPARE_OP, operator: tok.value, left, right, line: tok.line };
        continue;
      }
      if (tok.type === 'KEYWORD' && tok.value === 'in') {
        this.advance();
        const right = this.parseAdditive();
        left = { type: NODE_TYPES.COMPARE_OP, operator: 'in', left, right, line: tok.line };
        continue;
      }
      if (tok.type === 'KEYWORD' && tok.value === 'not' && this.peek(1).type === 'KEYWORD' && this.peek(1).value === 'in') {
        this.advance();
        this.advance();
        const right = this.parseAdditive();
        left = { type: NODE_TYPES.COMPARE_OP, operator: 'not in', left, right, line: tok.line };
        continue;
      }
      break;
    }
    return left;
  }

  parseAdditive() {
    let left = this.parseMultiplicative();
    while (this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.advance();
      const right = this.parseMultiplicative();
      left = { type: NODE_TYPES.BINARY_OP, operator: op.value, left, right, line: op.line };
    }
    return left;
  }

  parseMultiplicative() {
    let left = this.parseUnary();
    while (this.peek().type === 'OP' && ['*', '/', '//', '%'].includes(this.peek().value)) {
      const op = this.advance();
      const right = this.parseUnary();
      left = { type: NODE_TYPES.BINARY_OP, operator: op.value, left, right, line: op.line };
    }
    return left;
  }

  parseUnary() {
    if (this.peek().type === 'OP' && (this.peek().value === '-' || this.peek().value === '+')) {
      const op = this.advance();
      return { type: NODE_TYPES.UNARY_OP, operator: op.value, operand: this.parseUnary(), line: op.line };
    }
    return this.parsePower();
  }

  parsePower() {
    let left = this.parsePostfix();
    if (this.peek().type === 'OP' && this.peek().value === '**') {
      const op = this.advance();
      const right = this.parseUnary();
      left = { type: NODE_TYPES.BINARY_OP, operator: '**', left, right, line: op.line };
    }
    return left;
  }

  parsePostfix() {
    let expr = this.parsePrimary();
    while (true) {
      if (this.match('OP', '(')) {
        if (expr.type !== NODE_TYPES.IDENTIFIER) {
          throw new CodingEngineError({
            category: ERROR_CATEGORIES.INVALID_OPERATION,
            message: `Only named functions can be called (line ${expr.line}).`,
            line: expr.line,
          });
        }
        const args = this.parseArgumentList();
        expr = { type: NODE_TYPES.CALL, callee: expr.name, args, line: expr.line };
        continue;
      }
      if (this.match('OP', '[')) {
        const index = this.parseExpression();
        this.expect('OP', ']');
        expr = { type: NODE_TYPES.INDEX_ACCESS, object: expr, index, line: expr.line };
        continue;
      }
      if (this.match('OP', '.')) {
        const methodTok = this.expect('IDENT', null, 'Expected method name after ".".');
        this.expect('OP', '(', 'Only approved method calls (e.g. .append(), .upper()) are supported.');
        const args = this.parseArgumentList();
        expr = {
          type: NODE_TYPES.METHOD_CALL,
          object: expr,
          method: methodTok.value,
          args,
          line: methodTok.line,
        };
        continue;
      }
      break;
    }
    return expr;
  }

  parseArgumentList() {
    const args = [];
    if (!(this.peek().type === 'OP' && this.peek().value === ')')) {
      do {
        args.push(this.parseExpression());
      } while (this.match('OP', ','));
    }
    this.expect('OP', ')');
    return args;
  }

  parsePrimary() {
    const tok = this.peek();

    if (tok.type === 'NUMBER' || tok.type === 'STRING') {
      this.advance();
      return { type: NODE_TYPES.LITERAL, value: tok.value, line: tok.line };
    }

    if (tok.type === 'KEYWORD') {
      if (tok.value === 'True') {
        this.advance();
        return { type: NODE_TYPES.LITERAL, value: true, line: tok.line };
      }
      if (tok.value === 'False') {
        this.advance();
        return { type: NODE_TYPES.LITERAL, value: false, line: tok.line };
      }
      if (tok.value === 'None') {
        this.advance();
        return { type: NODE_TYPES.LITERAL, value: null, line: tok.line };
      }
    }

    if (tok.type === 'IDENT') {
      this.advance();
      return { type: NODE_TYPES.IDENTIFIER, name: tok.value, line: tok.line };
    }

    if (this.match('OP', '(')) {
      const inner = this.parseExpression();
      this.expect('OP', ')');
      return inner;
    }

    if (this.match('OP', '[')) {
      const elements = [];
      if (!(this.peek().type === 'OP' && this.peek().value === ']')) {
        do {
          elements.push(this.parseExpression());
        } while (this.match('OP', ','));
      }
      this.expect('OP', ']');
      return { type: NODE_TYPES.LIST_LITERAL, elements, line: tok.line };
    }

    throw new CodingEngineError({
      category: ERROR_CATEGORIES.SYNTAX,
      message: `Unexpected token "${tok.value ?? tok.type}" on line ${tok.line}, column ${tok.column}.`,
      line: tok.line,
      column: tok.column,
      hint: 'Check for incomplete expressions or missing operands.',
    });
  }
}

export function parsePythonToSharedProgram(source) {
  const tokens = tokenizePython(source);
  const parser = new PythonParser(tokens);
  return parser.parseProgram();
}
