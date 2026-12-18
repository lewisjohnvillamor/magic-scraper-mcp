import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, realpathSync, statSync, linkSync, unlinkSync } from 'node:fs';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import './exporters.js';

// Paths can only come from a local setting. Never accept a program, arguments,
// a filename, or a destination supplied by a tool caller or a scraped page.
export function desktop(home) {
  let config = {};
  try {
    config = JSON.parse(readFileSync(join(home, 'desktop.json'), 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const { chrome, profile, excelDirectory } = config;
  function path(p, dir) {
    if (!isAbsolute(p) || !(dir ? statSync(p).isDirectory() : statSync(p).isFile()))
      throw Error('Invalid desktop path.');
    return realpathSync(p);
  }
  const folder = excelDirectory && path(excelDirectory, true);
  const browser = chrome && path(chrome, false);
  const user = profile && path(profile, true);
  if (!!browser !== !!user) throw Error('Configure chrome and profile together.');
  if (user) path(join(user, 'Preferences'), false);
  let last = 0;
  return {
    folder,
    canLaunch: !!browser,
    profileId:
      browser &&
      createHash('sha256')
        .update(JSON.stringify([browser, user]))
        .digest('hex'),
    profileName: user && basename(user),
    launch() {
      if (!browser) throw Error('Configure Chrome and a paired profile in desktop.json first.');
      if (Date.now() - last < 90000) return false;
      last = Date.now();
      const proc = spawn(
        browser,
        ['--user-data-dir=' + dirname(user), '--profile-directory=' + basename(user)],
        { detached: true, stdio: 'ignore', shell: false },
      );
      proc.on('error', (e) => console.error('Chrome launch failed:', e.message));
      proc.unref();
      return true;
    },
    excel(dir, table) {
      if (!folder || dir !== folder || realpathSync(folder) !== folder)
        throw Error('Excel destination changed. Approve a new schedule.');
      if (!table.rows.length) throw Error('No rows for Excel delivery.');
      const name =
        'Magic-Scraper-' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID() + '.xlsx';
      const tmp = join(folder, '.' + name + '.tmp');
      writeFileSync(tmp, globalThis.MDSExport.toXLSX(table.columns, table.rows), { flag: 'wx', mode: 0o600 });
      try {
        linkSync(tmp, join(folder, name));
      } finally {
        unlinkSync(tmp);
      }
      return name;
    },
  };
}
