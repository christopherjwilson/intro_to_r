#!/usr/bin/env bash
set -e

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT=8080

# 1. Start background static server from the docs directory
echo "Starting local static server..."
npx serve "$PROJECT_ROOT/docs" -l $PORT > /dev/null 2>&1 &
SERVER_PID=$!

cleanup() {
  echo "Stopping server (PID: $SERVER_PID)..."
  kill "$SERVER_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

sleep 1.5

export_pdf() {
  local html_file="$1"
  local html_subpath="${html_file#$PROJECT_ROOT/docs/}"
  local output_pdf="${html_file%.html}.pdf"
  local base_name
  base_name=$(basename -- "$output_pdf")

  # Only process actual RevealJS decks
  if ! grep -q 'class="reveal"' "$html_file"; then
    echo "Skipping non-RevealJS HTML: $html_subpath"
    return 0
  fi

  echo "Exporting PDF: $output_pdf"
  if npx decktape reveal --size 1920x1080 "http://localhost:$PORT/$html_subpath" "$output_pdf"; then
    echo "Done: $base_name"
  else
    echo "Warning: Failed to export $html_subpath — skipping."
  fi
}

# 2. If specific .qmd files were passed, render them first; otherwise export all HTMLs in docs/slides
if [ "$#" -gt 0 ]; then
  for input_path in "$@"; do
    rel_path="${input_path#$PROJECT_ROOT/}"
    filename=$(basename -- "$rel_path")
    base_name="${filename%.*}"
    dir_name=$(dirname "$rel_path")

    echo "----------------------------------------------------"
    echo "Rendering: $rel_path"
    quarto render "$PROJECT_ROOT/$rel_path"
    export_pdf "$PROJECT_ROOT/docs/$dir_name/$base_name.html"
  done
else
  echo "No specific files passed — exporting all RevealJS decks in docs/slides/..."
  while IFS= read -r -d '' html_file; do
    echo "----------------------------------------------------"
    export_pdf "$html_file"
  done < <(find "$PROJECT_ROOT/docs/slides" -type f -name "*.html" -not -path "*_files/*" -not -path "*site_libs/*" -print0 | sort -z)
fi

echo "----------------------------------------------------"
echo "All files processed successfully."