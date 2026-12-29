// Liste les textes français affichés par l'application, tels que le moteur de rendu les reçoit.
// `{0}`, `{1}`… remplacent les valeurs interpolées. Usage : voir check-translations.mjs.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseTemplate } from '@angular/compiler';
import ts from 'typescript';

const ATTRIBUTES = new Set(['title', 'aria-label', 'placeholder', 'alt', 'label', 'aria-description', 'noun', 'message', 'hint', 'description', 'confirmLabel', 'submitLabel', 'triggerLabel', 'heading', 'emptyMessage']);
const root = join(import.meta.dirname, '..', 'src', 'app');

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory()
    ? ['testing', 'i18n'].includes(entry.name) ? [] : files(join(directory, entry.name))
    : /\.(ts|html)$/.test(entry.name) && !entry.name.endsWith('.spec.ts') ? [join(directory, entry.name)] : []);
}

export const normalize = text => text.replace(/[ \t\r\n]+/g, ' ').trim();
/** Un texte a besoin d'une traduction s'il contient au moins deux lettres hors valeurs. */
const wordy = text => /\p{L}{2}/u.test(text.replace(/\{\d+\}/g, ''));

/** Littéraux d'une expression de template, y compris les branches des conditions. */
function expressionTexts(ast, add) {
  if (!ast || typeof ast !== 'object') return;
  const name = ast.constructor.name.replace(/^_/, '');
  if (name === 'ASTWithSource') return expressionTexts(ast.ast, add);
  if (name === 'LiteralPrimitive') { if (typeof ast.value === 'string') add(ast.value); return; }
  if (name === 'Binary' && ast.operation === '+') {
    const parts = []; const walk = node => node.constructor.name.replace(/^_/, '') === 'Binary' && node.operation === '+' ? (walk(node.left), walk(node.right)) : parts.push(node); walk(ast);
    let index = 0;
    add(parts.map(part => part.constructor.name.includes('LiteralPrimitive') ? String(part.value) : `{${index++}}`).join(''));
    parts.filter(part => !part.constructor.name.includes('LiteralPrimitive')).forEach(part => expressionTexts(part, add));
    return;
  }
  // Une comparaison compare un code, elle n'affiche rien.
  if (name === 'Binary' && ['===', '!==', '==', '!='].includes(ast.operation)) return;
  if (name === 'BindingPipe') return expressionTexts(ast.exp, add);
  if (name === 'Conditional') { expressionTexts(ast.trueExp, add); expressionTexts(ast.falseExp, add); return; }
  for (const key of ['ast', 'expression', 'left', 'right', 'receiver', 'expressions', 'values', 'args']) {
    const value = ast[key];
    if (Array.isArray(value)) value.forEach(item => expressionTexts(item, add)); else if (value) expressionTexts(value, add);
  }
}

function templateTexts(source, path, add) {
  const parsed = parseTemplate(source, path, { preserveWhitespaces: false });
  if (parsed.errors?.length) throw new Error(`${path}: ${parsed.errors[0]}`);
  const interpolation = ast => {
    const value = ast.ast ?? ast;
    if (!value.strings) { expressionTexts(value, add); return; }
    add(value.strings.map((text, index) => text + (index < value.expressions.length ? `{${index}}` : '')).join(''));
    value.expressions.forEach(item => expressionTexts(item, add));
  };
  const visit = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    const name = node.constructor.name.replace(/\$\d+$/, '');
    if (name.startsWith('Text')) add(node.value);
    else if (name.startsWith('BoundText')) interpolation(node.value);
    for (const attribute of node.attributes ?? []) if (ATTRIBUTES.has(attribute.name)) add(attribute.value);
    for (const input of node.inputs ?? []) if (!['routerLink', 'class', 'style', 'ngModel'].includes(input.name) && ![2, 3].includes(input.type)) interpolation(input.value);
    for (const key of ['children', 'branches', 'cases', 'empty', 'placeholder', 'loading', 'error', 'groups', 'unknownBlocks']) visit(node[key]);
  };
  visit(parsed.nodes);
}

function scriptTexts(source, path, add) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const visit = node => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isLiteralTypeNode(node)) return;
    if (ts.isPropertyAssignment(node) && node.name.getText() === 'template' && ts.isStringLiteralLike(node.initializer)) { templateTexts(node.initializer.text, path, add); return; }
    if (ts.isPropertyAssignment(node) && ['selector', 'templateUrl', 'styleUrl', 'styles', 'path', 'host'].includes(node.name.getText())) { if (node.name.getText() !== 'host') return; }
    // Le code ne se distingue du texte que par son allure : accent, espace ou majuscule initiale suivie de minuscules.
    const add2 = text => { if (/\p{L}{2,}.*[ ’]|[À-ÿ’]|^\p{Lu}\p{Ll}+/u.test(text) && !/^[a-z-]+:|^\/|[<>{}]\s*$|^[\w-]+\.[\w.]+$|^\w+=|^(text|bg|border|btn|status|form|rounded|flex|grid|w|min|max|mt|px|py)-/.test(text)) add(text); };
    if (ts.isStringLiteralLike(node)) add2(node.text);
    else if (ts.isTemplateExpression(node)) add2(node.head.text + node.templateSpans.map((span, index) => `{${index}}${span.literal.text}`).join(''));
    else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const parts = []; const walk = item => ts.isBinaryExpression(item) && item.operatorToken.kind === ts.SyntaxKind.PlusToken ? (walk(item.left), walk(item.right)) : parts.push(item); walk(node);
      if (parts.some(part => ts.isStringLiteralLike(part))) { let index = 0; add2(parts.map(part => ts.isStringLiteralLike(part) ? part.text : `{${index++}}`).join('')); }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
}

export function extract() {
  const texts = new Map();
  for (const path of files(root)) {
    const add = value => { const text = normalize(value); if (wordy(text)) { if (!texts.has(text)) texts.set(text, relative(root, path)); } };
    const source = readFileSync(path, 'utf8');
    if (path.endsWith('.html')) templateTexts(source, path, add); else scriptTexts(source, path, add);
  }
  return texts;
}
