const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../i18n.js'), 'utf8');
function load(storage) {
  const context = { window: { localStorage: storage } };
  vm.runInNewContext(source, context);
  return context.window.ChatGPTSingleHtmlExporter.i18n;
}
test('all locales have matching placeholders and complete translations', () => {
  const i18n = load();
  for (const row of i18n.rows) {
    const tokens = text => [...text.matchAll(/\{\w+\}/g)].map(m => m[0]).sort().join(',');
    for (const translation of row) {
      assert.ok(translation.length);
      assert.equal(tokens(translation), tokens(row[0]));
    }
  }
  for (const locale of ['en', 'zh', 'ja']) {
    i18n.setLanguage(locale);
    assert.ok(!i18n.t('Processing... {current}/{total}', { current: 2, total: 3 }).includes('{'));
  }
});
test('language persists and blocked storage does not break switching', () => {
  let value;
  const storage = { getItem() { return value; }, setItem(key, next) { value = next; } };
  const first = load(storage);
  assert.equal(first.getLanguage(), 'en');
  first.setLanguage('ja');
  assert.equal(load(storage).getLanguage(), 'ja');
  const blocked = load({ getItem() { throw Error(); }, setItem() { throw Error(); } });
  blocked.setLanguage('zh');
  assert.equal(blocked.t('Export failed.'), '导出失败。');
  blocked.setLanguage('invalid');
  assert.equal(blocked.getLanguage(), 'en');
});
test('known exporter errors are translated', () => {
  const i18n = load();
  const exporter = fs.readFileSync(path.join(__dirname, '../exporter.js'), 'utf8');
  i18n.setLanguage('ja');
  for (const match of exporter.matchAll(/throw new Error\("([^"]+)"\)/g)) {
    assert.notEqual(i18n.t(match[1]), match[1], match[1]);
  }
});
