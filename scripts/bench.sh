#!/bin/sh
# Measures Pi startup with this extension loaded, using Pi's built-in benchmark mode.
# Requires: python3 and pi on PATH. Usage: sh scripts/bench.sh [runs]
set -eu
DIR="$(cd "$(dirname "$0")" && pwd)"
exec python3 "$DIR/bench.py" "${1:-3}"
