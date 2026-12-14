/**
 * Compact Hardened-JS source without changing quoted strings or templates.
 * Whitespace is retained only where adjacent tokens would otherwise merge.
 */
export function compactSource(source: string): string {
  let out = '';
  let quote = '';
  let escaped = false;
  let pendingSpace = false;
  const word = (c: string) => /[A-Za-z0-9_$]/.test(c);
  const mergeOperator = (a: string, b: string) =>
    (a === '+' && b === '+') || (a === '-' && b === '-') ||
    (a === '&' && b === '&') || (a === '|' && b === '|') ||
    (a === '<' && (b === '<' || b === '=')) ||
    (a === '>' && (b === '>' || b === '=')) ||
    (a === '=' && (b === '=' || b === '>')) ||
    (a === '!' && b === '=') || (a === '?' && (b === '?' || b === '.')) ||
    (a === '*' && b === '*') || (a === '/' && (b === '/' || b === '*'));

  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quote) {
      out += c;
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === quote) quote = '';
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      if (pendingSpace && out && word(out[out.length - 1])) out += ' ';
      pendingSpace = false;
      quote = c;
      out += c;
      continue;
    }
    if (c === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      pendingSpace = true;
      continue;
    }
    if (c === '/' && source[i + 1] === '*') {
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i++;
      i++;
      pendingSpace = true;
      continue;
    }
    if (/\s/.test(c)) {
      pendingSpace = true;
      continue;
    }
    if (pendingSpace && out) {
      const prev = out[out.length - 1];
      // Keep the space before a slash after a word: `return /re/.test(x)` must
      // not become `return/re/.test(x)`. The Asentum node rewrites a regex
      // literal to a `__aseRegExp__(...)` call, and without the space it lexes
      // as `return__aseRegExp__`, which fails at run time.
      if ((word(prev) && (word(c) || c === '/')) || mergeOperator(prev, c)) out += ' ';
    }
    pendingSpace = false;
    out += c;
  }
  return out;
}
