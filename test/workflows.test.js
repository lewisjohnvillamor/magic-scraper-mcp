import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { combine, compare, quality, workflows } from '../workflows.js';

test('column normalization, explicit aliases and dedupe preserve identifiers', () => {
  const a = {
    url: 'https://one.example',
    columns: ['SKU', 'Unit price'],
    rows: [{ SKU: '01', 'Unit price': '2' }],
  };
  const b = {
    url: 'https://two.example',
    columns: ['sku', 'Cost'],
    rows: [
      { sku: '01', Cost: '2' },
      { sku: '1', Cost: '' },
    ],
  };
  const result = combine([a, b], { mapping: { Cost: 'Unit price' }, dedupe_by: 'SKU' });
  assert.equal(result.rows.length, 2);
  assert.equal(result.duplicates, 1);
  assert.equal(quality(result).missing['Unit price'], 1);
  assert.equal(quality(result).suggested_mapping['Unit price'], 'Price');
  assert.throws(() => combine([a], { mapping: { SKU: 'Unit price' } }), /Ambiguous/);
});
test('added, changed and removed keys and ambiguous identifiers', () => {
  const table = (rows) => ({ columns: ['id', 'cost'], rows });
  const a = table([{ id: 'a' }, { id: 'b', cost: '3' }]);
  const b = table([{ id: 'c' }, { id: 'b', cost: '4' }]);
  assert.deepEqual(
    compare(a, b, 'id').map((x) => x.change),
    ['added', 'changed', 'removed'],
  );
  assert.throws(() => compare(a, table([{ id: 'a' }, { id: 'a' }]), 'id'), /unique/);
});
test('scheduled run fires once after reconnect and pages a 2100-row snapshot', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mcp-history-'));
  let reads = 0;
  const call = async (method, p) => {
    if (method === 'schedule') return { approved: true };
    if (method === 'status') return { workflow: 1, pro:true };
    reads++;
    return { url: p.url, columns: ['id'], rows: Array.from({ length: 2100 }, (_, id) => ({ id })) };
  };
  const api = workflows(dir, 'one', call);
  api.save_setup({ name: 'test', plan: { urls: ['https://shop.example'], max_rows: 3000 } });
  const s = await api.schedule_scrape({ name: 'test', minutes: 60 });
  s.next = 0;
  api.save_setup({ name: 'another', plan: { urls: ['https://other.example'] } });
  const restarted = workflows(dir, 'one', call);
  await restarted.tick();
  await restarted.tick();
  await new Promise((resolve) => setImmediate(resolve));
  const job_id = restarted.list_jobs().jobs[0].job_id;
  assert.equal(restarted.get_results({ job_id, offset: 2099 }).rows[0].id, 2099);
  assert.equal(reads, 1);
  assert.equal(statSync(join(dir, 'workflows', 'one.json')).mode & 0o077, 0);
  assert.equal(workflows(dir, 'two', call).list_jobs().jobs.length, 0);
});
