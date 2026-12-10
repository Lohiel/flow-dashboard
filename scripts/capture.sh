#!/usr/bin/env bash
# Capture mental noise: popup for one-line input, append to open-loops.jsonl

set -euo pipefail

# Configuration
LOGS_DIR="$HOME/.local/share/leisure-mode"
OPEN_LOOPS_FILE="$LOGS_DIR/open-loops.jsonl"
DEFAULT_TEXT=""

# Ensure logs directory exists
mkdir -p "$LOGS_DIR"

# Get input via zenity
INPUT=$(zenity --entry \
  --title="Capturar Ruído Mental" \
  --text="Digite um pensamento intrusivo ou ideia para capturar (máx 1 linha):" \
  --entry-text="$DEFAULT_TEXT" \
  --width=400 \
  2>/dev/null)

# Check if user canceled or left empty
if [[ -z "$INPUT" ]]; then
  exit 0
fi

# Append to JSONL file with timestamp
TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
echo "{\"timestamp\":\"$TIMESTAMP\",\"content\":\"$(echo "$INPUT" | sed 's/"/\\"/g')\"}" >> "$OPEN_LOOPS_FILE"

# Optional: notify user that it was captured
notify-send "Ruído Mental Capturado" "\"$INPUT\" salvo em open-loops.jsonl" -t 2000 2>/dev/null || true