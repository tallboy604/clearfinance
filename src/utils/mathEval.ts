export interface MathEvalResult {
  /** Evaluated finite numeric result, or null if invalid / empty */
  value: number | null;
  /** True when the input contains a binary arithmetic operator (+, -, *, /) beyond leading digits */
  isExpression: boolean;
  /** True if parentheses or unsupported characters prevented evaluation */
  hasUnsupportedSyntax: boolean;
}

/**
 * Checks whether raw text uses basic arithmetic operators (+, -, *, /) as an expression
 * rather than just a plain signed number (e.g. "-500" is not an expression, "500+250" is).
 */
export function hasArithmeticExpression(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  // Strip a single leading + or - sign (for negative plain numbers like -123.45)
  const body = s.startsWith('+') || s.startsWith('-') ? s.slice(1) : s;
  return /[+\-*/]/.test(body);
}

/**
 * Evaluates basic arithmetic expressions with +, -, *, / (and unary +/-) ONLY.
 * Parentheses are explicitly disallowed.
 * Follows standard operator precedence (* and / before + and -).
 */
export function evaluateBasicArithmetic(raw: string): MathEvalResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: null, isExpression: false, hasUnsupportedSyntax: false };
  }

  // Disallow parentheses and any non-math characters (allow digits, decimal point, spaces, commas in pasted numbers, +, -, *, /)
  if (/[()]/.test(trimmed)) {
    return { value: null, isExpression: true, hasUnsupportedSyntax: true };
  }

  const normalized = trimmed.replace(/,/g, '');
  if (!/^[0-9+\-*/.\s]+$/.test(normalized)) {
    return {
      value: null,
      isExpression: hasArithmeticExpression(normalized),
      hasUnsupportedSyntax: true,
    };
  }

  const compact = normalized.replace(/\s+/g, '');
  if (!compact) {
    return { value: null, isExpression: false, hasUnsupportedSyntax: false };
  }

  const isExpr = hasArithmeticExpression(compact);

  // Fast path for plain number
  if (!isExpr) {
    if (compact === '-' || compact === '+' || compact === '.' || compact === '-.' || compact === '+.') {
      return { value: null, isExpression: false, hasUnsupportedSyntax: false };
    }
    const num = Number(compact);
    if (!Number.isFinite(num)) {
      return { value: null, isExpression: false, hasUnsupportedSyntax: true };
    }
    return { value: num, isExpression: false, hasUnsupportedSyntax: false };
  }

  // Tokenize numbers and operators (+, -, *, /) cleanly without eval()
  type Token = { type: 'num'; value: number } | { type: 'op'; op: '+' | '-' | '*' | '/' };
  const tokens: Token[] = [];
  let i = 0;

  while (i < compact.length) {
    const ch = compact[i];
    const expectsUnary = tokens.length === 0 || tokens[tokens.length - 1].type === 'op';

    if (expectsUnary && (ch === '+' || ch === '-' || ch === '.' || (ch >= '0' && ch <= '9'))) {
      let sign = 1;
      let signCount = 0;
      while (i < compact.length && (compact[i] === '+' || compact[i] === '-')) {
        if (compact[i] === '-') sign *= -1;
        i += 1;
        signCount += 1;
      }
      if (signCount > 2) {
        return { value: null, isExpression: true, hasUnsupportedSyntax: true };
      }

      const startNum = i;
      let dotCount = 0;
      while (
        i < compact.length &&
        ((compact[i] >= '0' && compact[i] <= '9') || compact[i] === '.')
      ) {
        if (compact[i] === '.') dotCount += 1;
        i += 1;
      }

      const numStr = compact.slice(startNum, i);
      if (dotCount > 1 || numStr === '' || numStr === '.') {
        return { value: null, isExpression: true, hasUnsupportedSyntax: false };
      }
      const val = Number(numStr) * sign;
      if (!Number.isFinite(val)) {
        return { value: null, isExpression: true, hasUnsupportedSyntax: true };
      }
      tokens.push({ type: 'num', value: val });
      continue;
    }

    if (!expectsUnary && (ch === '+' || ch === '-' || ch === '*' || ch === '/')) {
      tokens.push({ type: 'op', op: ch });
      i += 1;
      continue;
    }

    return { value: null, isExpression: true, hasUnsupportedSyntax: true };
  }

  // Must end with a number token (e.g., "100+" is in-progress / incomplete)
  if (tokens.length === 0 || tokens[tokens.length - 1].type !== 'num') {
    return { value: null, isExpression: true, hasUnsupportedSyntax: false };
  }

  // Pass 1: * and / left-to-right
  const additiveTokens: Token[] = [tokens[0]];
  for (let idx = 1; idx < tokens.length; idx += 2) {
    const opTok = tokens[idx];
    const rhsTok = tokens[idx + 1];
    if (opTok.type !== 'op' || !rhsTok || rhsTok.type !== 'num') {
      return { value: null, isExpression: true, hasUnsupportedSyntax: true };
    }
    if (opTok.op === '*' || opTok.op === '/') {
      const lhsTok = additiveTokens[additiveTokens.length - 1];
      if (!lhsTok || lhsTok.type !== 'num') {
        return { value: null, isExpression: true, hasUnsupportedSyntax: true };
      }
      if (opTok.op === '/' && rhsTok.value === 0) {
        return { value: null, isExpression: true, hasUnsupportedSyntax: false };
      }
      const res = opTok.op === '*' ? lhsTok.value * rhsTok.value : lhsTok.value / rhsTok.value;
      if (!Number.isFinite(res)) {
        return { value: null, isExpression: true, hasUnsupportedSyntax: false };
      }
      additiveTokens[additiveTokens.length - 1] = { type: 'num', value: res };
    } else {
      additiveTokens.push(opTok, rhsTok);
    }
  }

  // Pass 2: + and - left-to-right
  const firstTok = additiveTokens[0];
  if (!firstTok || firstTok.type !== 'num') {
    return { value: null, isExpression: true, hasUnsupportedSyntax: true };
  }
  let total = firstTok.value;
  for (let idx = 1; idx < additiveTokens.length; idx += 2) {
    const opTok = additiveTokens[idx];
    const rhsTok = additiveTokens[idx + 1];
    if (opTok.type !== 'op' || !rhsTok || rhsTok.type !== 'num') {
      return { value: null, isExpression: true, hasUnsupportedSyntax: true };
    }
    total = opTok.op === '+' ? total + rhsTok.value : total - rhsTok.value;
    if (!Number.isFinite(total)) {
      return { value: null, isExpression: true, hasUnsupportedSyntax: false };
    }
  }

  // Avoid floating-point noise like 0.1 + 0.2 = 0.30000000000000004
  const cleaned = Math.round(total * 1e8) / 1e8;
  return {
    value: Object.is(cleaned, -0) ? 0 : cleaned,
    isExpression: true,
    hasUnsupportedSyntax: false,
  };
}
