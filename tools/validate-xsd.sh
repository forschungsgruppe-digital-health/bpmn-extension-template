#!/usr/bin/env bash
#
# Validates the BPMN core of each diagram against the official BPMN 2.0 schema that
# comes with bpmn-moddle. It does not check the data in <extensionElements>: the
# round-trip, xsd:ext and the lint plugin do.
#
#   bash tools/validate-xsd.sh                       # all of examples/
#   bash tools/validate-xsd.sh diagrams/order.bpmn   # npm run xsd -- <path>...
#
# How paths are read: tools/lib/diagrams.mjs. A path that does not exist or holds no
# diagram fails, and so does an empty examples/.
#
# Needs bash 3.2 or later, node, xmllint (libxml2-utils) and `npm ci`.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

for arg in "$@"; do
  case "$arg" in
    -*)
      echo "usage: bash tools/validate-xsd.sh [<file or directory>...]  (write a path that starts with \"-\" as ./-name)" >&2
      exit 2
      ;;
  esac
done

XSD="$ROOT/node_modules/bpmn-moddle/resources/bpmn/xsd/BPMN20.xsd"

if ! command -v xmllint >/dev/null 2>&1; then
  echo "xmllint not found. Install libxml2-utils (Debian/Ubuntu) or libxml2 (macOS)." >&2
  exit 1
fi

if [ ! -f "$XSD" ]; then
  echo "BPMN20.xsd not found at $XSD. Run 'npm ci' first." >&2
  exit 1
fi

# The list goes through a file, not a pipe or process substitution, so a
# failing lister stops the script (set -e does not see the exit status of a
# process substitution). NUL-separated, so any file name survives. bash 3.2
# (macOS) has no mapfile, hence the read loop.
list="$(mktemp)"
trap 'rm -f "$list"' EXIT
if [ "$#" -eq 0 ]; then
  cd "$ROOT"
  what="example diagram(s)"
  if ! node tools/lib/diagrams.mjs --print0 examples >"$list"; then
    echo "Could not list the example diagrams under $ROOT/examples/." >&2
    exit 1
  fi
else
  what="diagram(s)"
  # the lister has printed why
  node "$ROOT/tools/lib/diagrams.mjs" --print0 --paths "$@" >"$list" || exit 1
fi
files=()
while IFS= read -r -d '' file; do
  files+=("$file")
done <"$list"

if [ "${#files[@]}" -eq 0 ]; then
  echo "No example diagrams found under $ROOT/examples/." >&2
  exit 1
fi

status=0
for file in "${files[@]}"; do
  echo "XSD core: $file"
  if ! xmllint --noout --schema "$XSD" "$file"; then
    status=1
  fi
done

if [ "$status" -eq 0 ]; then
  echo "All ${#files[@]} $what are BPMN-core conformant."
fi
exit "$status"
