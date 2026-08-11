# Installer Satu Perintah Ruang AI

Bundle ini ditujukan untuk **Ubuntu Server/Desktop 24.04 LTS amd64**. Installer memasang paket dasar, SSH, UFW, Node.js 22, Ollama, model AI, PostgreSQL + pgvector, Next.js, Nginx, dan service otomatis saat boot.

## Membuat bundle

Jalankan pada komputer pengembangan:

```bash
bash build-install-bundle.sh
```

Salin `dist/ruang-ai-ubuntu-24.04-amd64.tar.gz` ke PC Ubuntu melalui flashdisk atau SCP.

## Instalasi satu perintah

Di PC Ubuntu yang baru selesai di-install dan sudah terhubung ke internet:

```bash
tar -xzf ruang-ai-ubuntu-24.04-amd64.tar.gz && cd ruang-ai-ubuntu-24.04-amd64 && sudo bash install-ai-server.sh
```

Untuk memilih model atau hostname:

```bash
sudo AI_MODEL=qwen2.5:7b HOST_NAME=ai-rumah bash install-ai-server.sh
```

Installer aman dijalankan ulang untuk memperbaiki/memperbarui instalasi. Password database yang sudah dibuat akan dipertahankan. Log lengkap tersimpan di `/var/log/ruang-ai-install.log`.

## Sesudah instalasi

Buka alamat yang ditampilkan installer, biasanya `http://IP-SERVER`. Service akan otomatis aktif setelah restart.

```bash
sudo systemctl status ruang-ai ollama postgresql nginx
sudo journalctl -u ruang-ai -f
curl http://127.0.0.1/api/health
```

Port Ollama `11434`, Next.js `3000`, dan PostgreSQL `5432` hanya mendengarkan localhost. Port LAN yang dibuka hanya SSH dan HTTP. Jangan melakukan port-forward langsung ke internet; gunakan VPN/tunnel tepercaya bila kelak memerlukan akses remote.

## Batasan versi saat ini

PostgreSQL dan pgvector sudah disiapkan, tetapi aplikasi saat ini masih menyimpan percakapan di `localStorage` browser. Integrasi riwayat chat, login, upload dokumen, dan RAG ke database memerlukan implementasi aplikasi pada fase berikutnya.

RX 580 tidak otomatis dipaksa memakai ROCm. Ollama akan memakai backend yang berhasil dideteksi dan tetap dapat berjalan melalui CPU. Periksa hasil deteksi dengan:

```bash
sudo journalctl -u ollama -n 100 --no-pager
```

## Web Search opsional

Setelah instalasi utama berhasil, pasang mesin pencari SearXNG lokal dan aktifkan
tombol **Web** pada aplikasi dengan:

```bash
sudo bash install-web-search.sh
```

SearXNG hanya mendengarkan di `127.0.0.1:8080`; browser LAN tetap mengakses
aplikasi melalui Nginx pada port 80. Hasil pencarian berasal dari internet dan
ditambahkan ke konteks Ollama dengan daftar sumber yang dapat diklik.
