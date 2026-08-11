# Ruang AI

Aplikasi Next.js untuk memakai Ollama yang berjalan pada PC AI server lain di jaringan lokal. Browser hanya berkomunikasi dengan Next.js; URL Ollama tidak diekspos sebagai environment variable publik.

## Menjalankan di laptop

```bash
cp .env.example .env.local
npm install
npm run dev
```

Buka <http://localhost:3000>. Sesuaikan `OLLAMA_BASE_URL` di `.env.local` dengan IP PC server AI.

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
- Multi-percakapan dengan penyimpanan lokal di browser
- Status koneksi server dan tampilan responsif

Riwayat saat ini disimpan di `localStorage` laptop. PostgreSQL/RAG/autentikasi belum disertakan karena merupakan fase terpisah pada roadmap server.

## Installer Ubuntu satu perintah

Untuk memasang seluruh stack sebagai server produksi di Ubuntu 24.04, lihat [`../INSTALL-UBUNTU.md`](../INSTALL-UBUNTU.md). Bundle memasang Ollama, model, PostgreSQL + pgvector, build Next.js, Nginx, firewall, dan service systemd secara otomatis.
