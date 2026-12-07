const { test } = require('node:test');
const assert = require('node:assert/strict');
const { reminder } = require('./change-reminder.cjs');
const root = '/project';
test('rappelle les vérifications pour les fichiers front', () => {
  for (const file of ['src/app/test.ts', '/project/src/app/test.html', 'src/styles.css']) {
    assert.match(reminder({ tool_input: { file_path: file } }, root), /tests pertinents/);
  }
});
test('ignore documentation, chemins extérieurs et entrées absentes', () => {
  for (const file of ['README.md', '/other/src/test.ts', 'src/../../test.ts', 'src/data.json', 42]) {
    assert.equal(reminder({ tool_input: { file_path: file } }, root), null);
  }
  assert.equal(reminder({}, root), null);
});
