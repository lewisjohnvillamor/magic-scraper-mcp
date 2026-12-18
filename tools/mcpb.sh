#!/usr/bin/env bash
# Builds the one-click package for Claude Desktop (an MCP Bundle, .mcpb):
# the helper and its dependencies as one file, a manifest and the icon.
# Claude Desktop runs it with its own Node, so the user installs nothing
# else: they open the file, click Install, and click Allow in Magic Scraper.
#   bash tools/mcpb.sh          ->  dist/magic-scraper-<version>.mcpb
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./package.json').version")
mv=$(node -p "require('./mcpb/manifest.json').version")
[ "$version" = "$mv" ] || { echo "package.json is $version but mcpb/manifest.json is $mv" >&2; exit 1; }
# every tool the helper registers must be in the manifest, and no others
node -e "
const src = require('fs').readFileSync('index.js', 'utf8');
const have = [...src.matchAll(/registerTool\('([a-z_]+)'/g)].map((m) => m[1]).sort().join();
const said = require('./mcpb/manifest.json').tools.map((t) => t.name).sort().join();
if (have !== said) { console.error('manifest tools differ from the helper:\n  helper   ' + have + '\n  manifest ' + said); process.exit(1); }
"
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
root="$work/magic-scraper"
mkdir -p "$root/server"
cp mcpb/manifest.json "$root/manifest.json"
cp plugins/magic-scraper/assets/icon.png "$root/icon.png"
cp LICENSE "$root/LICENSE"
# One file: no node_modules to unpack, and nothing fetched when it runs.
# ws's two optional native add-ons are left out; it works without them.
npx --yes esbuild@0.28.2 index.js --bundle --platform=node --format=esm --target=node18 \
  --external:bufferutil --external:utf-8-validate --log-level=warning \
  --banner:js="import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" \
  --outfile="$root/server/index.js"
printf '{ "type": "module", "private": true }\n' > "$root/server/package.json"
mkdir -p dist
out="dist/magic-scraper-$version.mcpb"
rm -f "$out"
(cd "$root" && zip -qr -X "$OLDPWD/$out" .)
echo "$out: $(unzip -l "$out" | tail -1 | awk '{print $2}') files, $(du -h "$out" | cut -f1)"
