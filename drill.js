// Keep navigation, permissions, Pro checks and tab cleanup in the extension.
import { z } from 'zod';

export function web(value) {
  const url = new URL(value);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password)
    throw new Error('Expected an HTTP(S) address without credentials.');
  return url;
}

const norm = (v) =>
  String(v ?? '')
    .trim()
    .toLowerCase();
function lookup(row, key) {
  const matches = Object.keys(row).filter((k) => norm(k) === norm(key));
  return matches.length === 1 ? row[matches[0]] : undefined;
}

export function extract(page, mode = 'auto') {
  const { columns, rows } = page;
  if (!rows.length) throw new Error('Empty detail list.');
  const pairs =
    mode === 'pairs' ||
    (mode === 'auto' &&
      columns.length === 2 &&
      rows.length > 1 &&
      columns.every((c) => /^Column \d+$/i.test(c)));
  if (!pairs) return { mode: 'first', values: rows[0] };
  if (columns.length !== 2 || page.total_rows > rows.length)
    throw new Error('Expected a complete two-column detail list.');
  const entries = rows.map((r) => [String(r[columns[0]] ?? '').trim(), r[columns[1]]]);
  const keys = entries.map(([k]) => norm(k));
  if (keys.includes('') || new Set(keys).size !== keys.length)
    throw new Error('Empty or repeated detail labels.');
  return { mode: 'pairs', values: Object.fromEntries(entries) };
}

async function readDetail(call, url, args) {
  if (args.selectors) {
    const result = await call('fields', { url: url.href, fields: args.selectors });
    if (web(result.url).origin !== url.origin) throw Error('Detail changed origin.');
    return { mode: 'selectors', values: result.rows[0] };
  }
  const page = await call('scrape', {
    url: url.href,
    list: args.detail_list ?? 0,
    pages: 1,
    max_rows: 100,
    format: 'json',
  });
  if (web(page.url).origin !== url.origin) throw new Error('Detail changed origin.');
  return extract(page, args.detail_mode);
}

export function csvCell(value) {
  let s = String(value ?? '');
  if (/^\s*[=+@-]|^[\t\r\n]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}

import { setTimeout as pause } from 'node:timers/promises';
export const label = z.string().trim().min(1).max(200);
export const selectors = z
  .array(
    z.object({
      name: label,
      selector: z.string().min(1).max(512),
      kind: z.enum(['text', 'link']).optional(),
    }),
  )
  .min(1)
  .max(40)
  .refine((a) => new Set(a.map((f) => norm(f.name))).size === a.length, 'Duplicate field names');
const detail = {
  selectors: selectors.optional().describe('Optional named CSS selectors instead of a detected detail list.'),
  detail_list: z.number().int().min(0).max(50).optional(),
  detail_mode: z
    .enum(['auto', 'pairs', 'first'])
    .optional()
    .describe('Auto pivots generic two-column tables. Use pairs for named label/value tables.'),
};
const level = {
  ...detail,
  link_column: label.optional().describe('Exact source column, default Link.'),
  match_column: label.optional().describe('Verify this source identifier before merging.'),
  detail_key: label.optional(),
  fields: z.array(label).min(1).max(100).optional(),
};
export const drillOptions = {
  ...level,
  levels: z
    .array(z.object(level))
    .max(2)
    .optional()
    .describe(
      'Further hops. Each link_column and match_column refers to the previous detail, even if excluded from output.',
    ),
  delay_ms: z.number().int().min(0).max(30000).optional(),
  extra_origins: z
    .array(z.string().url())
    .max(5)
    .optional()
    .describe('Only additional origins explicitly requested by the user. Browser approval still applies.'),
};

export async function enrich(call, source, args, signal, progress, cache = new Map()) {
  const allowed = new Set([web(source.url).origin, ...(args.extra_origins || []).map((x) => web(x).origin)]);
  const steps = [args, ...(args.levels || [])];
  for (const step of steps)
    if (step.detail_key && !step.match_column) throw Error('Specify match_column with detail_key.');
  for (const key of [args.link_column || 'Link', args.match_column].filter(Boolean))
    if (!source.columns.includes(key))
      throw Error('Choose a source column from ' + JSON.stringify(source.columns));
  const columns = [...source.columns],
    used = new Set(columns.map(norm)),
    names = new Map();
  function column(depth, label) {
    const id = depth + ':' + norm(label);
    if (!names.has(id)) {
      if (names.size >= 300) throw Error('Too many detail fields. Select specific fields.');
      const base = (depth ? 'Detail' + (depth + 1) : 'Detail') + '.' + label;
      let name = base;
      for (let i = 2; used.has(norm(name)); i++) name = base + ' (' + i + ')';
      names.set(id, name);
      used.add(norm(name));
      columns.push(name);
    }
    return names.get(id);
  }
  steps.forEach((s, d) => s.fields?.forEach((f) => column(d, f)));
  const issues = [],
    rows = [];
  let matched = 0,
    pages = 0;
  for (const [i, original] of source.rows.entries()) {
    signal?.throwIfAborted();
    const row = { ...original };
    let parent = original,
      added = false;
    for (const [depth, step] of steps.entries()) {
      const issue = (reason, missing) =>
        issues.push({ row: (args.offset || 0) + i + 1, level: depth + 1, reason, missing });
      let target;
      try {
        target = web(parent[step.link_column || 'Link']);
      } catch {
        issue('Missing or invalid absolute link');
        break;
      }
      if (!allowed.has(target.origin)) {
        issue('Different origin');
        break;
      }
      const id = depth + ':' + target.href;
      if (!cache.has(id)) {
        if (args.delay_ms) await pause(args.delay_ms, undefined, { signal });
        signal?.throwIfAborted();
        pages++;
        try {
          cache.set(id, await readDetail(call, target, step));
        } catch (e) {
          if (
            !/^(No list was found|This page has no list number|Empty detail list|Empty or repeated detail labels|Expected a complete two-column|Detail changed origin)/.test(
              e.message,
            )
          )
            throw e;
          cache.set(id, null);
        }
      }
      signal?.throwIfAborted();
      const item = cache.get(id);
      if (!item) {
        issue('No usable detail list');
        break;
      }
      const key = String(parent[step.match_column] ?? '').trim();
      if (
        step.match_column &&
        (!key || key !== String(lookup(item.values, step.detail_key || step.match_column) ?? '').trim())
      ) {
        issue('Identifier missing or mismatched');
        break;
      }
      const missing = [];
      for (const label of step.fields || Object.keys(item.values)) {
        const value = lookup(item.values, label);
        if (value == null || value === '') missing.push(label);
        else {
          row[column(depth, label)] = value;
          added = true;
        }
      }
      if (missing.length) issue('Missing fields', missing);
      parent = item.values;
    }
    if (added) matched++;
    rows.push(row);
    await progress?.(i + 1, source.rows.length);
  }
  for (const row of rows) for (const name of names.values()) row[name] ??= '';
  return {
    ...source,
    columns,
    rows,
    returned_rows: rows.length,
    detail_pages: pages,
    enriched_rows: matched,
    issues,
  };
}

export async function drill(call, args, signal, progress) {
  const { url, list, pages, infinite_scroll, max_rows = 5, offset = 0 } = args;
  if (offset + max_rows > 2000) throw Error('Use start_job for more than 2000 rows.');
  const source = await call('scrape', {
    url: url && web(url).href,
    list,
    pages,
    infinite_scroll,
    max_rows: offset + max_rows,
    format: 'json',
  });
  if (url && web(source.url).origin !== web(url).origin) throw Error('Source changed origin.');
  source.rows = source.rows.slice(offset, offset + max_rows);
  const result = await enrich(call, source, args, signal, progress);
  const next = offset + result.rows.length;
  result.offset = offset;
  result.next_offset = result.rows.length && next < Math.min(2000, source.total_rows) ? next : null;
  if (args.format === 'csv') {
    result.csv = [result.columns, ...result.rows.map((r) => result.columns.map((c) => r[c]))]
      .map((line) => line.map(csvCell).join(','))
      .join('\r\n');
    delete result.rows;
  }
  return result;
}

export function registerDetails(server, pageArgs, call, render, failure) {
  const annotations = {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true,
  };
  const url = z.string().url();
  server.registerTool(
    'preview_detail',
    {
      annotations,
      description:
        'Inspect one detail URL before drill_down. Use list_lists or discover_fields to find alternatives.',
      inputSchema: { url, ...detail },
    },
    async (args) => {
      try {
        return render(await readDetail(call, web(args.url), args));
      } catch (e) {
        return failure(e);
      }
    },
  );
  server.registerTool(
    'drill_down',
    {
      annotations,
      description:
        'Append linked fields to original rows in up to three hops. Use start_job for long runs. Omit url for current tab. Default JSON.',
      inputSchema: {
        ...pageArgs,
        ...drillOptions,
        url: url.optional(),
        format: z.enum(['json', 'csv']).optional(),
        max_rows: z.number().int().min(1).max(50).optional().describe('Default 5'),
        offset: z.number().int().min(0).max(1999).optional(),
      },
    },
    async (args, extra) => {
      const progressToken = extra._meta?.progressToken;
      const progress = (progress, total) =>
        progressToken == null
          ? undefined
          : extra.sendNotification({
              method: 'notifications/progress',
              params: { progressToken, progress, total },
            });
      try {
        const { pro } = await call('status', {});
        if (!pro) {
          if (args.offset || args.levels?.length || args.extra_origins?.length || args.max_rows > 3)
            throw Error(
              'Free allows three rows, one same-origin hop and no offset. Use preview_scrape or upgrade to Pro.',
            );
          args.max_rows ??= 3;
        }
        const output = await drill(call, args, extra.signal, progress);
        if (!pro) output.next_offset = null;
        return render(output);
      } catch (e) {
        return failure(e);
      }
    },
  );
}
