#!/usr/bin/env bash
set -Eeuo pipefail

# Ruang AI all-in-one installer for Ubuntu 24.04 LTS.
# Run from the extracted bundle: sudo bash install-ai-server.sh

APP_NAME="ruang-ai"
APP_USER="ai-server"
APP_DIR="${APP_DIR:-/opt/ruang-ai}"
APP_PORT="${APP_PORT:-3000}"
AI_MODEL="${AI_MODEL:-llama3.1:8b}"
HOST_NAME="${HOST_NAME:-ai-server}"
DB_NAME="${DB_NAME:-ruang_ai}"
DB_USER="${DB_USER:-ruang_ai}"
SOURCE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)/local-ai"
LOG_FILE="/var/log/ruang-ai-install.log"

export DEBIAN_FRONTEND=noninteractive
export APT_LISTCHANGES_FRONTEND=none
export NEEDRESTART_MODE=a

log() { printf '\n\033[1;34m[RUANG AI]\033[0m %s\n' "$*" | tee -a "$LOG_FILE"; }
die() { printf '\n\033[1;31m[ERROR]\033[0m %s\n' "$*" | tee -a "$LOG_FILE" >&2; exit 1; }
apt_get() { apt-get -o Dpkg::Use-Pty=0 "$@" </dev/null; }
on_error() {
  local exit_code=$?
  printf '\nInstallation failed at line %s (exit %s). See %s\n' "$1" "$exit_code" "$LOG_FILE" >&2
  exit "$exit_code"
}
trap 'on_error $LINENO' ERR

[[ "${EUID}" -eq 0 ]] || die "Jalankan dengan sudo: sudo bash install-ai-server.sh"
[[ -f /etc/os-release ]] || die "Sistem operasi tidak dikenali."
# shellcheck disable=SC1091
. /etc/os-release
[[ "${ID:-}" == "ubuntu" && "${VERSION_ID:-}" == "24.04" ]] || \
  die "Bundle ini mendukung Ubuntu 24.04 LTS (terdeteksi: ${PRETTY_NAME:-unknown})."
[[ "$(dpkg --print-architecture)" == "amd64" ]] || die "Saat ini hanya arsitektur amd64 yang didukung."
[[ -f "$SOURCE_DIR/package.json" && -f "$SOURCE_DIR/package-lock.json" ]] || \
  die "Folder local-ai tidak ditemukan. Ekstrak bundle secara utuh sebelum menjalankan installer."
[[ "$APP_PORT" =~ ^[0-9]+$ ]] || die "APP_PORT harus berupa angka."
[[ "$AI_MODEL" =~ ^[A-Za-z0-9._:/-]+$ ]] || die "Nama AI_MODEL mengandung karakter yang tidak valid."
[[ "$HOST_NAME" =~ ^[A-Za-z0-9][A-Za-z0-9.-]{0,62}$ ]] || die "HOST_NAME tidak valid."
[[ "$DB_NAME" =~ ^[A-Za-z_][A-Za-z0-9_]*$ && "$DB_USER" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || \
  die "DB_NAME/DB_USER hanya boleh berisi huruf, angka, dan underscore."

touch "$LOG_FILE"
chmod 600 "$LOG_FILE"
exec > >(tee -a "$LOG_FILE") 2>&1

if ! command -v curl >/dev/null 2>&1; then
  log "Memasang curl untuk pemeriksaan awal"
  apt_get update
  apt_get install -y ca-certificates curl
fi

log "Memeriksa koneksi internet dan ruang penyimpanan"
curl -fsS --connect-timeout 10 https://ollama.com/ >/dev/null || die "Tidak dapat mengakses internet/ollama.com."
AVAILABLE_KB="$(df --output=avail /opt 2>/dev/null | tail -1 | tr -d ' ')"
[[ "$AVAILABLE_KB" =~ ^[0-9]+$ ]] || die "Tidak dapat membaca ruang disk /opt."
(( AVAILABLE_KB >= 12582912 )) || die "Dibutuhkan minimal 12 GB ruang kosong di /opt (model dapat membutuhkan lebih banyak)."

log "Memasang paket server dasar, firewall, Nginx, dan PostgreSQL"
apt_get update
apt_get install -y ca-certificates curl git openssl rsync build-essential nginx ufw \
  openssh-server postgresql postgresql-contrib software-properties-common
systemctl enable --now ssh nginx postgresql
hostnamectl set-hostname "$HOST_NAME"

log "Memasang pgvector"
PG_MAJOR="$(psql --version | awk '{print $3}' | cut -d. -f1)"
if ! apt-cache show "postgresql-${PG_MAJOR}-pgvector" >/dev/null 2>&1; then
  add-apt-repository -y universe
  apt_get update
fi
apt_get install -y "postgresql-${PG_MAJOR}-pgvector"

log "Memasang Node.js 22 LTS"
if ! command -v node >/dev/null 2>&1 || [[ "$(node -p 'Number(process.versions.node.split(`.`)[0])')" -lt 22 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/nodesource_setup.sh
  bash /tmp/nodesource_setup.sh
  rm -f /tmp/nodesource_setup.sh
  apt_get install -y nodejs
fi
node --version
npm --version

log "Memasang dan menjalankan Ollama"
curl -fsSL https://ollama.com/install.sh -o /tmp/ollama_install.sh
bash /tmp/ollama_install.sh
rm -f /tmp/ollama_install.sh
install -d -m 0755 /etc/systemd/system/ollama.service.d
cat >/etc/systemd/system/ollama.service.d/ruang-ai.conf <<'EOF'
[Service]
Environment="OLLAMA_HOST=127.0.0.1:11434"
Environment="OLLAMA_KEEP_ALIVE=10m"
EOF
systemctl daemon-reload
systemctl enable --now ollama

for attempt in {1..30}; do
  curl -fsS http://127.0.0.1:11434/api/tags >/dev/null && break
  (( attempt == 30 )) && die "Ollama tidak siap. Periksa: journalctl -u ollama -n 100"
  sleep 2
done
log "Mengunduh model ${AI_MODEL} (tahap ini dapat memakan waktu lama)"
ollama pull "$AI_MODEL"

log "Menyiapkan user, database, dan ekstensi vector"
id -u "$APP_USER" >/dev/null 2>&1 || useradd --system --home-dir "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
install -d -o "$APP_USER" -g "$APP_USER" -m 0750 "$APP_DIR"
ENV_FILE="$APP_DIR/.env.production"
if [[ -f "$ENV_FILE" ]]; then
  DB_PASSWORD="$(sed -n 's/^POSTGRES_PASSWORD=//p' "$ENV_FILE" | head -1)"
  SEARXNG_BASE_URL="$(sed -n 's/^SEARXNG_BASE_URL=//p' "$ENV_FILE" | head -1)"
  AUTH_PASSWORD="$(sed -n 's/^AUTH_PASSWORD=//p' "$ENV_FILE" | head -1)"
  AUTH_SECRET="$(sed -n 's/^AUTH_SECRET=//p' "$ENV_FILE" | head -1)"
fi
DB_PASSWORD="${DB_PASSWORD:-$(openssl rand -hex 24)}"
SEARXNG_BASE_URL="${SEARXNG_BASE_URL:-}"
AUTH_PASSWORD="${AUTH_PASSWORD:-$(openssl rand -base64 18 | tr -d '/+=' | head -c 20)}"
AUTH_SECRET="${AUTH_SECRET:-$(openssl rand -hex 32)}"

if ! runuser -u postgres -- psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'" | grep -q 1; then
  runuser -u postgres -- psql -v ON_ERROR_STOP=1 -c "CREATE ROLE \"${DB_USER}\" LOGIN PASSWORD '${DB_PASSWORD}'"
else
  runuser -u postgres -- psql -v ON_ERROR_STOP=1 -c "ALTER ROLE \"${DB_USER}\" PASSWORD '${DB_PASSWORD}'"
fi
if ! runuser -u postgres -- psql -tAc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1; then
  runuser -u postgres -- createdb --owner="$DB_USER" "$DB_NAME"
fi
runuser -u postgres -- psql -v ON_ERROR_STOP=1 -d "$DB_NAME" -c 'CREATE EXTENSION IF NOT EXISTS vector'

log "Menyalin dan membangun aplikasi Next.js"
rsync -a --delete \
  --exclude node_modules --exclude .next --exclude .git --exclude '.env*' \
  "$SOURCE_DIR/" "$APP_DIR/"
cat >"$ENV_FILE" <<EOF
NODE_ENV=production
HOSTNAME=127.0.0.1
PORT=${APP_PORT}
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=${AI_MODEL}
OLLAMA_TIMEOUT_MS=300000
SEARXNG_BASE_URL=${SEARXNG_BASE_URL}
WEB_SEARCH_TIMEOUT_MS=15000
WEB_SEARCH_RESULT_LIMIT=6
AUTH_USERNAME=admin
AUTH_PASSWORD=${AUTH_PASSWORD}
AUTH_SECRET=${AUTH_SECRET}
AUTH_SECURE_COOKIE=false
POSTGRES_DB=${DB_NAME}
POSTGRES_USER=${DB_USER}
POSTGRES_PASSWORD=${DB_PASSWORD}
DATABASE_URL=postgresql://${DB_USER}:${DB_PASSWORD}@127.0.0.1:5432/${DB_NAME}
EOF
chown -R "$APP_USER:$APP_USER" "$APP_DIR"
chmod 0600 "$ENV_FILE"
runuser -u "$APP_USER" -- bash -lc "cd '$APP_DIR' && npm ci && npm run build && npm prune --omit=dev"

log "Membuat service systemd"
cat >/etc/systemd/system/ruang-ai.service <<EOF
[Unit]
Description=Ruang AI Next.js
After=network-online.target ollama.service postgresql.service
Wants=network-online.target
Requires=ollama.service

[Service]
Type=simple
User=${APP_USER}
Group=${APP_USER}
WorkingDirectory=${APP_DIR}
EnvironmentFile=${ENV_FILE}
ExecStart=/usr/bin/npm run start -- --hostname 127.0.0.1 --port ${APP_PORT}
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=${APP_DIR}

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now ruang-ai

log "Mengonfigurasi Nginx dan firewall"
cat >/etc/nginx/sites-available/ruang-ai <<EOF
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;

    client_max_body_size 25m;
    location / {
        proxy_pass http://127.0.0.1:${APP_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_buffering off;
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
    }
}
EOF
rm -f /etc/nginx/sites-enabled/default
ln -sfn /etc/nginx/sites-available/ruang-ai /etc/nginx/sites-enabled/ruang-ai
nginx -t
systemctl reload nginx
ufw allow OpenSSH
ufw allow 80/tcp
ufw --force enable

log "Menjalankan pemeriksaan akhir"
for attempt in {1..30}; do
  curl -fsS "http://127.0.0.1:${APP_PORT}/api/health" >/tmp/ruang-ai-health.json && break
  (( attempt == 30 )) && die "Aplikasi tidak sehat. Periksa: journalctl -u ruang-ai -n 100"
  sleep 2
done
curl -fsS http://127.0.0.1/ >/dev/null
SERVER_IP="$(hostname -I | awk '{print $1}')"

printf '\n\033[1;32m============================================================\n'
printf ' INSTALASI RUANG AI BERHASIL\n'
printf '============================================================\033[0m\n'
printf 'Buka aplikasi : http://%s\n' "${SERVER_IP:-IP-SERVER}"
printf 'Login         : admin\n'
printf 'Kata sandi    : %s\n' "$AUTH_PASSWORD"
printf 'Model utama   : %s\n' "$AI_MODEL"
printf 'Health check  : http://%s/api/health\n' "${SERVER_IP:-IP-SERVER}"
printf 'Status        : sudo systemctl status ruang-ai ollama\n'
printf 'Log aplikasi  : sudo journalctl -u ruang-ai -f\n'
printf 'Log installer : %s\n' "$LOG_FILE"
printf 'Database      : sudah siap untuk integrasi aplikasi (belum dipakai fitur saat ini)\n'
printf 'Catatan       : jangan port-forward Ollama/PostgreSQL ke internet.\n\n'
