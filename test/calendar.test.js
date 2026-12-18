import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { calendar, nextRun } from '../calendar.js';
import { desktop } from '../desktop.js';
import { workflows } from '../workflows.js';

const dir = () => mkdtempSync(join(tmpdir(), 'ms-test-'));
test('Weekly time survives spring and fall UTC changes and a late restart', () => {
  const r = calendar('Every Monday at 9 AM', 'America/New_York');
  const next = (from) => new Date(nextRun(r, Date.parse(from))).toISOString();
  assert.equal(next('2026-03-02T14:00Z'), '2026-03-09T13:00:00.000Z');
  assert.equal(next('2026-10-26T13:02Z'), '2026-11-02T14:00:00.000Z');
  assert.equal(next('2026-12-21T13:59Z'), '2026-12-21T14:00:00.000Z');
  assert.throws(() => calendar('every Monday at 20:71'));
  assert.throws(() => calendar('every year at 3'));
  assert.throws(() => calendar('every day at 12 AM', 'Bad/Time'));
});
test('Skip spring gaps, run only once in autumn folds, keep weekdays local', () => {
  const next = (when, from, zone = 'America/New_York') =>
    new Date(nextRun(calendar(when, zone), Date.parse(from))).toISOString();
  assert.equal(next('every day at 02:30', '2026-03-08T05:00Z'), '2026-03-09T06:30:00.000Z');
  assert.equal(next('every day at 1:30 AM', '2026-11-01T05:31Z'), '2026-11-02T06:30:00.000Z');
  assert.equal(
    next('every weekday at 12 AM', '2026-12-19T03:00Z', 'Asia/Kathmandu'),
    '2026-12-20T18:15:00.000Z',
  );
});
async function fixture({ approve = true, fail = false, folder = dir() } = {}) {
  const home = dir();
  writeFileSync(join(home, 'desktop.json'), JSON.stringify({ excelDirectory: folder }));
  const notices = [];
  const api = workflows(
    home,
    'test',
    async (method, p) => {
      if (method === 'status')
        return { calendar: true, allowedSites: ['https://store.example'], pro: true, workflow: 1 };
      if (method === 'schedule') return { approved: approve, calendar: true };
      if (method === 'run_notice') {
        notices.push(p);
        return {};
      }
      if (fail) throw Error('offline');
      return { url: p.url, rows: [{ sku: '=1+1' }], columns: ['sku'] };
    },
    desktop(home),
  );
  api.save_setup({ name: 'catalogue', plan: { urls: ['https://store.example/'] } });
  const schedule = () =>
    api.schedule_scrape({ name: 'catalogue', when: 'every Monday at 9 AM', excel: true, notify: true });
  return { api, schedule, notices, folder };
}
test('A denied schedule cannot persist or launch anything', async () => {
  const { api, schedule } = await fixture({ approve: false });
  await assert.rejects(schedule, /Approval/);
  await assert.rejects(api.schedule_scrape({ name: 'catalogue', minutes: 3, launch: true }), /chrome/);
  await assert.rejects(
    api.schedule_scrape({ name: 'catalogue', minutes: 3, when: 'every day at 9 AM' }),
    /either/,
  );
  assert.equal(api.list_schedules().schedules.length, 0);
});
for (const fail of [false, true])
  test('Calendar delivery and notice on ' + (fail ? 'failure' : 'success'), async () => {
    const { api, schedule, notices, folder } = await fixture({ fail });
    const s = await schedule();
    s.next = 0;
    await api.tick();
    await api.tick();
    await new Promise((ok) => setImmediate(ok));
    assert.equal(notices.length, 1);
    assert.equal(notices[0].state, fail ? 'failed' : 'completed');
    const files = readdirSync(folder);
    assert.equal(files.length, fail ? 0 : 1);
    if (!fail) {
      const bytes = readFileSync(join(folder, files[0]));
      assert.equal(bytes.subarray(0, 2).toString(), 'PK');
      assert.equal(bytes.includes(Buffer.from('<f>')), false);
    }
    api.cancel_schedule({ id: s.id });
    assert.deepEqual(api.list_schedules().schedules, []);
  });
test('Delivery cannot follow a changed destination', () => {
  const home = dir();
  writeFileSync(join(home, 'desktop.json'), JSON.stringify({ excelDirectory: dir() }));
  assert.throws(() => desktop(home).excel(dir(), { rows: [{}] }), /changed/);
});
