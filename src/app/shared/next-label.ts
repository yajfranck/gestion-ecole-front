export interface Label {
  code: string;
  name: string;
}

const key = (value: string): string => value.trim().toUpperCase();

/** Avance le numéro ou la lettre finale de `step` ; null si la suite n'est pas évidente. */
function advance(value: string, step: number, used: ReadonlySet<string>): string | null {
  const numbered = /^(.*?)(\d{1,9})$/.exec(value);
  if (numbered) return numbered[1] + String(Number(numbered[2]) + step).padStart(numbered[2].length, '0');
  const lettered = /^(|.*[^\p{L}])([A-Za-z])$/u.exec(value);
  if (!lettered) return null;
  const [, prefix, letter] = lettered;
  // « 6e » est un niveau, pas la salle E, sauf si « 6D » existe déjà.
  if (/\de$/i.test(value) && !used.has(key(`${prefix}D`))) return null;
  return advanceLetter(prefix, letter, step);
}

function advanceLetter(prefix: string, letter: string, step: number): string | null {
  const next = String.fromCharCode(letter.charCodeAt(0) + step);
  return /[A-Za-z]/.test(next) && (next === next.toUpperCase()) === (letter === letter.toUpperCase()) ? prefix + next : null;
}

/**
 * Propose la ligne qui suit `previous` : « Sixième 1 » → « Sixième 2 », « Sixième A » → « Sixième B ».
 * Les valeurs déjà présentes sont sautées. Si la suite est ambiguë, code et nom sont recopiés.
 * `level` est la classe parente : un libellé identique au sien n'est pas un rang (« Terminale D »).
 */
export function nextLabel(previous: Label, existing: readonly Label[], level: Label | null = null): Label {
  const code = previous.code.trim();
  const name = previous.name.trim();
  const codes = new Set(existing.map(item => key(item.code)));
  const names = new Set(existing.map(item => key(item.name)));
  const nameIsLevel = !!level && key(name) === key(level.name);
  const codeIsLevel = !!level && key(code) === key(level.code);
  for (let step = 1; step <= existing.length + 1; step++) {
    const nextName = name && !nameIsLevel ? advance(name, step, names) : null;
    if (name && nextName === null) break;
    let nextCode = code && !codeIsLevel ? advance(code, step, codes) : null;
    // « SIXA » ou « 6E » : la lettre du nom lève l'ambiguïté du code.
    const letter = name.slice(-1);
    if (nextCode === null && !codeIsLevel && /[a-z]/i.test(letter) && key(code).endsWith(key(letter))) {
      nextCode = advanceLetter(code.slice(0, -1), code.slice(-1), step);
    }
    if (nextName === null && nextCode === null) break;
    if ((nextName !== null && names.has(key(nextName))) || (nextCode !== null && codes.has(key(nextCode)))) continue;
    return { code: nextCode ?? code, name: nextName ?? name };
  }
  return { code, name };
}
