import { z } from 'zod';
import { csvCell, drillOptions, enrich, selectors, web } from './drill.js';
import { quality } from './workflows.js';

export function capabilities(pro) {
  return {
    plan: pro ? 'Pro' : 'Free',
    max_rows: pro ? 2000 : 50,
    job_rows: pro ? 10000 : 0,
    css_rows: pro ? 500 : 50,
    urls: pro ? 25 : 2,
    drill_rows: pro ? 50 : 3,
    levels: pro ? 3 : 1,
    direct_formats: ['json', 'csv'],
    background_jobs: pro,
    schedules: pro,
    external_delivery: pro,
    next: pro
      ? 'Use start_job for a long run.'
      : 'Use preview_scrape for a sample. Pro adds jobs, more linked rows, Excel downloads and delivery.',
  };
}

export function rank(lists, request = '') {
  const words = new Set(request.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
  return lists
    .map((list) => {
      const matches = list.columns.filter((c) => words.has(c.toLowerCase()));
      const link_columns = list.columns.filter((c) =>
        list.sample.some((row) => /^https?:\/\//i.test(row[c])),
      );
      return { ...list, matches, link_columns };
    })
    .sort((a, b) => b.matches.length - a.matches.length || a.list - b.list);
}

const url = z.string().url().optional();
const request = z
  .string()
  .max(2000)
  .optional()
  .describe(
    'User request for ranking detected lists by column names. The assistant translates other preferences into tool arguments.',
  );
const scan = {
  url,
  request,
  list: z.number().int().min(0).max(50).optional(),
  max_rows: z.number().int().min(1).max(2000).optional(),
  fields: selectors.optional(),
  row_selector: z.string().min(1).max(512).optional(),
  drill: z.object(drillOptions).optional(),
  format: z.enum(['csv', 'json']).optional(),
};

async function inspect(call, a) {
  const page = await call('lists', { url: a.url });
  const lists = rank(page.lists, a.request);
  const candidates = lists.length ? [] : (await call('fields', { url: a.url })).candidates;
  return {
    url: page.url,
    lists,
    candidates,
    recommended_list: lists[0]?.list,
    next: lists.length
      ? 'Use preview_scrape. Choose a detail link only when requested.'
      : 'Select CSS fields from candidates and preview them.',
  };
}

export async function smart(call, a, pro, preview, signal) {
  const cap = capabilities(pro),
    limit = preview ? 3 : a.drill ? cap.drill_rows : a.fields ? cap.css_rows : cap.max_rows;
  if (!pro && (a.drill?.levels?.length || a.drill?.extra_origins?.length))
    throw Error('Free supports one same-origin hop. Pro adds further steps and origins.');
  if (a.row_selector && !a.fields) throw Error('Specify fields relative to row_selector.');
  const count = Math.min(limit, a.max_rows ?? (a.drill ? 5 : 50));
  let table;
  if (a.fields)
    table = await call('fields', {
      url: a.url,
      fields: a.fields,
      row_selector: a.row_selector,
      max_rows: count,
    });
  else {
    let list = a.list;
    if (list == null) {
      const inspection = await inspect(call, a);
      list = inspection.recommended_list;
      if (list == null) return { ...inspection, rows: [], returned_rows: 0 };
    }
    signal?.throwIfAborted();
    table = await call('scrape', { url: a.url, list, pages: 1, max_rows: count, format: 'json' });
  }
  if (a.url && web(a.url).origin !== web(table.url).origin) throw Error('Source changed origin.');
  table.rows = table.rows.slice(0, count);
  table.returned_rows = table.rows.length;
  if (a.drill) table = await enrich(call, table, a.drill, signal);
  const report = quality(table);
  if (!pro) delete report.suggested_mapping;
  const result = {
    ...table,
    quality: report,
    preview,
    plan: cap.plan,
    limited: table.total_rows > table.rows.length,
    requested_rows: a.max_rows,
    limit_applied: count,
    next: preview
      ? 'Check sample and missing fields before continuing.'
      : table.total_rows > count
        ? cap.next
        : undefined,
  };
  if (a.format === 'csv') {
    result.csv = [table.columns, ...table.rows.map((r) => table.columns.map((c) => r[c]))]
      .map((line) => line.map(csvCell).join(','))
      .join('\r\n');
    delete result.rows;
  }
  return result;
}

export function registerAssistant(server, call, render, failure, local, wait) {
  const specs = {
    get_capabilities: ['Check plan and limits before scraping. Wait briefly for browser pairing.', {}],
    connection_diagnostics: [
      'Check local helper, pairing, browser version and readiness. Never opens a browser.',
      { wait_seconds: z.number().int().min(0).max(60).optional() },
    ],
    inspect_page: [
      'Find likely tables, sample rows and link columns. Omit url for current tab.',
      { url, request },
    ],
    preview_scrape: [
      'Preview at most three source rows, including optional linked fields and quality checks.',
      scan,
    ],
    smart_scrape: [
      'Read a detected list ranked by request or named CSS fields. Pass drill explicitly for linked detail. Single page. Use start_job for large Pro runs.',
      scan,
    ],
  };
  for (const [name, [description, inputSchema]] of Object.entries(specs)) {
    server.registerTool(
      name,
      {
        description,
        inputSchema,
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: !!inputSchema.url },
      },
      async (a, extra) => {
        try {
          if (a.url) web(a.url);
          if (name === 'connection_diagnostics' || name === 'get_capabilities') {
            if (!local().problem && !local().connected) await wait((a.wait_seconds ?? 12) * 1000);
            if (!local().connected)
              return render({
                ...local(),
                plan: 'unknown',
                next: local().problem
                  ? 'Stop competing helpers or change the port.'
                  : 'Open the browser, enable AI assistants, approve pairing and retry.',
              });
          }
          const status = await call('status', {});
          if (!status.conversational)
            return render({ ...local(), ready: false, next: 'Update the browser extension to 2.3.0.' });
          if (name === 'get_capabilities' || name === 'connection_diagnostics')
            return render({
              ...local(),
              ...capabilities(status.pro),
              version: status.version,
              ready: !status.busy,
              busy: status.busy,
            });
          if (name === 'inspect_page') return render(await inspect(call, a));
          return render(await smart(call, a, status.pro, name === 'preview_scrape', extra.signal));
        } catch (e) {
          return failure(e);
        }
      },
    );
  }
}
