# MCP 1.1.0 release handoff

Both repositories use branch `feature/mcp-1.1`. The browser package is Magic Scraper 2.3.0. The npm package is magic-scraper-mcp 1.1.0. Keep the helper repository and the extension's mcp directory identical. Do not merge the helper to main until ready to publish. The existing workflow publishes to npm and the MCP Registry when the version files land on main.

## Verification before release

1. Run `npm ci && npm test` in the helper. Run `npm pack --dry-run` and `bash tools/plugin-zip.sh`. Check that the archives include index.js, drill.js, workflows.js, assistant.js, desktop.js, calendar.js, exporters.js, worker.js and the Magic Scraper skill.
2. In the extension repository run `bash tools/package.sh` and `bash tools/package.sh firefox`. With Playwright installed and an extension-capable Chrome for Testing, run `MDS_CHROMIUM=/absolute/path/to/chrome node test/workflows.mjs`. This local test uses a temporary Pro fixture, preset test permissions, a loopback webhook and mocked Sheets. The broader site suite `test/mcp.mjs` also needs the site checkout via SITE.
3. Load the unpacked extension in a fresh profile. Verify actual license activation, optional permissions, pairing by approval and removal. Connect one local client to the built server using node and an absolute path. Confirm version 2.3.0 and workflow 1 in magic_scraper_status. The marketplace and generated snippets point at npm latest until publication.
4. With an authorized test Google account verify a new sheet, header order and row values. Check approval and denial with a test webhook. Verify Firefox separately. Test the installed ChatGPT/Codex and Claude clients with the four reusable prompts and check field discovery, per-row matching, cancellation and a scheduled run after reconnect.
5. Coordinate extension availability before publishing the helper. After publication check npm, registry, plugin package and a fresh npx client. Product Hunt remains on hold.

## Operating limits

Jobs are local to the pairing. Each job stores up to 10,000 rows across sources subject to browser message limits. Up to ten jobs persist. CSS extraction is single-page. Linked details are one record per level, up to three levels. Retry reuses source rows, but the failed row's chain runs again. Cancel is cooperative. A page already loading can finish. Repeating jobs need a connected helper and browser. A missed interval runs once on reconnect. External delivery always requires approval. Never commit credentials, profiles, results or local pairing files.

## Before publishing 1.1

This branch includes the 1.0 changes. Release the matching extension and helper together. Verify get_capabilities on a clean Free profile and on an activated Pro profile. Check the first-run approval, three-row preview, 50-row cap and blocked job access on Free. Check that the plugin schema stays at 1.0.0 independently of the package version. Load the bundled ZIP as a local marketplace plugin before submission. Verify the host lists magic-scraper:magic-scraper and all 40 tools. No public directory submission or Product Hunt launch is part of this branch.

### Desktop scheduling checks

With a separate test profile and a local Excel folder, start the desktop worker as described in README. Pair the extension, approve the source and save a three-row setup. Create and inspect a Monday 9 AM schedule with an explicit timezone. Cancel it. Approve a one-minute interval with launch, Excel and notifications enabled. Close the MCP client and Chrome. Verify one launch, one workbook with three matching SKUs and a completed notification. Reconnect, verify the job history, and cancel the schedule. Run a failing source selection to check the failed notification and absence of an Excel file. Repeat on each target OS, including the normal notification permission dialog.
