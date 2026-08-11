#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
OUTPUT_DIR="$ROOT_DIR/dist"
BUNDLE_NAME="ruang-ai-ubuntu-24.04-amd64"
STAGING_DIR="$(mktemp -d)"
trap 'rm -rf -- "$STAGING_DIR"' EXIT

command -v tar >/dev/null 2>&1 || { echo "tar tidak ditemukan" >&2; exit 1; }
mkdir -p "$OUTPUT_DIR"
rm -f "$OUTPUT_DIR/$BUNDLE_NAME.tar.gz"
mkdir -p "$STAGING_DIR/$BUNDLE_NAME"

cp "$ROOT_DIR/install-ai-server.sh" "$ROOT_DIR/install-web-search.sh" \
  "$ROOT_DIR/INSTALL-UBUNTU.md" "$STAGING_DIR/$BUNDLE_NAME/"
rsync -a \
  --exclude node_modules --exclude .next --exclude .git \
  --exclude .env.local --exclude .env.production \
  "$ROOT_DIR/local-ai/" "$STAGING_DIR/$BUNDLE_NAME/local-ai/"
tar -C "$STAGING_DIR" -czf "$OUTPUT_DIR/$BUNDLE_NAME.tar.gz" "$BUNDLE_NAME"

if command -v sha256sum >/dev/null 2>&1; then
  (cd "$OUTPUT_DIR" && sha256sum "$BUNDLE_NAME.tar.gz" >"$BUNDLE_NAME.tar.gz.sha256")
else
  (cd "$OUTPUT_DIR" && shasum -a 256 "$BUNDLE_NAME.tar.gz" >"$BUNDLE_NAME.tar.gz.sha256")
fi

printf 'Bundle dibuat:\n  %s\n  %s\n' \
  "$OUTPUT_DIR/$BUNDLE_NAME.tar.gz" "$OUTPUT_DIR/$BUNDLE_NAME.tar.gz.sha256"
