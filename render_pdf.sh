#!/usr/bin/env bash
set -e

# Skip during single-chapter renders unless specific files were passed manually
if [ "${QUARTO_PROJECT_RENDER_ALL:-1}" != "1" ] && [ "$#" -eq 0 ]; then
  exit 0
fi

# Ensure Node/npx is on PATH when triggered from RStudio or non-interactive shells
if ! command -v npx >/dev/null 2>&1; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
  export PATH="$HOME/.local/bin:/usr/local/bin:$PATH"
fi

if ! command -v npx >/dev/null 2>&1; then
  echo "Error: npx not found on PATH ($PATH)." >&2
  exit 1
fi

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Pick a guaranteed-free port so leftover servers never cause 404s
PORT=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()')

echo "Starting local static server on 127.0.0.1:$PORT..."
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$PROJECT_ROOT/docs" >/dev/null 2>&1 &
SERVER_PID=$!

cleanup() {
  echo "Stopping server (PID: $SERVER_PID)..."
  kill "$SERVER_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

# Wait until the server is accepting connections and verify it stayed alive
for _ in {1..20}; do
  if ! kill -0 "$SERVER_PID" 2>/dev/null; then
    echo "Error: Local HTTP server exited unexpectedly." >&2
    exit 1
  fi
  if curl -s "http://127.0.0.1:$PORT" >/dev/null 2>&1; then
    break
  fi
  sleep 0.25
done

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

  local encoded_subpath
  encoded_subpath=$(python3 -c 'import urllib.parse, sys; print(urllib.parse.quote(sys.argv[1]))' "$html_subpath")

  echo "Exporting PDF: $output_pdf"
  if npx decktape reveal --size 1920x1080 "http://127.0.0.1:$PORT/$encoded_subpath" "$output_pdf"; then
    echo "Done: $base_name"
  else
    echo "Warning: Failed to export $html_subpath — skipping."
  fi
}

# Render specific .qmd arguments if passed; otherwise export all decks in docs/slides/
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
  if [ ! -d "$PROJECT_ROOT/docs/slides" ]; then
    echo "No docs/slides directory found — nothing to export."
    exit 0
  fi

  echo "Exporting all RevealJS decks in docs/slides/..."
  while IFS= read -r -d '' html_file; do
    echo "----------------------------------------------------"
    export_pdf "$html_file"
  done < <(find "$PROJECT_ROOT/docs/slides" -type f -name "*.html" -not -path "*_files/*" -not -path "*site_libs/*" -print0 | sort -z)
fi

echo "----------------------------------------------------"
echo "All files processed successfully."