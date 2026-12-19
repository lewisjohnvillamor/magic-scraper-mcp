# magic-scraper-mcp

[![npm](https://img.shields.io/npm/v/magic-scraper-mcp?logo=npm&label=npm)](https://www.npmjs.com/package/magic-scraper-mcp) [![MCP Registry](https://img.shields.io/badge/MCP_Registry-listed-000000?logo=modelcontextprotocol)](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.lewisjohnvillamor/magic-scraper)

Let **Claude, ChatGPT (Codex), Cursor, VS Code** or any MCP client read lists from web pages through
[Magic Scraper](https://magicscraper.app), in **your own browser**.

Ask your assistant *"get every listing on this directory into a table"* and Magic Scraper opens the
page in a tab of your browser, finds the list, follows Next / Load more / numbered pages or scrolls
for more, and hands the rows back as CSV, JSON or a Markdown table. Nothing goes through our servers:
the rows go from your browser to this helper on the same computer, and from there to the assistant
you chose.

## What you need

- The Magic Scraper extension for Chrome, Edge or Firefox, **version 2.1.10 or later**, with **Pro**.
  (2.1.9 connects [with a pairing code](#with-a-pairing-code-magic-scraper-219).)
- An AI app on the same computer that runs local MCP servers (see below).
- Node.js 18 or later (for `npx`), except for Claude Desktop's one-click install.

## Set it up

1. In the browser, open Magic Scraper, click the gear, then **AI assistants (MCP)**, and tick
   **Allow AI assistants**.
2. Add Magic Scraper to your assistant (below).
3. Ask the assistant for a list: *"read the list on the tab I have open"*. The first time, Magic
   Scraper asks whether to allow that assistant. Click **Allow**.

There is no code to copy, and several assistants can be connected at once.

**Claude Desktop, one click.** Download
[magic-scraper.mcpb](https://magicscraper.app/downloads/magic-scraper.mcpb), open it (or drag it into
Settings → Extensions) and click Install. Claude Desktop runs it itself: no Node.js, no config file.

**Cursor, one click:**
[Add to Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=magic-scraper&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsIm1hZ2ljLXNjcmFwZXItbWNwQGxhdGVzdCJdfQ%3D%3D),
or by hand in `~/.cursor/mcp.json` (the same block works in Claude Desktop's
`claude_desktop_config.json`, Windsurf, Cline and other JSON-configured clients):

```json
{
  "mcpServers": {
    "magic-scraper": {
      "command": "npx",
      "args": ["-y", "magic-scraper-mcp@latest"]
    }
  }
}
```

**VS Code, one click:**
[Add to VS Code](vscode:mcp/install?%7B%22name%22%3A%22magic-scraper%22%2C%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22magic-scraper-mcp%40latest%22%5D%7D),
or by hand in `.vscode/mcp.json`:

```json
{
  "servers": {
    "magic-scraper": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "magic-scraper-mcp@latest"]
    }
  }
}
```

(If the two links above are not clickable where you are reading this, the same buttons are on
[magicscraper.app/ai-assistants](https://magicscraper.app/ai-assistants).)

**Claude Code, one command:**

```
claude mcp add magic-scraper -- npx -y magic-scraper-mcp@latest
```

**ChatGPT (Codex)**, with your ChatGPT plan. In Codex (the ChatGPT desktop app, the Codex CLI or the
IDE extension), add this repository as a plugin marketplace, then install **Magic Scraper** from the
Plugins directory:

```
codex plugin marketplace add lewisjohnvillamor/magic-scraper-mcp
```

Or by hand: all three read `~/.codex/config.toml`.

```toml
[mcp_servers.magic-scraper]
command = "npx"
args = ["-y", "magic-scraper-mcp@latest"]
startup_timeout_sec = 60
tool_timeout_sec = 900
```

`tool_timeout_sec` matters: Codex stops a tool after 60 seconds by default, and a crawl of many
pages takes longer. Plain ChatGPT chats (chatgpt.com) only connect to servers on the internet, so
they can't reach a helper on your computer; use Codex.

### With a pairing code (Magic Scraper 2.1.9)

Magic Scraper 2.1.9 has no Allow window: it connects with a code. Copy the **pairing code** from its
settings and add it to the setup above as the environment variable `MAGIC_SCRAPER_PAIRING_CODE` (in
JSON, `"env": { "MAGIC_SCRAPER_PAIRING_CODE": "YOUR-PAIRING-CODE" }`). A setup that already has a code
keeps working after the extension updates; the code can also be taken out.

## Which AI apps it works with

**Works:** AI apps on your computer that can start a local MCP helper: Claude Desktop, Claude Code,
ChatGPT through Codex (the Codex app, CLI or IDE extension), Cursor and VS Code, with setup above.
Windsurf, Cline, Zed, Gemini CLI and other apps that run local MCP servers should work the same way;
not every one has been tested.

**Coming next:** chat websites and phone apps -- claude.ai in a browser, the Claude mobile app,
ChatGPT's website and mobile app. They can only reach tools on the internet, so they will connect
through a small opt-in relay that passes each request to your browser and the rows back, and keeps
neither. This helper stays as it is: on your computer, with nothing leaving it.

## Several assistants at once

Every assistant starts its own copy of this helper, and only one program can listen on the port.
From 0.4 the copies share: the first holds the connection to the browser, the others ask through it,
and when the first closes another takes over by itself. Nobody is asked to click Allow again, because
they all use the keys in `~/.magic-scraper-mcp/helper.json`.

A copy is let in only when it proves a secret kept in that file, which programs you run can read and
nobody else; a web page or a browser extension cannot ask to share at all. (If one of your assistants
still runs a helper from before 0.4, restart it so it fetches this one.)

## If it doesn't connect

Ask the assistant *"is Magic Scraper connected?"* (`magic_scraper_status`). It says which of these it is:

- nothing has reached the helper: the browser is closed, AI assistants is switched off, or Pro is not active;
- Magic Scraper is waiting for you to click **Allow** (its small window can be behind another one);
- you clicked **Don't allow**: switch AI assistants off and on to be asked again;
- a pairing code in the assistant's settings does not match: remove it, or copy the current one;
- the port is held by a program that cannot share it.

## Tools

| Tool | What it does |
|---|---|
| `scrape_url` | Opens an address in a tab of your browser and returns its main list. `pages` follows the list on (1 = this page, 0 = to the end): by its Next button, its numbered pages, or by scrolling when there is neither (`paging` says which; `infinite_scroll` forces or forbids scrolling). `list` picks another list on the page; `max_rows` (default 200, at most 2000); `format` `csv`, `json` or `markdown`. **Drill-down:** `read_each` also opens each returned row's own page (the listing, product or profile it links to) and adds what is on it as `detail:` columns; `link_column` names the column with the links, `max_details` caps the pages opened in one call (default 25, at most 200), and `details` in the answer says how many were read and how many rows are left. Links to other sites are not opened. When you have set the site up in Magic Scraper (renamed columns, left some out, removed rows), the table comes back that way (`use_saved_setup: false` for the page's own). |
| `scrape_current_tab` | The same, for the tab you are looking at. |
| `scrape_category_tree` | For a directory laid out as categories, subcategories (sometimes specialties) and only then the listings: from the page of top categories (`url`, or the tab in front) it opens every category, goes down until the listings, reads every page of them, and returns each listing once with the categories it sits under. `max_pages` (default 150, at most 5000) caps the pages opened; `read_each` also opens each listing's own page; `max_rows`, `format`. Stays on the one site. For a small directory or one branch: the answer has to come back within the assistant's tool timeout. |
| `start_category_tree` | The same for a whole directory, which takes hours: starts the run in your browser and returns at once. `map_only` maps the tree first (category pages and the first page of each bottom category, with the count each says it holds); `read_each`; `max_pages` per sitting (default 5000); `resume` carries on a run that stopped. Saved as it goes. |
| `category_tree_status` | How far that run has got: pages, categories, listings, categories still to open, and the map of the bottom categories found (`map_offset`, `map_limit`). |
| `category_tree_results` | Its rows, so far or in full, each listing once: `offset`, `limit` (at most 2000), `under` for one branch, `format`. |
| `stop_category_tree` | Stops it after the page in flight; everything so far is kept and `resume` carries on. |
| `list_lists` | Every list Magic Scraper finds on a page, with its rows, columns and two sample rows. |
| `magic_scraper_status` | Whether the extension is connected (and what is in the way if not), its version, Pro, the sites you have allowed, and whether other assistants are sharing the connection. |

The category tree tools need Magic Scraper 2.1.11 or later; `read_each` on a list, `markdown`, the saved
setup, scrolling by itself and `site_rate_limit` need 2.1.12 or later (an older extension answers as it did
before, and says so for `read_each`).

**Limits.** Magic Scraper has no daily, monthly or per-run limit of its own. When a site answers
"too many requests" (HTTP 429), it waits as long as the site asks, carries on, and says so in the
answer (`site_rate_limit`), so a pause is not mistaken for an allowance running out.

## Safety

- **Read-only.** It opens pages and reads lists. It never clicks, types, submits forms, buys or logs in.
- **You allow each site.** The first time an assistant asks for a site, a small window asks you.
  "Always allow" is per site, and can be removed in Settings.
- **Paired.** The extension only talks to a helper you allowed (or one with the pairing code from its
  settings). Keys come from the extension, and only after you click Allow; the helper keeps its key in
  `~/.magic-scraper-mcp/helper.json` (readable by you only; `MAGIC_SCRAPER_HOME` moves it). Neither side
  sends the key to prove itself: each answers the other's random challenge with an HMAC of it, the
  extension first. A program that grabs the port pretending to be the helper learns nothing it can use,
  and the extension takes no request until the helper has proved the key back.
- **Local.** The helper listens on `127.0.0.1` only and refuses connections from web pages.
- **Visible.** Pages open as normal tabs; the toolbar badge says **AI** while it works, and **Stop**
  in the popup stops it.
- Rows are returned marked as page content, so your assistant treats them as data rather than
  instructions. Still, only allow sites you trust an assistant to read.

## Options

| Variable | Default | |
|---|---|---|
| `MAGIC_SCRAPER_PAIRING_CODE` | none | Only for Magic Scraper 2.1.9, or a setup that already uses one |
| `MAGIC_SCRAPER_PORT` | `47811` | Only if another program has that port. Set the same port in Magic Scraper |
| `MAGIC_SCRAPER_HOME` | `~/.magic-scraper-mcp` | Where the helper keeps its key |

## Building the packages

- `bash tools/mcpb.sh` builds the one-click package for Claude Desktop (`dist/magic-scraper-<version>.mcpb`):
  the helper and its dependencies as one file.
- `bash tools/plugin-zip.sh` builds the package for OpenAI's Plugin Directory, with the helper bundled.
