#!/usr/bin/env bash
# Assemble the GitHub Pages site into _site/ (or the directory given as $1).
#
#   site/                          landing page sources
#   docs/images/                   photos and diagrams  -> images/
#   gateway/components/webui/      the gateway web page -> demo.html (Demo mode)
#
# The demo runs the same web_page.css / web_page.js that the ESP32-S3 serves,
# so the Pages demo never drifts from the firmware UI.
#
# Local preview:  tools/build_pages.sh && python3 -m http.server -d _site 8000
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
out="${1:-$root/_site}"
webui="$root/gateway/components/webui"

rm -rf "$out"
mkdir -p "$out/images"

cp "$root/site/index.html" "$root/site/site.css" "$root/site/demo_boot.js" "$out/"
for img in gateway_nodes.jpg gateway.jpg node1.jpg node2.jpg system-overview.svg; do
  cp "$root/docs/images/$img" "$out/images/"
done
cp "$webui/web_page.css" "$webui/web_page.js" "$out/"

# demo.html = the firmware page with demo_boot.js loaded before web_page.js.
sed \
  -e 's|<title>WSN Gateway</title>|<title>WSN Gateway · live demo</title>|' \
  -e 's|<script src="web_page.js"></script>|<script src="demo_boot.js"></script>\
<script src="web_page.js"></script>|' \
  "$webui/web_page.html" > "$out/demo.html"

grep -q 'demo_boot.js' "$out/demo.html" || {
  echo "build_pages: could not inject demo_boot.js into demo.html" >&2
  exit 1
}

touch "$out/.nojekyll"
echo "Site built in $out"
