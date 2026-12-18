#!/usr/bin/env bash
# Builds the ChatGPT plugin ZIP for the OpenAI Plugin Directory (desktop-only, local MCP):
# plugins/magic-scraper/ plus the helper itself in server/, with its production
# dependencies, run with node from ${PLUGIN_ROOT} -- OpenAI asks for the server and its
# dependencies inside the package. (The GitHub marketplace entry runs npx instead.)
#   bash tools/plugin-zip.sh          ->  dist/magic-scraper-chatgpt-plugin-<version>.zip
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./package.json').version")
pv=$(node -p "require('./plugins/magic-scraper/plugin.json').version")
[ "$version" = "$pv" ] || { echo "package.json is $version but plugin.json is $pv" >&2; exit 1; }
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
root="$work/magic-scraper"
cp -R plugins/magic-scraper "$root"
mkdir -p "$root/server"
cp index.js drill.js workflows.js assistant.js calendar.js desktop.js worker.js exporters.js package.json package-lock.json LICENSE README.md "$root/server/"
(cd "$root/server" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error)
cat > "$root/mcp.json" <<'J'
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
  "mcpServers": {
    "magic-scraper": {
      "type": "stdio",
      "command": "node",
      "args": ["${PLUGIN_ROOT}/server/index.js"],
      "cwd": "${PLUGIN_ROOT}"
    }
  }
}
J
mkdir -p dist
out="dist/magic-scraper-chatgpt-plugin-$version.zip"
rm -f "$out"
(cd "$root" && zip -qr -X "$OLDPWD/$out" .)
echo "$out: $(unzip -l "$out" | tail -1 | awk '{print $2}') files, $(du -h "$out" | cut -f1)"
