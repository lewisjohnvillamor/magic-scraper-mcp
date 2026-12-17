import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drill, extract } from '../drill.js';

const url = 'https://shop.example/list';
const link = 'https://shop.example/item';
const product = { Link: link, Sku: '101', 'Detail.Price': 'old' };
const detail = { url: link, columns: ['Column 1','Column 2'], total_rows: 2,
  rows: [{ 'Column 1': 'SKU', 'Column 2': '101' }, { 'Column 1': 'Price', 'Column 2': '=1,"2"' }] };

function fixture(rows, follow = () => detail) {
  const calls = [];
  async function call(method, params) {
    assert.equal(method, 'scrape');
    assert.equal(params.format, 'json');
    calls.push(params);
    if (calls.length > 1) return follow(params);
    return { url, columns: Object.keys(product), rows: structuredClone(rows), total_rows: rows.length };
  }
  return { call, calls };
}

test('deduplicate requests, verify each ID and preserve existing cells', async () => {
  const { call, calls } = fixture([product, { ...product, Sku: '102' }]);
  const result = await drill(call, { match_column: 'Sku', fields: ['Price','Warranty'] });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, undefined);
  assert.equal(result.rows[0]['Detail.Price'], 'old');
  assert.equal(result.rows[0]['Detail.Price (2)'], '=1,"2"');
  assert.equal(result.rows[1]['Detail.Price (2)'], '');
  assert.equal(result.enriched_rows, 1);
  assert.deepEqual(result.issues.map(i => i.row), [1,2]);
});

test('reject unsafe links before navigation', async () => {
  const {call,calls} = fixture(['', 'javascript:void(0)', 'https://other.example/', 'https://me@shop.example/', 'http://shop.example/'].map(Link => ({Link})));
  const result = await drill(call, {url});
  assert.equal(calls.length, 1);
  assert.equal(result.issues.length, 5);
});

test('batch, CSV quoting, formula protection and next offset', async () => {
  const {call,calls} = fixture([product,product,product]);
  const result = await drill(call, {url, offset:1, max_rows:1, format:'csv', detail_list:2});
  assert.equal(calls[0].max_rows,2);
  assert.equal(calls[1].list,2);
  assert.equal(result.next_offset,2);
  assert.equal(result.rows,undefined);
  assert.ok(result.csv.endsWith('"\'=1,""2"""'));
});

test('supports records and rejects ambiguous pairs', () => {
  const page = {columns:['id','name'],rows:[{id:'1',name:'A'},{id:'1',name:'B'}]};
  assert.equal(extract(page).values.name,'A');
  assert.throws(() => extract(page,'pairs'), /repeated/);
});
test('keep failed rows, reject results from another origin', async () => {
  const {call} = fixture([product,{Link:link+'2'}], ({url}) => {
    if (url === link) throw Error('No list was found on page.');
    return {...detail,url:'https://other.example/'};
  });
  const result = await drill(call,{});
  assert.equal(result.issues.length,2);
  assert.equal(result.enriched_rows,0);
});
test('denial and cancellation stop the batch', async () => {
  const rows = [product,{Link:link+'2'}];
  const denied = fixture(rows, () => { throw Error('The user did not allow reading'); });
  await assert.rejects(drill(denied.call,{}),/did not allow/);
  assert.equal(denied.calls.length,2);
  const cancel = new AbortController();
  const stopped = fixture(rows, () => { cancel.abort(); return detail; });
  await assert.rejects(drill(stopped.call,{},cancel.signal),/abort/i);
  assert.equal(stopped.calls.length,2);
});
