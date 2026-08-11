#!/usr/bin/env bash
set -Eeuo pipefail

APP_USER="ai-server"
APP_DIR="${APP_DIR:-/opt/ruang-ai}"
SEARXNG_DIR="${SEARXNG_DIR:-/opt/searxng}"
SEARXNG_PORT="${SEARXNG_PORT:-8080}"
SOURCE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)/local-ai"

export DEBIAN_FRONTEND=noninteractive
export APT_LISTCHANGES_FRONTEND=none
export NEEDRESTART_MODE=a

log() { printf '\n\033[1;34m[WEB SEARCH]\033[0m %s\n' "$*"; }
die() { printf '\n\033[1;31m[ERROR]\033[0m %s\n' "$*" >&2; exit 1; }
apt_get() { apt-get -o Dpkg::Use-Pty=0 "$@" </dev/null; }

[[ "$EUID" -eq 0 ]] || die "Jalankan dengan sudo: sudo bash install-web-search.sh"
[[ -f "$SOURCE_DIR/package.json" ]] || die "Source aplikasi local-ai tidak ditemukan."
[[ -f "$APP_DIR/.env.production" ]] || die "Ruang AI belum terpasang di $APP_DIR."
[[ "$SEARXNG_PORT" =~ ^[0-9]+$ ]] || die "SEARXNG_PORT harus berupa angka."

log "Memasang Docker Engine dari repositori Ubuntu"
apt_get update
apt_get install -y docker.io ca-certificates curl rsync
systemctl enable --now docker

log "Menyiapkan SearXNG lokal"
install -d -m 0750 "$SEARXNG_DIR/config" "$SEARXNG_DIR/data"
SETTINGS_FILE="$SEARXNG_DIR/config/settings.yml"
if [[ -f "$SETTINGS_FILE" ]]; then
  SECRET_KEY="$(sed -n 's/^  secret_key: "\(.*\)"/\1/p' "$SETTINGS_FILE" | head -1)"
fi
SECRET_KEY="${SECRET_KEY:-$(openssl rand -hex 32)}"
cat >"$SETTINGS_FILE" <<EOF
use_default_settings: true

general:
  debug: false
  instance_name: "Ruang AI Search"

search:
  safe_search: 1
  autocomplete: ""
  formats:
    - html
    - json

server:
  secret_key: "${SECRET_KEY}"
  limiter: false
  image_proxy: false
EOF
chmod 0600 "$SETTINGS_FILE"

docker pull docker.io/searxng/searxng:latest
if docker container inspect ruang-ai-searxng >/dev/null 2>&1; then
  docker container rm -f ruang-ai-searxng
fi
docker run -d \
  --name ruang-ai-searxng \
  --restart unless-stopped \
  -p "127.0.0.1:${SEARXNG_PORT}:8080" \
  -v "$SEARXNG_DIR/config:/etc/searxng:rw" \
  -v "$SEARXNG_DIR/data:/var/cache/searxng:rw" \
  docker.io/searxng/searxng:latest

for attempt in {1..30}; do
  if curl -fsS --get "http://127.0.0.1:${SEARXNG_PORT}/search" \
    --data-urlencode "q=Ubuntu" --data "format=json" >/tmp/ruang-ai-search-test.json; then
    break
  fi
  (( attempt == 30 )) && die "SearXNG tidak siap. Periksa: sudo docker logs ruang-ai-searxng"
  sleep 2
done

log "Mengaktifkan Web Search dan membangun ulang Ruang AI"
ENV_FILE="$APP_DIR/.env.production"
if grep -q '^SEARXNG_BASE_URL=' "$ENV_FILE"; then
  sed -i "s|^SEARXNG_BASE_URL=.*|SEARXNG_BASE_URL=http://127.0.0.1:${SEARXNG_PORT}|" "$ENV_FILE"
else
  printf '\nSEARXNG_BASE_URL=http://127.0.0.1:%s\nWEB_SEARCH_TIMEOUT_MS=15000\nWEB_SEARCH_RESULT_LIMIT=6\n' "$SEARXNG_PORT" >>"$ENV_FILE"
fi

rsync -a --delete \
  --exclude node_modules --exclude .next --exclude .git --exclude '.env*' \
  "$SOURCE_DIR/" "$APP_DIR/"
chown -R "$APP_USER:$APP_USER" "$APP_DIR"
chmod 0600 "$ENV_FILE"
runuser -u "$APP_USER" -- bash -lc "cd '$APP_DIR' && npm ci && npm run build && npm prune --omit=dev"
systemctl restart ruang-ai

log "Memeriksa hasil instalasi"
for attempt in {1..30}; do
  if curl -fsS http://127.0.0.1/api/health >/dev/null && \
    curl -fsS http://127.0.0.1/api/models | grep -q '"webSearchEnabled":true'; then
    break
  fi
  (( attempt == 30 )) && die "Aplikasi aktif, tetapi Web Search belum terdeteksi. Periksa log ruang-ai."
  sleep 2
done

printf '\n\033[1;32mWeb Search berhasil dipasang dan aktif.\033[0m\n'
printf 'Buka kembali Ruang AI lalu aktifkan tombol Web sebelum mengirim pesan.\n'
printf 'Status pencari: sudo docker ps --filter name=ruang-ai-searxng\n'
printf 'Log pencari   : sudo docker logs -f ruang-ai-searxng\n\n'
