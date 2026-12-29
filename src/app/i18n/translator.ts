/**
 * Textes français → anglais ; `{0}`, `{1}`… désignent les valeurs insérées.
 * Collée à un mot, une valeur est un accord français : `student{1}` prend « s » au pluriel, `class{1:es}` prend « es ».
 */
export type Dictionary = Readonly<Record<string, string>>;

interface Pattern { expression: RegExp; order: number[]; suffixes: Set<number>; translation: string; weight: number }

const PLACEHOLDER = /\{(\d+)\}/g;
const INSERTION = /\{(\d+)(?::(\w+))?\}/g;
const CACHE_LIMIT = 5000;

/**
 * Traduit un texte tel qu'il s'affiche. Un texte absent du dictionnaire, comme un nom ou un message saisi, reste inchangé.
 * Les valeurs insérées sont traduites à leur tour, car une phrase peut contenir un libellé.
 */
export function createTranslator(dictionary: Dictionary): (text: string) => string {
  const exact = new Map(Object.entries(dictionary));
  /** Rangés par premières lettres : seuls les modèles plausibles sont essayés. */
  const patterns = new Map<string, Pattern[]>();
  for (const [source, translation] of exact) {
    if (!source.includes('{0}')) continue;
    const order: number[] = [];
    const expression = source.split(PLACEHOLDER).map((part, index) => {
      if (index % 2 === 0) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      order.push(Number(part));
      return '(.*?)';
    }).join('');
    const fixed = source.slice(0, source.indexOf('{'));
    const pattern = { expression: new RegExp(`^${expression}$`, 's'), order, translation, suffixes: new Set([...source.matchAll(/\p{L}\{(\d+)\}/gu)].map(match => Number(match[1]))), weight: source.replace(PLACEHOLDER, '').length };
    const key = fixed.slice(0, 2);
    patterns.set(key, [...patterns.get(key) ?? [], pattern]);
  }
  for (const list of patterns.values()) list.sort((a, b) => b.weight - a.weight);
  const cache = new Map<string, string | null>();

  const find = (text: string): string | null => {
    const direct = exact.get(text);
    if (direct !== undefined) return direct;
    for (const key of new Set([text.slice(0, 2), text.slice(0, 1), ''])) {
      for (const { expression, order, suffixes, translation } of patterns.get(key) ?? []) {
        const match = expression.exec(text);
        if (!match) continue;
        const values = new Map(order.map((position, index) => [position, match[index + 1]]));
        return translation.replace(INSERTION, (_, position: string, plural = 's') => {
          const value = values.get(Number(position)) ?? '';
          return suffixes.has(Number(position)) && /^(e?s|e|x)?$/.test(value) ? /[sx]$/.test(value) ? plural : '' : translate(value);
        });
      }
    }
    // Suite de textes connus. Si l'un manque, l'ensemble vient sans doute d'un utilisateur.
    const parts = text.split(/( · |(?<=[.!?…]) )/);
    if (parts.length < 3) return null;
    const known = parts.map((part, index) => index % 2 ? part : lookup(part));
    return known.every(part => part !== null) ? known.join('') : null;
  };

  const lookup = (text: string): string | null => {
    const cached = cache.get(text);
    if (cached !== undefined) return cached;
    const found = find(text);
    if (cache.size >= CACHE_LIMIT) cache.clear();
    cache.set(text, found);
    return found;
  };

  const translate = (text: string): string => {
    const content = text.replace(/[ \t\r\n]+/g, ' ').trim();
    if (!/\p{L}{2}/u.test(content)) return text;
    const found = lookup(content);
    return found === null ? text : `${/^\s*/.exec(text)![0]}${found}${/\s*$/.exec(text)![0]}`;
  };
  return translate;
}
