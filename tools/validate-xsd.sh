#!/usr/bin/env bash
#
# Validate the BPMN *core* of every example diagram against the official
# BPMN 2.0 XSD that ships inside bpmn-moddle.
#
# SCOPE: this checks the standard BPMN structure only. Custom elements under
# <extensionElements> are parsed with processContents="lax" and are NOT
# validated here. Their correctness is covered by the moddle round-trip
# (tools/moddle-roundtrip.mjs) and the bpmnlint plugin.
#
# The diagrams are every one under examples/ that tools/lib/diagrams.mjs finds,
# the discovery rule all checks share (any depth, ".bpmn" in any letter case).
# Paths are resolved relative to this script, so the result does not depend on
# the directory it is run from. It fails if examples/ is missing, cannot be
# listed, or holds no diagram: a check over nothing proves nothing.
#
# Requires: bash 3.2+, node, xmllint (libxml2-utils) and a prior `npm install`.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

XSD="node_modules/bpmn-moddle/resources/bpmn/xsd/BPMN20.xsd"

if ! command -v xmllint >/dev/null 2>&1; then
  echo "xmllint not found. Install libxml2-utils (Debian/Ubuntu) or libxml2 (macOS)." >&2
  exit 1
fi

if [ ! -f "$XSD" ]; then
  echo "BPMN20.xsd not found at $ROOT/$XSD. Run 'npm install' first." >&2
  exit 1
fi

# The list goes through a file, not a pipe or process substitution, so a
# failing lister stops the script (set -e does not see the exit status of a
# process substitution). NUL-separated, so any file name survives. bash 3.2
# (macOS) has no mapfile, hence the read loop.
list="$(mktemp)"
trap 'rm -f "$list"' EXIT
if ! node tools/lib/diagrams.mjs --print0 examples >"$list"; then
  echo "Could not list the example diagrams under $ROOT/examples/." >&2
  exit 1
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
  echo "All ${#files[@]} example diagram(s) are BPMN-core conformant."
fi
exit "$status"
