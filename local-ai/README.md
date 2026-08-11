# Angga.Ai

Aplikasi Next.js untuk memakai Ollama yang berjalan pada PC AI server lain di jaringan lokal. Browser hanya berkomunikasi dengan Next.js; URL Ollama tidak diekspos sebagai environment variable publik.

## Menjalankan di laptop

```bash
cp .env.example .env.local
npm install
npm run dev
```

Buka <http://localhost:3000>. Sesuaikan `OLLAMA_BASE_URL` di `.env.local` dengan IP PC server AI.
Atur juga `AUTH_USERNAME`, `AUTH_PASSWORD`, dan `AUTH_SECRET` sebelum masuk. Jika belum diatur, mode pengembangan memakai `admin` / `ruang-ai`.

## Persiapan PC server AI

Ollama harus mendengarkan pada interface LAN dan firewall hanya mengizinkan koneksi dari jaringan/perangkat tepercaya. Contoh konfigurasi systemd:

```ini
[Service]
Environment="OLLAMA_HOST=0.0.0.0:11434"
```

Setelah mengubah konfigurasi:

```bash
sudo systemctl daemon-reload
sudo systemctl restart ollama
ollama pull llama3.1:8b
```

Jangan meneruskan port `11434` ke internet. Untuk akses dari luar rumah, gunakan VPN seperti Tailscale dan batasi firewall ke interface VPN.

## Fitur

- Streaming respons Ollama melalui Route Handler Next.js
- Daftar model otomatis dari server Ollama
- Markdown, tabel GFM, dan code block
- Stop generation dan regenerate
- Multi-percakapan dengan penyimpanan PostgreSQL per akun
- Status koneksi server dan tampilan responsif
- Login dengan sesi aman berbasis cookie `HttpOnly`
- Registrasi akun dengan kata sandi yang di-hash menggunakan `scrypt`
- Limit permintaan per akun dengan reset otomatis berbasis PostgreSQL

Riwayat dan pesan percakapan disimpan di tabel PostgreSQL `conversations` dan `conversation_messages` secara terpisah untuk setiap akun. Akun hasil registrasi disimpan di tabel `app_users`; seluruh tabel dibuat otomatis menggunakan koneksi `DATABASE_URL`. RAG belum disertakan karena merupakan fase terpisah pada roadmap server.

Limit penggunaan dapat diubah di `src/lib/usage-config.ts` melalui `USAGE_LIMIT` dan `USAGE_RESET_HOURS`. Nilai default adalah 50 permintaan per akun dan reset setiap 6 jam.

## Installer Ubuntu satu perintah

Untuk memasang seluruh stack sebagai server produksi di Ubuntu 24.04, lihat [`../INSTALL-UBUNTU.md`](../INSTALL-UBUNTU.md). Bundle memasang Ollama, model, PostgreSQL + pgvector, build Next.js, Nginx, firewall, dan service systemd secara otomatis.
