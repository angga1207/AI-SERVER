#!/usr/bin/env bash
set -Eeuo pipefail

SOURCE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)/local-ai"
APP_DIR="${APP_DIR:-/opt/ruang-ai}"
APP_USER="${APP_USER:-ai-server}"
APP_PORT="${APP_PORT:-3000}"

die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
log() { printf '\n[Angga.Ai] %s\n' "$*"; }

[[ "$EUID" -eq 0 ]] || die "Jalankan dengan sudo: sudo bash deploy-update.sh"
[[ -f "$SOURCE_DIR/package.json" ]] || die "Source aplikasi tidak ditemukan: $SOURCE_DIR"
[[ -f "$APP_DIR/.env.production" ]] || die "Konfigurasi produksi tidak ditemukan: $APP_DIR/.env.production"
id -u "$APP_USER" >/dev/null 2>&1 || die "User service tidak ditemukan: $APP_USER"

log "Menghentikan aplikasi"
systemctl stop ruang-ai

log "Menyalin source terbaru tanpa menimpa konfigurasi produksi"
rsync -a --delete \
  --exclude node_modules \
  --exclude .next \
  --exclude .git \
  --exclude '.env*' \
  "$SOURCE_DIR/" "$APP_DIR/"
chown -R "$APP_USER:$APP_USER" "$APP_DIR"
chmod 0600 "$APP_DIR/.env.production"

log "Memasang dependency dan membuat production build"
runuser -u "$APP_USER" -- bash -lc "cd '$APP_DIR' && npm ci && npm run build && npm prune --omit=dev"

log "Menjalankan aplikasi terbaru"
systemctl start ruang-ai

log "Menunggu health check"
for attempt in {1..30}; do
  if curl -fsS "http://127.0.0.1:${APP_PORT}/api/health" >/tmp/angga-ai-health.json; then
    printf 'Health: '
    cat /tmp/angga-ai-health.json
    printf '\n'
    systemctl status ruang-ai --no-pager | sed -n '1,12p'
    printf '\nUpdate Angga.Ai berhasil. Buka ulang aplikasi dengan hard refresh (Ctrl+Shift+R).\n'
    exit 0
  fi
  sleep 2
done

journalctl -u ruang-ai -n 80 --no-pager >&2
die "Health check gagal setelah update. Periksa log di atas."
