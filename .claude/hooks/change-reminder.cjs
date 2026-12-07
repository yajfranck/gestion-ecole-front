const fs = require('node:fs');
const path = require('node:path');
function reminder(event, root) {
  const file = event.tool_input?.file_path;
  if (typeof file !== 'string') return null;
  const relative = path.relative(root, path.resolve(root, file)).split(path.sep).join('/');
  if (!relative.startsWith('src/') || !/\.(ts|html|css)$/.test(relative)) return null;
  return 'Modification frontend : vérifier packaging, réutilisation et cohérence Tailwind ; exécuter les tests pertinents et le build avant de conclure. Vérifier permissions et contexte établissement/année si concernés.';
}
module.exports = { reminder };
if (require.main === module) {
  try {
    const context = reminder(JSON.parse(fs.readFileSync(0, 'utf8')), process.env.CLAUDE_PROJECT_DIR || process.cwd());
    if (context) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: context } }));
  } catch {
    console.error('Rappel frontend ignoré : entrée hook invalide.');
  }
}
