import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { rank, smart, capabilities } from '../assistant.js';
import { joinTables, validate, estimate } from '../workflows.js';

test('ranking picks matching columns and identifies absolute detail links', () => {
  const sample = [{ Link: 'https://shop.example/product' }];
  const choices = rank(
    [
      { list: 0, columns: ['City'], sample: [] },
      { list: 1, columns: ['SKU', 'Link'], sample },
    ],
    'Get the sku',
  );
  assert.equal(choices[0].list, 1);
  assert.deepEqual(choices[0].link_columns, ['Link']);
});
test('Free entitlements reject extra hops before opening tabs', async () => {
  let calls = 0;
  await assert.rejects(
    smart(() => calls++, { drill: { levels: [{}] } }, false, true),
    /Free/,
  );
  assert.equal(calls, 0);
  assert.equal(capabilities(false).external_delivery, false);
  assert.equal(capabilities(true).levels, 3);
});
test('smart preview caps source reads and guards formula-like CSV cells', async () => {
  const r = await smart(
    async (method, a) => {
      assert.equal(method, 'scrape');
      assert.equal(a.max_rows, 3);
      return {
        columns: ['Price'],
        rows: [{ Price: '=SUM(1)' }, { Price: '' }, { Price: '2' }],
        total_rows: 80,
      };
    },
    { list: 0, max_rows: 200, format: 'csv' },
    false,
    true,
  );
  assert.ok(r.csv.includes("'=SUM"));
  assert.equal(r.quality.missing.Price, 1);
  assert.ok(r.limited);
  assert.equal(r.rows, undefined);
});
test('join retains left order, protects existing fields and reports unmatched rows', () => {
  const table = (rows) => ({ columns: ['id', 'Name'], rows });
  const left = table([
    { id: '01', Name: 'a' },
    { id: '1', Name: 'b' },
  ]);
  const joined = joinTables(left, table([{ id: '1', Name: 'B' }]), 'id');
  assert.equal(joined.rows[1]['Right.Name'], 'B');
  assert.equal(joined.rows[1].Name, 'b');
  assert.equal(joined.issues[0].row, 1);
  assert.throws(() => joinTables(left, table([{ id: '1' }, { id: '1' }]), 'id'), /unique/);
  assert.equal(validate(joined, [{ column: 'Right.Name', kind: 'required' }]).failures, 1);
  assert.equal(estimate({ urls: ['a', 'b'], max_rows: 3, drill: { levels: [{}] } }).max_detail_visits, 12);
});
test('plugin schema and skill are packaged independently of the release version', () => {
  const json = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url)));
  const plugin = json('plugins/magic-scraper/plugin.json');
  assert.equal(plugin.$schema, 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json');
  assert.equal(plugin.version, json('package.json').version);
  assert.ok(
    readFileSync(
      new URL('../plugins/magic-scraper/' + plugin.skills + 'magic-scraper/SKILL.md', import.meta.url),
      'utf8',
    ).includes('get_capabilities'),
  );
});
