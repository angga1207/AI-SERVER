# Menjalankan dan Memantau Angga.Ai

Panduan ini digunakan setelah stack Angga.Ai selesai dipasang dengan `install-ai-server.sh`. Service utama terdiri dari aplikasi Next.js, Ollama, PostgreSQL, Nginx, dan opsional SearXNG untuk Web Search.

## 1. Menjalankan seluruh server

Jalankan semua service utama sekaligus:

```bash
sudo systemctl start postgresql ollama ruang-ai nginx
```

Jika Web Search/SearXNG sudah dipasang:

```bash
sudo systemctl start docker
sudo docker start ruang-ai-searxng 2>/dev/null || true
```

Pastikan semua service otomatis berjalan setelah komputer restart:

```bash
sudo systemctl enable postgresql ollama ruang-ai nginx
sudo systemctl enable docker  # hanya jika memakai Web Search
```

Buka aplikasi melalui:

```text
http://IP-SERVER
```

Cari IP server dengan:

```bash
hostname -I
```

## 2. Pemeriksaan cepat seluruh service

```bash
sudo systemctl status postgresql ollama ruang-ai nginx --no-pager
```

Untuk Web Search:

```bash
sudo docker ps --filter name=ruang-ai-searxng
```

Periksa port yang digunakan:

```bash
sudo ss -ltnp | grep -E ':80|:3000|:5432|:11434|:8080'
```

Port normal:

| Port | Komponen | Akses |
|---:|---|---|
| `80` | Nginx/Angga.Ai | Jaringan lokal |
| `3000` | Next.js | Localhost |
| `5432` | PostgreSQL | Localhost |
| `11434` | Ollama | Localhost |
| `8080` | SearXNG | Localhost, opsional |

## 3. Health check

Periksa aplikasi dan koneksi Ollama:

```bash
curl -fsS http://127.0.0.1:3000/api/health
```

Periksa Ollama secara langsung:

```bash
curl -fsS http://127.0.0.1:11434/api/tags
ollama list
ollama ps
```

Periksa PostgreSQL:

```bash
pg_isready
sudo -u postgres psql -c 'SELECT version();'
```

Periksa SearXNG jika digunakan:

```bash
curl -fsS 'http://127.0.0.1:8080/search?q=test&format=json' >/dev/null && echo 'SearXNG sehat'
```

## 4. Restart atau menghentikan server

Untuk menerapkan perubahan source terbaru dari workspace ke server produksi, jalankan dari folder `AI-SERVER`:

```bash
sudo bash deploy-update.sh
```

Perintah ini mempertahankan `.env.production`, menyalin source, memasang dependency, membuat build baru, restart service, dan menjalankan health check. Restart service saja tidak menerapkan perubahan source yang belum di-build.

Restart seluruh komponen setelah perubahan konfigurasi:

```bash
sudo systemctl restart postgresql ollama ruang-ai nginx
```

Restart aplikasi saja setelah build/deploy:

```bash
sudo systemctl restart ruang-ai
```

Menghentikan seluruh stack:

```bash
sudo systemctl stop ruang-ai ollama nginx postgresql
sudo docker stop ruang-ai-searxng 2>/dev/null || true
```

## 5. Memantau penggunaan resource

### Ringkasan CPU, RAM, load, dan proses

```bash
uptime
free -h
df -h
top
```

Tampilan resource per service systemd secara real-time:

```bash
sudo systemd-cgtop
```

Proses Angga.Ai dan Ollama yang memakai resource paling besar:

```bash
ps -eo pid,user,%cpu,%mem,rss,etime,cmd --sort=-%cpu | grep -E 'next-server|ollama|postgres' | head -20
```

`RSS` ditampilkan dalam KiB. Untuk urutan berdasarkan RAM, ganti `--sort=-%cpu` menjadi `--sort=-rss`.

### GPU NVIDIA

```bash
nvidia-smi
watch -n 2 nvidia-smi
```

Kolom penting adalah `Memory-Usage`, `GPU-Util`, suhu, dan proses Ollama. Jika server tidak memakai GPU NVIDIA, perintah ini tidak tersedia.

### Resource SearXNG/Docker

```bash
sudo docker stats ruang-ai-searxng
```

Tekan `Ctrl+C` untuk keluar dari tampilan real-time.

### Ukuran model Ollama

```bash
ollama list
du -sh /usr/share/ollama/.ollama/models 2>/dev/null || sudo du -sh /usr/share/ollama/.ollama/models
```

### Ukuran dan aktivitas PostgreSQL

```bash
sudo -u postgres psql -d ruang_ai -c "SELECT pg_size_pretty(pg_database_size(current_database())) AS database_size;"
sudo -u postgres psql -d ruang_ai -c "SELECT state, count(*) FROM pg_stat_activity GROUP BY state ORDER BY state;"
```

## 6. Memeriksa limit penggunaan akun

Lihat penggunaan seluruh akun:

```bash
sudo -u postgres psql -d ruang_ai -c \
  "SELECT username, usage_count AS used, window_started_at, window_started_at + INTERVAL '6 hours' AS reset_at FROM account_usage ORDER BY username;"
```

Nilai limit dan durasi reset aplikasi diatur pada:

```text
local-ai/src/lib/usage-config.ts
```

Setelah mengubah file konfigurasi tersebut, build dan restart aplikasi:

```bash
cd /opt/ruang-ai
sudo -u ai-server npm run build
sudo systemctl restart ruang-ai
```

## 7. Melihat log dan mencari error

Log aplikasi secara real-time:

```bash
sudo journalctl -u ruang-ai -f
```

Log seluruh service utama dalam 15 menit terakhir:

```bash
sudo journalctl -u ruang-ai -u ollama -u postgresql -u nginx --since '15 minutes ago' --no-pager
```

Log SearXNG:

```bash
sudo docker logs --tail 100 -f ruang-ai-searxng
```

Log boot saat ini untuk service yang gagal:

```bash
sudo systemctl --failed
sudo journalctl -p err -b --no-pager
```

## 8. Pemeriksaan satu perintah

Blok berikut menampilkan status, health check, resource, disk, model, GPU, dan container sekaligus:

```bash
echo '=== SERVICE ==='
systemctl is-active postgresql ollama ruang-ai nginx

echo '=== HEALTH ==='
curl -fsS http://127.0.0.1:3000/api/health || echo 'Health check gagal'

echo '=== MEMORY ==='
free -h

echo '=== DISK ==='
df -h /

echo '=== PROSES UTAMA ==='
ps -eo pid,user,%cpu,%mem,rss,etime,cmd --sort=-%cpu | grep -E 'next-server|ollama|postgres' | head -15

echo '=== MODEL OLLAMA ==='
ollama ps

echo '=== GPU ==='
if command -v nvidia-smi >/dev/null; then nvidia-smi; else echo 'GPU NVIDIA tidak ditemukan'; fi

echo '=== WEB SEARCH ==='
if command -v docker >/dev/null; then sudo docker ps --filter name=ruang-ai-searxng; else echo 'Docker tidak terpasang'; fi
```

## 9. Menjalankan mode development

Bagian ini hanya untuk pengembangan dari source code, bukan service produksi:

```bash
cd /home/airlangga-satria/Documents/AI-SERVER/local-ai
npm install
npm run dev
```

Next.js akan menampilkan URL dan port development di terminal. Pastikan `.env.local`, PostgreSQL, dan Ollama sudah tersedia sebelum menjalankannya.



```
btop

watch -n 1 ollama ps

sudo radeontop

watch -n 2 sensors
```
