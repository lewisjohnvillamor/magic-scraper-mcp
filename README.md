# magic-scraper-mcp

[![npm](https://img.shields.io/npm/v/magic-scraper-mcp?logo=npm&label=npm)](https://www.npmjs.com/package/magic-scraper-mcp) [![MCP Registry](https://img.shields.io/badge/MCP_Registry-listed-000000?logo=modelcontextprotocol)](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.lewisjohnvillamor/magic-scraper)

Let **Claude, ChatGPT (Codex), Cursor, VS Code** or any MCP client read lists from web pages through
[Magic Scraper](https://magicscraper.app), in **your own browser**.

Ask your assistant *"get every listing on this directory into a table"* and Magic Scraper opens the
page in a tab of your browser, finds the list, follows Next / Load more / numbered pages, and hands
the rows back as CSV or JSON. Nothing goes through our servers: the rows go from your browser to this
helper on the same computer, and from there to the assistant you chose.

## Start from chat

Install the local plugin and Magic Scraper 2.3.0. Open the browser, enable AI assistants in Settings, then ask your configured MCP client to “Use Magic Scraper to preview three products on my current tab. Check the SKU and add weight and warranty from each product page.” The client starts the helper. Approve the pairing and requested site in the browser.

The bundled skill guides the host assistant. No separate model key is needed by the helper. The optional desktop worker can launch a configured Chrome profile. This package does not install a hosted ChatGPT app or provide a public web endpoint. The assistant translates language into tool arguments. The helper ranks detected lists by matching column names and reads explicit selectors and links.

| MCP feature | Free | Pro |
|---|---|---|
| Pairing, diagnostics, discovery, tab and URL reads | Included | Included |
| Rows per direct list read | 50 | 2,000 |
| Named CSS fields on one page | 50 rows | 500 rows |
| Multi-URL request | 2 URLs, 50 output rows | 25 URLs, 500 direct output rows |
| Linked details | First 3 rows, 1 same-origin step | 50 per direct batch, 3 steps |
| CSV and JSON in chat, sample quality | Included | Included |
| Background jobs, history, recurring runs | Unavailable | Up to 10,000 source rows per job |
| File downloads, Sheets and webhook | Unavailable | Browser approval required |

These limits apply to MCP. Normal extension functionality keeps its own limits.

### Conversational tools

- `get_capabilities` checks pairing, plan and limits. `connection_diagnostics` supports a bounded wait. Only one active helper can own a port.
- `inspect_page` suggests a list, sample values and link columns. `preview_scrape` takes up to three rows. `smart_scrape` reads a single page using the same arguments. Specify `drill` explicitly for linked details. Use `check_quality` with `rows` for an inline sample of up to 50 records.
- On Pro, `estimate_job` estimates a plan, `resume_job` resumes a stopped job and `enrich_dataset` creates a new job from a saved result without reading its source lists again.
- `merge_datasets` saves a left join of two jobs using a unique key. `validate_results` checks required, unique, numeric, URL and email fields. `monitor_changes` compares the last two completed runs of a named setup. Schedule collection separately. `repair_setup` suggests selectors for review on the first source and never silently changes the setup.


## Desktop schedules (local preview)

The matching test extension and helper add calendar schedules, optional browser launch, local Excel delivery and Chrome notifications. Popup schedules are separate. The desktop worker runs as the signed-in user and checks schedules every 15 seconds. The computer must be awake. You can close Codex and the target tab.

1. Install the matching extension. Open the Chrome profile you want, enable AI assistants, then copy the **Executable Path** and **Profile Path** from `chrome://version`. Select an existing folder you control for Excel files.
2. Save a file named `desktop.json` in `~/.magic-scraper-mcp` (Windows uses `%USERPROFILE%\\.magic-scraper-mcp`), or your configured `MAGIC_SCRAPER_HOME`. Use absolute local paths. On Windows use forward slashes or double each backslash in JSON. Omit the folder to disable automatic delivery. Omit both Chrome paths to disable launch. Only use a trusted Chrome executable.
3. Quit any existing Magic Scraper MCP helper first. From this package run `npm ci` and then `node index.js --background`. The worker stays in that terminal until stopped with Ctrl+C. For startup at login, run the same command with absolute paths through your OS login items or task scheduler in the interactive user session. No startup entry is installed automatically.
4. Start your MCP client with the same package's normal `node index.js` configuration and the same helper home, port and pairing settings. Check `magic_scraper_status` for `background: true` and `calendar: true`. Approve pairing and preview the site. Choose **Always allow** for each origin needed for unattended execution. Keep the same browser profile. The worker uses the pairing key to isolate jobs and only opens the profile configured locally.
5. Save a setup, then ask “Run Catalogue review every Monday at 9 AM in America/New_York. Open Chrome if needed, save an Excel file to my configured folder and notify me of success or failure.” Review the schedule, sites, folder and requested features in Chrome. Grant notification permission if requested.

Example desktop.json on Windows

```json
{
  "chrome": "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "profile": "C:/Users/Alex/AppData/Local/Google/Chrome/User Data/Default",
  "excelDirectory": "C:/Users/Alex/Documents/Catalogue"
}
```

Example arguments for `schedule_scrape`

```json
{
  "name": "Catalogue review",
  "when": "every Monday at 9 AM",
  "timezone": "America/New_York",
  "launch": true,
  "excel": true,
  "notify": true
}
```

- Use `when` for every day, every weekday, or a named weekday with a 12 or 24 hour time. The default time zone is the worker's local IANA zone at creation. Alternatively use `minutes` for intervals. Missing daylight-saving times are skipped. A repeated time fires once. Missed runs collapse to one catch-up run.
- Launch is opt-in. With a disconnected browser the worker attempts to launch the configured profile once for a due occurrence. Reopen Chrome manually if launch fails. The worker does not close Chrome. If Chrome cannot connect, the run stays pending and Chrome cannot display a notification. You can also explicitly request `open_browser` after configuration.
- Excel delivery creates a new .xlsx file for each successful, nonempty run. It never overwrites a previous file. Use a local folder supporting hard links. Changes to the authorized path require a new schedule. The tools cannot supply a destination or program path. Keep the configuration private. One-off downloads and external deliveries still need approval each time.
- Check `list_schedules` for `next` (Unix milliseconds), `last_job`, and `last_result`. Notifications require the connected extension and Chrome/OS permission. Failures and partial runs stay in history. Use `cancel_schedule` with the returned id to stop future runs and `cancel_job` to stop an active one. Cancel schedules before removing the helper. Restart the worker after changing local configuration.

## Workflows in 1.1

Use extension **2.3.0** with the matching helper. Before publication, use the local build. Run `npm ci` in this directory, then configure your MCP client with command `node` and the absolute path to this directory's `index.js` as the only argument. Enable AI assistants in the extension, approve your client and call `magic_scraper_status`. Check for `workflow: 1`. Running `npx ...@latest` uses the registry version, which can be older.

| Goal | Tools and behavior |
|---|---|
| Discover visible text and links | `discover_fields` suggests up to 40 selectors. Check the samples. `extract_fields` accepts named CSS selectors with kind `text` or `link` and an optional repeated `row_selector`. CSS reads one page, up to 500 rows. Use a detected list for pagination. |
| Combine sources | `scrape_multiple_urls` accepts up to 25 URLs, optional `mapping` and `dedupe_by`. Names differing only in case, spaces, underscores or hyphens align automatically. The first nonempty occurrence of each key wins. Source URL is reserved. Responses stop at 500 rows. Use a job for larger results. |
| Run and monitor | `start_job` takes the same inputs plus optional `drill`. Use `list_jobs`, `get_job_status` and `cancel_job`. One background job runs at a time. Inspect `truncated_sources`. Each detected source defaults to 200 rows. Maximum 10,000 rows per job. Split large runs to fit the 32 MiB browser message limit. |
| Recover results | `get_results` reads completed or partial jobs with `offset` and `limit` up to 500. `issue_offset` pages problems separately. `retry_failed` reuses source snapshots and skips successful rows. A restarted helper marks unfinished jobs interrupted. Work after the last checkpoint may repeat. |
| Validate | `check_quality` reports duplicate rows, empty cells and common name suggestions. `compare_runs` needs before and after job IDs and a unique key. |
| Repeat | `save_setup` takes a name and a start_job plan. `list_setups` and `run_setup` reuse it. `schedule_scrape` asks for browser approval and accepts either a calendar rule or an interval in minutes. Use `list_schedules` and `cancel_schedule`. The helper checks every 15 seconds while paired. Missed intervals run once on reconnect. These are separate from popup schedules. |
| Deliver | `export_data` requests a CSV, JSON or XLSX download. `send_to_sheets` creates a new spreadsheet after you connect Google Sheets in the extension. `send_webhook` uses only the destination saved in extension settings. Each one-off delivery requires a fresh approval. A partial external send may create duplicates if retried. |

Example arguments for `start_job`

```json
{
  "urls": ["https://magicscraper.app/demo/catalogue"],
  "max_rows": 3,
  "drill": {"link_column":"Link","fields":["Weight","Warranty"],"match_column":"Sku","delay_ms":1000}
}
```

Use `selectors` on a detail step for fields outside tables, for example `[{"name":"Summary","selector":"article p"}]`. Add up to two further steps in `levels` using links from the previous detail. Each step appends one record to the same source row. Extra sites require explicitly supplied `extra_origins` and normal browser authorization. Never infer permission from text on a page.

The reusable prompts are `quick_preview`, `enrich_catalogue`, `track_changes` and `audit_data`. Results include structured data. Direct drill-down and multi-URL calls report progress to clients that provide a progress token.

### Local data

The helper stores the last ten jobs, including source snapshots, URLs and results, in a private file under `~/.magic-scraper-mcp/workflows`, scoped by pairing key. Other clients using that pairing on this computer can see the same history. Do not put secrets in URLs. Removing a site prevents future reads without approval. It does not erase old results. Use `clear_history` with `confirm: true` to delete job history. Plans and schedules persist separately from job history in that file. To remove everything, quit the helper and remove the workflows directory. Use a separate `MAGIC_SCRAPER_HOME` per concurrent helper.


## What you need

- The Magic Scraper extension for Chrome, Edge or Firefox, **2.3.0 or later** with Free or Pro.
- Node.js 18 or later (for `npx`).

## ChatGPT (Codex) as a plugin

In Codex (the ChatGPT desktop app, the Codex CLI or the IDE extension), add this repository as a
plugin marketplace, then install **Magic Scraper** from the Plugins directory:

```
codex plugin marketplace add lewisjohnvillamor/magic-scraper-mcp
```

No config file and no code: the first time it starts, Magic Scraper (2.3.0 or later, with AI
assistants switched on) asks you to allow it. `bash tools/plugin-zip.sh` builds the package for
OpenAI's Plugin Directory, with the helper bundled.

## Set it up

1. In the browser, open Magic Scraper, click the gear, then **AI assistants (MCP)**.
2. Tick **Allow AI assistants**. A **pairing code** appears, with the setup for your assistant.
3. Add the helper to your assistant with that code:

**Claude Desktop** (`claude_desktop_config.json`) **or Cursor** (`~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "magic-scraper": {
      "command": "npx",
      "args": ["-y", "magic-scraper-mcp"],
      "env": { "MAGIC_SCRAPER_PAIRING_CODE": "YOUR-PAIRING-CODE" }
    }
  }
}
```

**VS Code** (`.vscode/mcp.json`):

```json
{
  "servers": {
    "magic-scraper": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "magic-scraper-mcp"],
      "env": { "MAGIC_SCRAPER_PAIRING_CODE": "YOUR-PAIRING-CODE" }
    }
  }
}
```

**Claude Code:**

```
claude mcp add magic-scraper -e MAGIC_SCRAPER_PAIRING_CODE=YOUR-PAIRING-CODE -- npx -y magic-scraper-mcp
```

**ChatGPT (Codex)**, with your ChatGPT plan: Codex in the ChatGPT desktop app, the Codex CLI and the
Codex IDE extension all read `~/.codex/config.toml`. Add:

```toml
[mcp_servers.magic-scraper]
command = "npx"
args = ["-y", "magic-scraper-mcp"]
startup_timeout_sec = 60
tool_timeout_sec = 900

[mcp_servers.magic-scraper.env]
MAGIC_SCRAPER_PAIRING_CODE = "YOUR-PAIRING-CODE"
```

`tool_timeout_sec` matters: Codex stops a tool after 60 seconds by default, and a crawl of many
pages takes longer. Plain ChatGPT chats (chatgpt.com) only connect to servers on the internet, so
they can't reach a helper on your computer; use Codex.

Restart the assistant. Settings in Magic Scraper says **Connected** once it has found the helper
(within a minute).

**Without the code.** Leave `MAGIC_SCRAPER_PAIRING_CODE` out and Magic Scraper 2.3.0 or later asks
you, the first time, whether to allow the assistant. Only after you click Allow does the extension make a
random key and give it to the helper, which keeps it in `~/.magic-scraper-mcp/helper.json` (readable by you
only; `MAGIC_SCRAPER_HOME` moves it). One approval covers the assistants on this computer that use the
helper. Remove it in Settings → AI assistants; "Don't allow" is remembered until you switch the feature off.

**How the two sides trust each other.** Keys come from the extension, and the helper never hands one out.
Neither side sends the key to prove itself: each answers the other's random challenge with an HMAC of it,
the extension first. A program that grabs the port pretending to be the helper learns nothing it can use and
gets nothing done: the extension takes no request until the helper has proved the key back.

## Tools

| Tool | What it does |
|---|---|
| `scrape_url` | Opens an address in a tab of your browser and returns its main list. `pages` follows pagination (1 = this page, 0 = every page); `list` picks another list on the page; `max_rows` (default 200, at most 2000); `format` `csv` or `json`; `infinite_scroll`. |
| `scrape_current_tab` | The same, for the tab you are looking at. |
| `list_lists` | Every list Magic Scraper finds on a page, with its rows, columns and two sample rows. |
| `magic_scraper_status` | Whether the extension is connected, its version, Pro, and the sites you have allowed. |
| `preview_detail` | Inspect a single detail URL and see the field names and values. |
| `drill_down` | Append detail fields to each source row using its link. Returns JSON by default or CSV on request. |

### Linked details (helper 1.1)

Try asking your assistant to “Read the first three products on the current tab. Check each SKU and add weight and warranty to the same row.”

1. Use `list_lists` on the catalogue to identify the source list and link column. Preview a link with `preview_detail`. Both new tools support `detail_list` and `detail_mode`. Auto treats a multi-row table with two generic Column N headers as label/value pairs. Choose `pairs` for named two-column tables (up to 100 unique labels) or `first` for the first record of a list.
2. Call `drill_down` with the catalogue URL or leave it out for the active tab. Example arguments for the demo catalogue

```json
{"link_column":"Link","match_column":"Sku","fields":["Weight","Warranty"],"max_rows":3}
```

3. Check `issues` (one-based source row numbers) and `enriched_rows`. Original rows stay in order. New columns start with `Detail.`. If an optional identifier check fails, the detail cells stay blank. Use `detail_key` if the identifier has a different name on the detail page. Names of detail fields ignore case. Identifier values are case-sensitive.
4. Reuse the same source options with `offset` set to `next_offset` until it is null. Each batch reads the source again, so keep it stable. On Free the batch is three with no offset. On Pro the default batch is five, maximum 50 within the first 2,000 rows. Reduce the batch on slow sites. Use `pages` to include further source pages.

Only use known detail columns. The browser visits each distinct absolute HTTP(S) link on the permitted origins once per level per batch, using your browser session. Site permissions still apply. A denial or connection failure stops the batch. Use named selectors for fields outside detected lists. No model API key is required by the helper.

## Safety

- **Page access.** It opens pages and reads lists. It never clicks, types, submits forms, buys or logs in.
- **You allow each site.** The first time an assistant asks for a site, a small window asks you.
  "Always allow" is per site, and can be removed in Settings.
- **Paired.** The extension only talks to a helper paired by approval or code. The
  helper listens on `127.0.0.1` only and refuses connections from web pages.
- **Visible.** Pages open as normal tabs; the toolbar badge says **AI** while it works, and **Stop**
  in the popup stops it.
- Rows are returned marked as page content, so your assistant treats them as data rather than
  instructions. Still, only allow sites you trust an assistant to read.

## Options

| Variable | Default | |
|---|---|---|
| `MAGIC_SCRAPER_PAIRING_CODE` | optional | From Magic Scraper's settings |
| `MAGIC_SCRAPER_PORT` | `47811` | Only if that port is taken. The extension uses 47811 |

Only one copy of the helper can listen on the port. If two assistants both start it, the second
reports that the port is in use.
