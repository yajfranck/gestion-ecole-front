// Vérifie que chaque texte affiché a une traduction anglaise : node scripts/check-translations.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { extract } from './extract-texts.mjs';

const source = readFileSync(join(import.meta.dirname, '..', 'src', 'app', 'i18n', 'en.ts'), 'utf8');
const english = {};
ts.forEachChild(ts.createSourceFile('en.ts', source, ts.ScriptTarget.Latest, true), function visit(node) {
  if (ts.isPropertyAssignment(node)) english[node.name.text] = node.initializer.text;
  ts.forEachChild(node, visit);
});
const texts = extract();
const technical = text => /^[a-z][\w.-]*(\{\d\}[\w-]*)+$|^\{\d\}-\w+(\{\d\})*$/.test(text);
const missing = [...texts].filter(([text]) => english[text] === undefined && !technical(text) && !['English', 'Français'].includes(text));
const unused = Object.keys(english).filter(text => !texts.has(text));
/** Une valeur insérée peut disparaître (accord français), mais aucune ne peut être inventée. */
const invalid = Object.entries(english).filter(([text, translation]) => [...translation.matchAll(/\{(\d+)(:\w+)?\}/g)].some(match => !text.includes(`{${match[1]}}`)));
for (const [text, path] of missing) console.log(`Sans traduction\t${path}\t${text}`);
for (const text of unused) console.log(`Inutilisé\t${text}`);
for (const [text] of invalid) console.log(`Valeur inconnue\t${text}`);
console.log(`${texts.size} textes ; ${missing.length} sans traduction, ${unused.length} inutilisés, ${invalid.length} invalides.`);
process.exitCode = missing.length || invalid.length ? 1 : 0;
