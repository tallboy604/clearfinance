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
  const body = s.startsWith("+") || s.startsWith("-") ? s.slice(1) : s;
  return /[+\-*/]/.test(body);
}

type ArithmeticToken =
  { type: "num"; value: number } | { type: "op"; op: "+" | "-" | "*" | "/" };

const EXPR_ERROR: MathEvalResult = {
  value: null,
  isExpression: true,
  hasUnsupportedSyntax: true,
};

const EXPR_INCOMPLETE: MathEvalResult = {
  value: null,
  isExpression: true,
  hasUnsupportedSyntax: false,
};

const PLAIN_INCOMPLETE_VALUES = new Set(["-", "+", ".", "-.", "+."]);

function evaluatePlainNumber(compact: string): MathEvalResult {
  if (PLAIN_INCOMPLETE_VALUES.has(compact)) {
    return { value: null, isExpression: false, hasUnsupportedSyntax: false };
  }
  const num = Number(compact);
  if (!Number.isFinite(num)) {
    return { value: null, isExpression: false, hasUnsupportedSyntax: true };
  }
  return { value: num, isExpression: false, hasUnsupportedSyntax: false };
}

function isDigitOrDot(ch: string): boolean {
  return (ch >= "0" && ch <= "9") || ch === ".";
}

function isArithmeticOperator(ch: string): ch is "+" | "-" | "*" | "/" {
  return ch === "+" || ch === "-" || ch === "*" || ch === "/";
}

function parseSignedNumberToken(
  compact: string,
  startIndex: number,
):
  | { ok: true; value: number; nextIndex: number }
  | { ok: false; result: MathEvalResult } {
  let i = startIndex;
  let sign = 1;
  let signCount = 0;

  while (i < compact.length && (compact[i] === "+" || compact[i] === "-")) {
    if (compact[i] === "-") sign *= -1;
    i += 1;
    signCount += 1;
  }
  if (signCount > 2) {
    return { ok: false, result: EXPR_ERROR };
  }

  const numStart = i;
  let dotCount = 0;
  while (i < compact.length && isDigitOrDot(compact[i])) {
    if (compact[i] === ".") dotCount += 1;
    i += 1;
  }

  const numStr = compact.slice(numStart, i);
  if (dotCount > 1 || numStr === "" || numStr === ".") {
    return { ok: false, result: EXPR_INCOMPLETE };
  }

  const val = Number(numStr) * sign;
  if (!Number.isFinite(val)) {
    return { ok: false, result: EXPR_ERROR };
  }

  return { ok: true, value: val, nextIndex: i };
}

function tokenizeArithmeticExpression(
  compact: string,
):
  | { ok: true; tokens: ArithmeticToken[] }
  | { ok: false; result: MathEvalResult } {
  const tokens: ArithmeticToken[] = [];
  let i = 0;

  while (i < compact.length) {
    const ch = compact[i];
    const expectsUnary =
      tokens.length === 0 || tokens[tokens.length - 1].type === "op";

    if (expectsUnary && (ch === "+" || ch === "-" || isDigitOrDot(ch))) {
      const parsed = parseSignedNumberToken(compact, i);
      if (!parsed.ok) return parsed;
      tokens.push({ type: "num", value: parsed.value });
      i = parsed.nextIndex;
      continue;
    }

    if (!expectsUnary && isArithmeticOperator(ch)) {
      tokens.push({ type: "op", op: ch });
      i += 1;
      continue;
    }

    return { ok: false, result: EXPR_ERROR };
  }

  if (tokens.length === 0 || tokens[tokens.length - 1].type !== "num") {
    return { ok: false, result: EXPR_INCOMPLETE };
  }

  return { ok: true, tokens };
}

function applyMultiplicativeStep(
  reduced: ArithmeticToken[],
  opTok: ArithmeticToken | undefined,
  rhsTok: ArithmeticToken | undefined,
): MathEvalResult | null {
  if (opTok?.type !== "op" || rhsTok?.type !== "num") {
    return EXPR_ERROR;
  }
  if (opTok.op !== "*" && opTok.op !== "/") {
    reduced.push(opTok, rhsTok);
    return null;
  }

  const lhsTok = reduced[reduced.length - 1];
  if (lhsTok?.type !== "num") return EXPR_ERROR;
  if (opTok.op === "/" && rhsTok.value === 0) {
    return EXPR_INCOMPLETE;
  }

  const res =
    opTok.op === "*"
      ? lhsTok.value * rhsTok.value
      : lhsTok.value / rhsTok.value;
  if (!Number.isFinite(res)) {
    return EXPR_INCOMPLETE;
  }
  reduced[reduced.length - 1] = { type: "num", value: res };
  return null;
}

function reduceMultiplicativePass(
  tokens: ArithmeticToken[],
):
  | { ok: true; tokens: ArithmeticToken[] }
  | { ok: false; result: MathEvalResult } {
  const reduced: ArithmeticToken[] = [tokens[0]];

  for (let idx = 1; idx < tokens.length; idx += 2) {
    const errorResult = applyMultiplicativeStep(
      reduced,
      tokens[idx],
      tokens[idx + 1],
    );
    if (errorResult) return { ok: false, result: errorResult };
  }

  return { ok: true, tokens: reduced };
}

function evaluateAdditivePass(tokens: ArithmeticToken[]): MathEvalResult {
  const firstTok = tokens[0];
  if (firstTok?.type !== "num") return EXPR_ERROR;

  let total = firstTok.value;
  for (let idx = 1; idx < tokens.length; idx += 2) {
    const opTok = tokens[idx];
    const rhsTok = tokens[idx + 1];
    if (opTok?.type !== "op" || rhsTok?.type !== "num") {
      return EXPR_ERROR;
    }
    total = opTok.op === "+" ? total + rhsTok.value : total - rhsTok.value;
    if (!Number.isFinite(total)) return EXPR_INCOMPLETE;
  }

  const cleaned = Math.round(total * 1e8) / 1e8;
  return {
    value: Object.is(cleaned, -0) ? 0 : cleaned,
    isExpression: true,
    hasUnsupportedSyntax: false,
  };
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
  if (/[()]/.test(trimmed)) return EXPR_ERROR;

  const normalized = trimmed.replace(/,/g, "");
  if (!/^[0-9+\-*/.\s]+$/.test(normalized)) {
    return {
      value: null,
      isExpression: hasArithmeticExpression(normalized),
      hasUnsupportedSyntax: true,
    };
  }

  const compact = normalized.replace(/\s+/g, "");
  if (!compact) {
    return { value: null, isExpression: false, hasUnsupportedSyntax: false };
  }

  if (!hasArithmeticExpression(compact)) {
    return evaluatePlainNumber(compact);
  }

  const tokenized = tokenizeArithmeticExpression(compact);
  if (!tokenized.ok) return tokenized.result;

  const additive = reduceMultiplicativePass(tokenized.tokens);
  if (!additive.ok) return additive.result;

  return evaluateAdditivePass(additive.tokens);
}
