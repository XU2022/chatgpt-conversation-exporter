const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = { window: { ChatGPTSingleHtmlExporter: {} } };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui.js'), 'utf8'), context);
const ui = context.window.ChatGPTSingleHtmlExporter.ui;
test('manual selection follows page order, not click order', () => {
  const question = {}, answer = {}, other = {};
  const selected = new Set([answer, question]);
  const result = ui.getSelectedNodes(selected, [question, other, answer]);
  assert.equal(result.length, 2);
  assert.equal(result[0], question);
  assert.equal(result[1], answer);
});
test('empty and missing manual selections fail explicitly', () => {
  assert.throws(() => ui.getSelectedNodes(new Set(), []), /Select one or more/);
  assert.throws(() => ui.getSelectedNodes(new Set([{}]), []), /no longer on the page/);
});
