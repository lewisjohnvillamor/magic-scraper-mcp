# magic-scraper-mcp

[![npm](https://img.shields.io/npm/v/magic-scraper-mcp?logo=npm&label=npm)](https://www.npmjs.com/package/magic-scraper-mcp) [![MCP Registry](https://img.shields.io/badge/MCP_Registry-listed-000000?logo=modelcontextprotocol)](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.lewisjohnvillamor/magic-scraper)

Let **Claude, ChatGPT (Codex), Cursor, VS Code** or any MCP client read lists from web pages through
[Magic Scraper](https://magicscraper.app), in **your own browser**.

Ask your assistant *"get every listing on this directory into a table"* and Magic Scraper opens the
page in a tab of your browser, finds the list, follows Next / Load more / numbered pages, and hands
the rows back as CSV or JSON. Nothing goes through our servers: the rows go from your browser to this
helper on the same computer, and from there to the assistant you chose.

## What you need

- The Magic Scraper extension for Chrome, Edge or Firefox, **version 2.1.9 or later** (2.1.10 or later to
  pair by approval, without a code), with **Pro**.
- Node.js 18 or later (for `npx`).
- An AI app on the same computer that runs local MCP servers (see below).

## Which AI apps it works with

**Works:** AI apps on your computer that can start a local MCP helper: Claude Desktop, Claude Code,
ChatGPT through Codex (the Codex app, CLI or IDE extension), Cursor and VS Code, with setup below.
Windsurf, Cline, Zed, Gemini CLI and other apps that run local MCP servers should work the same way;
not every one has been tested.

**Not yet:** chat websites and phone apps -- claude.ai in a browser, the Claude mobile app, ChatGPT's
website and mobile app, Gemini on the web. They can only reach tools on the internet, and this helper
deliberately runs on your computer: the rows go from your browser to the AI app beside it, and nowhere
else. We are working out whether those can be supported without sending your data through a server.

## ChatGPT (Codex) as a plugin

In Codex (the ChatGPT desktop app, the Codex CLI or the IDE extension), add this repository as a
plugin marketplace, then install **Magic Scraper** from the Plugins directory:

```
codex plugin marketplace add lewisjohnvillamor/magic-scraper-mcp
```

No config file and no code: the first time it starts, Magic Scraper (2.1.10 or later, with AI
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
      "args": ["-y", "magic-scraper-mcp@latest"],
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
      "args": ["-y", "magic-scraper-mcp@latest"],
      "env": { "MAGIC_SCRAPER_PAIRING_CODE": "YOUR-PAIRING-CODE" }
    }
  }
}
```

**Claude Code:**

```
claude mcp add magic-scraper -e MAGIC_SCRAPER_PAIRING_CODE=YOUR-PAIRING-CODE -- npx -y magic-scraper-mcp@latest
```

**ChatGPT (Codex)**, with your ChatGPT plan: Codex in the ChatGPT desktop app, the Codex CLI and the
Codex IDE extension all read `~/.codex/config.toml`. Add:

```toml
[mcp_servers.magic-scraper]
command = "npx"
args = ["-y", "magic-scraper-mcp@latest"]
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

**Without the code.** Leave `MAGIC_SCRAPER_PAIRING_CODE` out and Magic Scraper 2.1.10 or later asks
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
| `scrape_category_tree` | For a directory laid out as categories, subcategories (sometimes specialties) and only then the listings: from the page of top categories (`url`, or the tab in front) it opens every category, goes down until the listings, reads every page of them, and returns each listing once with the categories it sits under. `max_pages` (default 150, at most 5000) caps the pages opened; `read_each` also opens each listing's own page; `max_rows`, `format`. Stays on the one site. For a small directory or one branch: the answer has to come back within the assistant's tool timeout. |
| `start_category_tree` | The same for a whole directory, which takes hours: starts the run in your browser and returns at once. `map_only` maps the tree first (category pages and the first page of each bottom category, with the count each says it holds); `read_each`; `max_pages` per sitting (default 5000); `resume` carries on a run that stopped. Saved as it goes. |
| `category_tree_status` | How far that run has got: pages, categories, listings, categories still to open, and the map of the bottom categories found (`map_offset`, `map_limit`). |
| `category_tree_results` | Its rows, so far or in full, each listing once: `offset`, `limit` (at most 2000), `under` for one branch, `format`. |
| `stop_category_tree` | Stops it after the page in flight; everything so far is kept and `resume` carries on. |

The category tree tools need Magic Scraper 2.1.11 or later.
| `list_lists` | Every list Magic Scraper finds on a page, with its rows, columns and two sample rows. |
| `magic_scraper_status` | Whether the extension is connected, its version, Pro, and the sites you have allowed. |

## Safety

- **Read-only.** It opens pages and reads lists. It never clicks, types, submits forms, buys or logs in.
- **You allow each site.** The first time an assistant asks for a site, a small window asks you.
  "Always allow" is per site, and can be removed in Settings.
- **Paired.** The extension only talks to a helper with the pairing code shown in its settings. The
  helper listens on `127.0.0.1` only and refuses connections from web pages.
- **Visible.** Pages open as normal tabs; the toolbar badge says **AI** while it works, and **Stop**
  in the popup stops it.
- Rows are returned marked as page content, so your assistant treats them as data rather than
  instructions. Still, only allow sites you trust an assistant to read.

## Options

| Variable | Default | |
|---|---|---|
| `MAGIC_SCRAPER_PAIRING_CODE` | (required) | From Magic Scraper's settings |
| `MAGIC_SCRAPER_PORT` | `47811` | Only if that port is taken. The extension uses 47811 |

Only one copy of the helper can listen on the port. If two assistants both start it, the second
reports that the port is in use.
