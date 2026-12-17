// Keep navigation, permissions, Pro checks and tab cleanup in the extension.
import { z } from 'zod';

function web(value) {
  const url = new URL(value);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password)
    throw new Error('Expected an HTTP(S) address without credentials.');
  return url;
}

const norm = v => String(v ?? '').trim().toLowerCase();
function lookup(row, key) {
  const matches = Object.keys(row).filter(k => norm(k) === norm(key));
  return matches.length === 1 ? row[matches[0]] : undefined;
}

export function extract(page, mode = 'auto') {
  const { columns, rows } = page;
  if (!rows.length) throw new Error('Empty detail list.');
  const pairs = mode === 'pairs' || (mode === 'auto' && columns.length === 2 &&
    rows.length > 1 && columns.every(c => /^Column \d+$/i.test(c)));
  if (!pairs) return { mode: 'first', values: rows[0] };
  if (columns.length !== 2 || page.total_rows > rows.length)
    throw new Error('Expected a complete two-column detail list.');
  const entries = rows.map(r => [String(r[columns[0]] ?? '').trim(), r[columns[1]]]);
  const keys = entries.map(([k]) => norm(k));
  if (keys.includes('') || new Set(keys).size !== keys.length)
    throw new Error('Empty or repeated detail labels.');
  return { mode: 'pairs', values: Object.fromEntries(entries) };
}

async function readDetail(call, url, args) {
  const page = await call('scrape', { url: url.href, list: args.detail_list ?? 0,
    pages: 1, max_rows: 100, format: 'json' });
  if (web(page.url).origin !== url.origin) throw new Error('Detail changed origin.');
  return extract(page, args.detail_mode);
}

function csvCell(value) {
  let s = String(value ?? '');
  if (/^\s*[=+@-]|^[\t\r\n]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}

export async function drill(call, args, signal) {
  const { url, list, pages, infinite_scroll, max_rows = 5, offset = 0, link_column = 'Link',
    match_column, detail_key, fields, format } = args;
  if (offset + max_rows > 2000) throw new Error('offset + max_rows must be at most 2000.');
  if (detail_key && !match_column) throw new Error('Specify match_column with detail_key.');
  const source = await call('scrape', { url: url && web(url).href, list, pages, infinite_scroll,
    max_rows: offset + max_rows, format: 'json' });
  const origin = web(url || source.url).origin;
  if (web(source.url).origin !== origin) throw new Error('Source changed origin.');
  for (const key of [link_column, match_column].filter(Boolean)) {
    if (!source.columns.includes(key)) throw new Error('Choose a source column from ' + JSON.stringify(source.columns));
  }
  const rows = source.rows.slice(offset, offset + max_rows);
  const cache = new Map(), names = new Map(), issues = [];
  const columns = [...source.columns], used = new Set(columns.map(norm));
  function column(label) {
    const id = norm(label);
    if (!names.has(id)) {
      if (names.size >= 100) throw new Error('Too many detail fields. Select specific fields.');
      let name = 'Detail.' + label;
      for (let i = 2; used.has(norm(name)); i++) name = 'Detail.' + label + ' (' + i + ')';
      names.set(id, name);
      used.add(norm(name));
      columns.push(name);
    }
    return names.get(id);
  }
  fields?.forEach(column);
  let matched = 0;
  for (const [i, row] of rows.entries()) {
    signal?.throwIfAborted();
    const issue = (reason, missing) => issues.push({ row: offset + i + 1, reason, missing });
    let target;
    try { target = web(row[link_column]); }
    catch { issue('Missing or invalid absolute link'); continue; }
    if (target.origin !== origin) { issue('Different origin'); continue; }
    if (!cache.has(target.href)) {
      try { cache.set(target.href, await readDetail(call, target, args)); }
      catch (e) {
        // Only local data problems can be skipped. Stop on denial, timeout or transport failure.
        if (!/^(No list was found|This page has no list number|Empty detail list|Empty or repeated detail labels|Expected a complete two-column|Detail changed origin)/.test(e.message)) throw e;
        cache.set(target.href, null);
      }
    }
    signal?.throwIfAborted();
    const detail = cache.get(target.href);
    if (!detail) { issue('No usable detail list'); continue; }
    const key = String(row[match_column] ?? '').trim();
    if (match_column && (!key || key !== String(lookup(detail.values, detail_key || match_column) ?? '').trim())) {
      issue('Identifier missing or mismatched'); continue;
    }
    const missing = [];
    let added = false;
    for (const label of fields || Object.keys(detail.values)) {
      const value = lookup(detail.values, label);
      if (value == null || value === '') missing.push(label);
      else { row[column(label)] = value; added = true; }
    }
    if (added) matched++;
    if (missing.length) issue('Missing fields', missing);
  }
  for (const row of rows) for (const name of names.values()) row[name] ??= '';
  const next = offset + rows.length;
  const result = { ...source, columns, rows, returned_rows: rows.length, offset,
    next_offset: rows.length && next < Math.min(2000, source.total_rows) ? next : null,
    detail_pages: cache.size, enriched_rows: matched, issues };
  if (format === 'csv') {
    result.csv = [columns, ...rows.map(row => columns.map(c => row[c]))]
      .map(line => line.map(csvCell).join(',')).join('\r\n');
    delete result.rows;
  }
  return result;
}

export function registerDetails(server, pageArgs, call, render, failure) {
  const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
  const url = z.string().url(), label = z.string().trim().min(1).max(200);
  const detail = { detail_list: pageArgs.list,
    detail_mode: z.enum(['auto', 'pairs', 'first']).optional().describe('Auto reads unlabelled two-column lists as label/value pairs, otherwise the first row. Use pairs for named two-column specs.') };
  server.registerTool('preview_detail', {
    title: 'Preview detail fields', annotations,
    description: 'Inspect one product or profile link before drill_down. Use list_lists for alternative detail_list indexes.',
    inputSchema: { url, ...detail },
  }, async args => {
    try { return render(await readDetail(call, web(args.url), args)); } catch (e) { return failure(e); }
  });
  server.registerTool('drill_down', {
    title: 'Add linked details to each row', annotations,
    description: 'Read a list at url or in the current tab. Follow same-origin absolute detail links sequentially and append Detail.* fields to the original rows. Inspect issues and next_offset. Use only user-requested detail links.',
    inputSchema: { ...pageArgs, url: url.optional(), ...detail,
      format: z.enum(['json','csv']).optional().describe('Default JSON. CSV includes headers.'),
      link_column: label.optional().describe('Exact source link column, default Link.'),
      fields: z.array(label).min(1).max(100).optional().describe('Field names from preview_detail. Defaults to all.'),
      match_column: label.optional().describe('Check this source identifier against the detail before appending.'),
      detail_key: label.optional().describe('Detail identifier field, defaults to match_column.'),
      max_rows: z.number().int().min(1).max(50).optional().describe('Batch size, default 5. Use small batches on slow sites.'),
      offset: z.number().int().min(0).max(1999).optional().describe('Skip this many source rows. Offset plus batch size cannot exceed 2000.') },
  }, async (args, extra) => {
    try { return render(await drill(call, args, extra.signal)); } catch (e) { return failure(e); }
  });
}
