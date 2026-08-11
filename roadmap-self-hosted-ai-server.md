# Roadmap Self-Hosted AI Server
## Ryzen 5 5600 + RAM 16 GB + Radeon RX 580 8 GB + SSD 128 GB + Ubuntu 24.04

## 1. Tujuan Proyek

Membangun server AI pribadi/self-hosted yang berjalan di PC sendiri menggunakan:

- **OS:** Ubuntu 24.04 LTS
- **CPU:** AMD Ryzen 5 5600
- **RAM:** 16 GB
- **GPU:** AMD Radeon RX 580 8 GB
- **Storage:** SSD SATA 128 GB
- **AI Runtime:** Ollama
- **LLM awal:** Llama 7B–8B class, quantized
- **Backend:** Next.js
- **Frontend:** Next.js + React + TypeScript
- **Database:** PostgreSQL
- **Vector search/RAG:** PostgreSQL + pgvector
- **Reverse proxy:** Nginx
- **Deployment:** Docker pada tahap lanjutan
- **Akses awal:** Localhost/LAN
- **Akses internet:** Tahap akhir, menggunakan VPN/tunnel bila diperlukan

### Target akhir

PC menjadi private AI server yang dapat:

1. Menjalankan LLM secara lokal.
2. Menyediakan API AI melalui Next.js.
3. Menyediakan web chat seperti chatbot.
4. Menyimpan conversation history.
5. Membaca dokumen melalui RAG.
6. Melakukan vector search.
7. Diakses dari perangkat lain di jaringan rumah.
8. Pada tahap akhir, dapat diakses secara remote tanpa harus bergantung pada IP public langsung.

---

# 2. Arsitektur Target

```text
                         INTERNET
                            │
                     Tahap lanjutan
                            │
                  ┌─────────▼─────────┐
                  │ VPN / Tunnel / CDN│
                  └─────────┬─────────┘
                            │
                            ▼
┌────────────────────────────────────────────────────┐
│                    AI SERVER                       │
│                                                    │
│                  Ubuntu 24.04 LTS                  │
│                                                    │
│   ┌──────────────────┐                             │
│   │     Next.js      │                             │
│   │ Frontend + API   │                             │
│   │      :3000       │                             │
│   └────────┬─────────┘                             │
│            │                                       │
│            ▼                                       │
│   ┌──────────────────┐                             │
│   │      Ollama      │                             │
│   │      :11434      │                             │
│   └────────┬─────────┘                             │
│            │                                       │
│            ▼                                       │
│   ┌──────────────────┐                             │
│   │   Llama / Qwen   │                             │
│   └──────────────────┘                             │
│                                                    │
│   ┌──────────────────┐     ┌────────────────────┐  │
│   │   PostgreSQL     │     │     pgvector       │  │
│   │  App + Chat DB   │     │  Vector Search     │  │
│   └──────────────────┘     └────────────────────┘  │
│                                                    │
└────────────────────────────────────────────────────┘
```

---

# 3. Kondisi Hardware dan Ekspektasi

| Komponen | Spesifikasi | Penilaian |
|---|---|---|
| CPU | Ryzen 5 5600 | Bagus untuk inference CPU kelas kecil-menengah |
| RAM | 16 GB | Cukup untuk eksperimen |
| GPU | RX 580 8 GB | Dapat dicoba, tetapi dukungan acceleration perlu diuji |
| SSD | 128 GB SATA | Cukup untuk awal, tetapi cepat menjadi bottleneck |
| OS | Ubuntu 24.04 LTS | Direkomendasikan |

## Model awal

Gunakan model sekitar:

- 7B–8B
- Quantized
- Satu model utama terlebih dahulu

Contoh kandidat:

- Llama 8B
- Qwen 7B/8B

Jangan mulai dengan model 30B/70B.

## Prioritas hardware

Untuk setup ini:

1. RAM 16 GB sudah cukup untuk mulai.
2. Ryzen 5 5600 cukup untuk eksperimen CPU.
3. RX 580 dicoba setelah CPU inference berhasil.
4. SSD 128 GB adalah komponen yang paling cepat menjadi masalah.

Target upgrade storage:

- Minimal: 256 GB
- Disarankan: 512 GB

---

# 4. Milestone Utama

| Milestone | Fokus | Hasil |
|---|---|---|
| M1 | Ubuntu | Server Linux siap |
| M2 | Server dasar | Network, SSH, firewall |
| M3 | Ollama | AI runtime berjalan |
| M4 | LLM | Llama/Qwen berhasil berjalan |
| M5 | Benchmark | Performa hardware diketahui |
| M6 | GPU | Uji RX 580 acceleration |
| M7 | Next.js | Backend + frontend AI |
| M8 | Streaming | Respons seperti ChatGPT |
| M9 | PostgreSQL | Chat memory |
| M10 | RAG | AI membaca dokumen |
| M11 | Production | Docker + Nginx + security |
| M12 | Remote access | Akses dari luar rumah |

---

# PHASE 1 — Install Ubuntu 24.04 LTS

## Tujuan

Mengubah PC menjadi AI server Linux yang bersih.

## Langkah

1. Download Ubuntu 24.04 LTS.
2. Buat bootable USB.
3. Boot PC dari USB.
4. Install Ubuntu.
5. Gunakan SSD 128 GB sebagai system disk.
6. Buat user administrator.
7. Hubungkan PC ke jaringan rumah.

## Update system

```bash
sudo apt update
sudo apt upgrade -y
```

## Install tools dasar

```bash
sudo apt install -y \
    curl \
    wget \
    git \
    build-essential \
    ca-certificates \
    unzip \
    htop \
    net-tools
```

## Check

```bash
uname -a
lsb_release -a
free -h
df -h
lscpu
```

## Checkpoint

Pastikan:

- Ubuntu dapat boot normal.
- Internet bekerja.
- CPU terdeteksi.
- RAM 16 GB terdeteksi.
- SSD terdeteksi.
- PC dapat digunakan melalui terminal.

---

# PHASE 2 — Konfigurasi Server Dasar

## 2.1 Hostname

Contoh:

```bash
sudo hostnamectl set-hostname ai-server
```

Check:

```bash
hostname
```

---

## 2.2 SSH

Install:

```bash
sudo apt install -y openssh-server
```

Check:

```bash
sudo systemctl status ssh
```

Dari komputer lain:

```bash
ssh username@IP_SERVER
```

Tujuan:

PC AI server dapat dikelola tanpa monitor/keyboard.

---

## 2.3 Static LAN IP

Contoh:

```text
192.168.1.100
```

Gunakan DHCP reservation pada router atau konfigurasi jaringan Ubuntu.

Tujuan:

```text
HP
 ↓
192.168.1.100
 ↓
AI Server
```

IP server tidak berubah.

---

## 2.4 Firewall

Install/aktifkan UFW:

```bash
sudo apt install -y ufw
sudo ufw enable
```

SSH:

```bash
sudo ufw allow ssh
```

Pada tahap web/LAN, buka port Next.js hanya jika diperlukan:

```bash
sudo ufw allow 3000/tcp
```

Jangan membuka Ollama ke internet secara langsung.

Port default Ollama:

```text
11434
```

Sebaiknya tetap hanya accessible dari localhost pada tahap awal.

---

# PHASE 3 — Install Ollama

## Tujuan

Ollama menjadi inference runtime yang menjalankan model AI.

Arsitektur:

```text
Next.js
   │
   ▼
Ollama API
   │
   ▼
LLM
```

## Install

```bash
curl -fsSL https://ollama.com/install.sh | sh
```

## Check

```bash
ollama --version
```

## Check service

```bash
systemctl status ollama
```

Jika service belum aktif:

```bash
sudo systemctl enable ollama
sudo systemctl start ollama
```

---

# PHASE 4 — Install Model AI Pertama

## Tujuan

Mendapatkan model yang cukup ringan untuk hardware.

Target:

```text
7B–8B quantized
```

Contoh:

```bash
ollama pull llama3.1:8b
```

Kemudian:

```bash
ollama run llama3.1:8b
```

Test:

```text
Jelaskan apa itu REST API.
```

Test coding:

```text
Buatkan contoh TypeScript function untuk menghitung total harga dari array object.
```

Test reasoning:

```text
Jelaskan perbedaan PostgreSQL dan MySQL.
```

## Checkpoint

Model harus:

- Berhasil didownload.
- Berhasil dijalankan.
- Dapat menerima prompt.
- Dapat menghasilkan response.
- Tidak menyebabkan system kehabisan RAM.

---

# PHASE 5 — Benchmark LLM

Jangan hanya menguji apakah model bisa menjawab.

Catat:

```text
Model
RAM usage
CPU usage
GPU usage
Response latency
Tokens/sec
Context size
Temperature
```

Tools:

```bash
htop
free -h
df -h
```

Untuk GPU AMD, gunakan tools yang sesuai jika driver/backend sudah tersedia.

## Contoh benchmark log

```text
Model:
Llama 8B

CPU:
Ryzen 5 5600

RAM:
16 GB

GPU:
RX 580 8 GB

Inference:
CPU / GPU

Average response:
...

Tokens/sec:
...

RAM usage:
...

CPU usage:
...
```

Simpan hasil benchmark karena akan menjadi baseline untuk optimasi berikutnya.

---

# PHASE 6 — Eksperimen RX 580

## Tujuan

Mencoba GPU acceleration.

Catatan penting:

RX 580 adalah GPU AMD generasi lama. Dukungan backend AI/ROCm tidak selalu sesederhana GPU NVIDIA CUDA.

Karena itu jangan menjadikan GPU acceleration sebagai dependency utama.

## Urutan

```text
CPU inference berhasil
        │
        ▼
Periksa GPU
        │
        ▼
Install driver/backend yang kompatibel
        │
        ▼
Uji Ollama
        │
        ▼
Benchmark
```

## Jika berhasil

Bandingkan:

```text
CPU inference
vs
GPU inference
```

## Jika gagal

Tidak masalah.

Tetap gunakan:

```text
Ryzen 5 5600
+
RAM 16 GB
```

untuk inference.

Jangan mengorbankan kestabilan server hanya untuk memaksa RX 580 bekerja.

---

# PHASE 7 — Membuat Project Next.js

## Stack

```text
Next.js
TypeScript
React
App Router
```

Buat project:

```bash
npx create-next-app@latest local-ai
```

Rekomendasi:

- TypeScript: Yes
- ESLint: Yes
- App Router: Yes
- src directory: Yes
- Tailwind: sesuai kebutuhan

Masuk:

```bash
cd local-ai
```

Install dependency:

```bash
npm install
```

Jalankan:

```bash
npm run dev
```

Buka:

```text
http://localhost:3000
```

---

# PHASE 8 — Struktur Next.js AI

Struktur awal:

```text
local-ai/
├── src/
│   ├── app/
│   │   ├── page.tsx
│   │   ├── chat/
│   │   │   └── page.tsx
│   │   │
│   │   └── api/
│   │       └── chat/
│   │           └── route.ts
│   │
│   ├── components/
│   │   ├── ChatBox.tsx
│   │   ├── Message.tsx
│   │   └── InputBox.tsx
│   │
│   └── lib/
│       └── ollama.ts
│
├── package.json
└── .env
```

---

# PHASE 9 — Next.js → Ollama

Arsitektur:

```text
Browser
   │
   │ POST /api/chat
   ▼
Next.js API Route
   │
   │ HTTP
   ▼
Ollama :11434
   │
   ▼
Llama
```

Browser tidak perlu mengakses Ollama secara langsung.

Contoh endpoint:

```text
POST /api/chat
```

Payload:

```json
{
  "message": "Apa itu PostgreSQL?"
}
```

Next.js meneruskan request ke Ollama.

---

# PHASE 10 — Streaming Response

Tujuan:

AI tidak menunggu seluruh response selesai.

Contoh:

```text
AI sedang mengetik...

PostgreSQL adalah...
PostgreSQL adalah database...
PostgreSQL adalah database relasional...
```

Teknologi:

- Fetch streaming
- ReadableStream
- Next.js Route Handler
- React state

Flow:

```text
Llama
  ↓
stream
  ↓
Ollama
  ↓
Next.js
  ↓
Browser
```

Checkpoint:

Chat web dapat memberikan response secara real-time.

---

# PHASE 11 — Membuat Chat UI

Fitur awal:

- Chat message
- User/AI distinction
- Input box
- Send
- Streaming
- Markdown
- Code block
- Copy code
- Stop generation
- Regenerate response
- New conversation

Contoh:

```text
┌──────────────────────────────────────────┐
│             LOCAL AI                     │
├──────────────────────────────────────────┤
│                                          │
│ User                                     │
│ Apa itu PostgreSQL?                      │
│                                          │
│ AI                                       │
│ PostgreSQL adalah relational database... │
│                                          │
├──────────────────────────────────────────┤
│ Tulis pertanyaan...                 [➤] │
└──────────────────────────────────────────┘
```

---

# PHASE 12 — PostgreSQL

## Tujuan

Menyimpan:

- User
- Conversation
- Message
- Metadata

Arsitektur:

```text
Next.js
   │
   ▼
PostgreSQL
```

Install PostgreSQL:

```bash
sudo apt install -y postgresql postgresql-contrib
```

Check:

```bash
sudo systemctl status postgresql
```

---

# PHASE 13 — ORM

Gunakan Prisma atau ORM lain yang sesuai.

Rekomendasi:

```text
Next.js
+
TypeScript
+
Prisma
+
PostgreSQL
```

Schema dasar:

```text
users
-----
id
name
email
created_at

conversations
-------------
id
user_id
title
created_at

messages
--------
id
conversation_id
role
content
created_at
```

Flow:

```text
User
 ↓
Conversation
 ↓
Messages
 ↓
Prompt
 ↓
LLM
```

---

# PHASE 14 — Conversation Memory

Saat user bertanya:

```text
Apa itu PostgreSQL?
```

Simpan:

```text
role = user
content = Apa itu PostgreSQL?
```

Response AI:

```text
role = assistant
content = PostgreSQL adalah...
```

Ketika user bertanya:

```text
Apa kelebihannya?
```

Next.js mengirim context conversation yang relevan ke LLM.

Dengan begitu AI dapat mempertahankan konteks percakapan.

---

# PHASE 15 — RAG

## Tujuan

Membuat AI menjawab berdasarkan data/dokumen milik sendiri.

Contoh:

```text
documents/
├── SOP.pdf
├── Peraturan.pdf
├── APBD.pdf
├── laporan.docx
└── data.xlsx
```

Flow:

```text
Document
   │
   ▼
Parser
   │
   ▼
Text
   │
   ▼
Chunking
   │
   ▼
Embedding
   │
   ▼
Vector Database
```

Saat user bertanya:

```text
Question
   │
   ▼
Embedding
   │
   ▼
Vector Search
   │
   ▼
Relevant Chunks
   │
   ▼
Prompt
   │
   ▼
Llama
   │
   ▼
Answer
```

---

# PHASE 16 — pgvector

Karena RAM hanya 16 GB dan SSD hanya 128 GB, gunakan PostgreSQL + pgvector terlebih dahulu daripada menambah banyak service.

Target:

```text
PostgreSQL
├── Application data
├── Users
├── Chat
└── Vector embeddings
```

Keuntungan:

- Satu database.
- Lebih sederhana.
- Tidak perlu menjalankan Qdrant secara terpisah.
- Lebih hemat resource.
- Cocok untuk tahap belajar/prototype.

Qdrant dapat dipertimbangkan kemudian jika kebutuhan vector search berkembang.

---

# PHASE 17 — Embedding Model

RAG membutuhkan embedding model.

Arsitektur:

```text
Document
   │
   ▼
Embedding Model
   │
   ▼
Vector
   │
   ▼
pgvector
```

Query:

```text
Question
   │
   ▼
Embedding Model
   │
   ▼
Vector Search
   │
   ▼
Relevant Documents
```

Kemudian context dikirim ke Llama.

---

# PHASE 18 — Document Processing

Target format:

```text
PDF
DOCX
TXT
CSV
XLSX
```

Pipeline:

```text
File
 ↓
Parser
 ↓
Text extraction
 ↓
Cleaning
 ↓
Chunking
 ↓
Embedding
 ↓
pgvector
```

Perlu diperhatikan:

- Chunk size
- Chunk overlap
- Metadata
- Document ID
- Page number
- Source filename

Metadata penting agar jawaban dapat menunjukkan sumber.

---

# PHASE 19 — RAG Chat

Target user experience:

```text
User:
Berapa anggaran program X?

       ↓

Vector Search

       ↓

APBD.pdf
Page 32
Relevant chunk

       ↓

Llama

       ↓

AI:
Berdasarkan APBD.pdf halaman 32,
anggaran program X adalah ...
```

Idealnya UI menampilkan:

```text
Sources:
- APBD.pdf — Page 32
- Peraturan.pdf — Page 8
```

---

# PHASE 20 — Authentication

Jika hanya digunakan sendiri:

Tahap ini bisa ditunda.

Jika digunakan beberapa user:

Tambahkan:

- Login
- Session
- User management
- Authorization
- Rate limiting

Flow:

```text
Login
 ↓
Session
 ↓
Next.js
 ↓
Chat
```

---

# PHASE 21 — Docker

Jangan menggunakan Docker pada hari pertama.

Setelah aplikasi sudah stabil:

```text
Docker
├── Next.js
├── PostgreSQL
└── Ollama
```

Tujuan:

- Deployment lebih mudah.
- Environment konsisten.
- Service mudah di-restart.
- Backup/configuration lebih terstruktur.

Namun model Ollama perlu diperhatikan karena ukurannya besar dan sebaiknya disimpan pada persistent volume.

---

# PHASE 22 — Nginx

Arsitektur production-style:

```text
Browser
   │
   ▼
Nginx :80/:443
   │
   ▼
Next.js :3000
   │
   ▼
Ollama :11434
```

Nginx menangani:

- Reverse proxy
- HTTPS
- Domain
- Header
- Request routing

Ollama tetap internal.

---

# PHASE 23 — Local Network Testing

Setelah Next.js selesai:

Misalnya server:

```text
192.168.1.100
```

Jalankan Next.js agar listen pada interface jaringan:

```bash
npm run dev -- --hostname 0.0.0.0
```

Dari HP/laptop yang berada di Wi-Fi yang sama:

```text
http://192.168.1.100:3000
```

Flow:

```text
HP
 │
 │ WiFi
 ▼
Router
 │
 ▼
Ubuntu AI Server
 │
 ├── Next.js
 │
 └── Ollama
```

Tidak membutuhkan IP public.

---

# PHASE 24 — Monitoring

Monitor:

```text
CPU
RAM
GPU
Temperature
Disk
Network
Ollama
Next.js
PostgreSQL
```

Tools awal:

```bash
htop
free -h
df -h
```

Untuk GPU, gunakan tool yang kompatibel dengan driver AMD/backend yang terpasang.

Perhatikan:

```text
RAM > 90%
Disk > 85–90%
CPU terus 100%
Temperature terlalu tinggi
```

---

# PHASE 25 — Storage Management

SSD 128 GB adalah keterbatasan utama.

Pantau:

```bash
df -h
```

Jangan menginstall banyak model sekaligus.

Awal:

```text
Ubuntu
+
Ollama
+
1 LLM
+
Next.js
```

Kemudian:

```text
PostgreSQL
+
Embedding model
+
Documents
```

Jika mulai penuh, upgrade SSD.

Rekomendasi:

```text
Minimum:
256 GB

Ideal:
512 GB
```

---

# PHASE 26 — Backup

Data penting:

```text
PostgreSQL
Documents
Vector data
Next.js source
Environment variables
Ollama model configuration
```

Backup minimal:

```text
PostgreSQL dump
Documents
Source code
.env / secrets secara aman
```

Jangan memasukkan secret ke Git.

---

# PHASE 27 — Remote Access

Setelah local network benar-benar stabil, baru pertimbangkan remote access.

Karena internet rumah tidak memiliki IP public, jangan langsung melakukan port forwarding.

Pilihan yang dapat dievaluasi:

```text
Internet
   │
   ▼
VPN / Tunnel
   │
   ▼
Router
   │
   ▼
Ubuntu AI Server
```

Teknologi yang bisa dipertimbangkan:

- Tailscale
- WireGuard
- Cloudflare Tunnel

Pemilihan teknologi dilakukan setelah kebutuhan remote access sudah jelas.

---

# PHASE 28 — Security

Sebelum server dibuka ke internet:

## Wajib

- SSH key authentication
- Firewall
- HTTPS
- Authentication
- Rate limiting
- Secret management
- Regular updates
- Backup

## Sangat penting

Jangan expose:

```text
:11434
```

langsung ke internet.

Target:

```text
Internet
   │
   ▼
HTTPS
   │
   ▼
Next.js
   │
   ▼
localhost:11434
   │
   ▼
Ollama
```

---

# PHASE 29 — Optimasi Model

Setelah sistem stabil, lakukan eksperimen:

```text
Model A
vs
Model B
```

Bandingkan:

- Intelligence
- Coding
- Bahasa Indonesia
- Response speed
- RAM usage
- Context handling
- RAG quality

Contoh kategori:

```text
Llama
Qwen
Model coding
Model multilingual
```

Jangan mengejar model terbesar.

Cari:

> Model dengan rasio kualitas/performance terbaik untuk Ryzen 5 5600 + 16 GB RAM.

---

# PHASE 30 — Optimasi RAG

Setelah RAG berjalan, optimalkan:

## Chunking

Uji:

```text
500 token
800 token
1000 token
1500 token
```

## Overlap

Uji:

```text
50
100
200 token
```

## Retrieval

Uji:

```text
Top 3
Top 5
Top 10
```

## Metadata

Simpan:

```text
filename
page
document_id
category
created_at
```

Tujuan:

AI tidak hanya menghasilkan jawaban yang benar, tetapi juga dapat memberikan sumber yang relevan.

---

# PHASE 31 — Target Fitur Final

Pada tahap akhir, aplikasi dapat memiliki:

## Chat

- Multi conversation
- Streaming
- Markdown
- Code block
- Regenerate
- Stop response
- Conversation history

## Model

- Pilih model
- Model configuration
- Temperature
- Context size

## Knowledge

- Upload PDF
- Upload DOCX
- Upload TXT
- Upload CSV/XLSX
- Index document
- Delete document
- Search source

## RAG

- Vector search
- Source citation
- Metadata
- Relevant chunks

## User

- Login
- User management
- Permissions
- Chat history

## Server

- Monitoring
- Logs
- Backup
- Health check

---

# 32. Final Architecture

Target akhir:

```text
                         INTERNET
                            │
                     VPN / Tunnel
                            │
                            ▼
                    ┌──────────────┐
                    │    Nginx     │
                    │ HTTPS / Proxy│
                    └──────┬───────┘
                           │
                           ▼
┌──────────────────────────────────────────────────┐
│                Ubuntu 24.04                      │
│                                                  │
│             ┌─────────────────┐                  │
│             │     Next.js     │                  │
│             │                 │                  │
│             │ Frontend + API  │                  │
│             └───────┬─────────┘                  │
│                     │                            │
│          ┌──────────┴──────────┐                 │
│          ▼                     ▼                 │
│   ┌──────────────┐     ┌───────────────┐         │
│   │   Ollama     │     │  PostgreSQL   │         │
│   │              │     │               │         │
│   └──────┬───────┘     │ + pgvector    │         │
│          │             └───────┬───────┘         │
│          ▼                     │                 │
│   ┌──────────────┐             │                 │
│   │ Llama/Qwen   │             │                 │
│   └──────────────┘             │                 │
│                                │                 │
│                       ┌────────▼────────┐        │
│                       │ Documents/RAG   │        │
│                       └─────────────────┘        │
│                                                  │
└──────────────────────────────────────────────────┘
```

---

# 33. Urutan Implementasi yang Disarankan

Jangan mengerjakan semua fase sekaligus.

## Tahap A — AI Engine

```text
[ ] Install Ubuntu
[ ] Update system
[ ] Install SSH
[ ] Konfigurasi LAN
[ ] Konfigurasi firewall
[ ] Install Ollama
[ ] Download Llama 8B
[ ] Test chat
```

**Target:** Llama berjalan stabil.

---

## Tahap B — Performance

```text
[ ] Benchmark CPU
[ ] Catat RAM
[ ] Catat tokens/sec
[ ] Test RX 580
[ ] Benchmark GPU jika memungkinkan
[ ] Pilih model terbaik
```

**Target:** Mengetahui kemampuan sebenarnya hardware.

---

## Tahap C — Next.js AI

```text
[ ] Create Next.js project
[ ] Buat /api/chat
[ ] Connect Ollama
[ ] Chat UI
[ ] Streaming
[ ] Markdown
[ ] Code block
```

**Target:** Memiliki ChatGPT lokal sederhana.

---

## Tahap D — Database

```text
[ ] Install PostgreSQL
[ ] Setup Prisma
[ ] User table
[ ] Conversation table
[ ] Message table
[ ] Chat history
```

**Target:** Conversation tersimpan.

---

## Tahap E — RAG

```text
[ ] Install pgvector
[ ] Embedding model
[ ] PDF parser
[ ] DOCX parser
[ ] TXT parser
[ ] CSV/XLSX parser
[ ] Chunking
[ ] Embedding
[ ] Vector search
[ ] RAG prompt
[ ] Source citation
```

**Target:** AI dapat menjawab berdasarkan dokumen sendiri.

---

## Tahap F — Production

```text
[ ] Docker
[ ] Persistent volumes
[ ] Nginx
[ ] HTTPS
[ ] Authentication
[ ] Rate limit
[ ] Logging
[ ] Monitoring
[ ] Backup
```

**Target:** Server lebih siap digunakan secara serius.

---

## Tahap G — Remote

```text
[ ] VPN/Tunnel
[ ] Remote authentication
[ ] Secure access
[ ] External testing
[ ] Monitoring
```

**Target:** AI dapat digunakan dari luar rumah tanpa perlu IP public langsung.

---

# 34. Prinsip Pengembangan

## Jangan melakukan ini di awal

```text
❌ Llama 70B
❌ Banyak model sekaligus
❌ Expose Ollama ke internet
❌ Docker sebelum memahami service dasar
❌ RAG sebelum chat dasar stabil
❌ Memaksa RX 580 jika backend tidak kompatibel
❌ Membuka banyak port router
```

## Lakukan ini

```text
✅ Satu model
✅ CPU inference dahulu
✅ Benchmark
✅ Next.js → Ollama
✅ PostgreSQL
✅ RAG
✅ Security
✅ Production
✅ Remote access
```

---

# 35. Kondisi Keberhasilan Setiap Tahap

## Milestone 1

```text
Ubuntu berhasil boot
```

## Milestone 2

```text
SSH + LAN berhasil
```

## Milestone 3

```text
Ollama berjalan
```

## Milestone 4

```text
Llama dapat menjawab prompt
```

## Milestone 5

```text
Benchmark performance diketahui
```

## Milestone 6

```text
Next.js berhasil memanggil Llama
```

## Milestone 7

```text
Chat UI seperti ChatGPT
```

## Milestone 8

```text
Conversation tersimpan
```

## Milestone 9

```text
AI dapat membaca dokumen
```

## Milestone 10

```text
AI memberikan jawaban + source
```

## Milestone 11

```text
Server aman dan dapat diakses melalui LAN
```

## Milestone 12

```text
Server dapat diakses secara remote dengan aman
```

---

# 36. Target Akhir Proyek

Pada akhir roadmap, PC Anda diharapkan menjadi:

```text
PRIVATE AI SERVER
│
├── Ubuntu 24.04
│
├── Ollama
│   ├── Llama
│   └── Model alternatif
│
├── Next.js
│   ├── Chat UI
│   ├── API
│   ├── Streaming
│   └── Authentication
│
├── PostgreSQL
│   ├── Users
│   ├── Conversations
│   ├── Messages
│   └── pgvector
│
├── RAG
│   ├── PDF
│   ├── DOCX
│   ├── TXT
│   ├── CSV
│   └── XLSX
│
├── Nginx
│
├── Docker
│
├── Monitoring
│
├── Backup
│
└── Secure Remote Access
```

## Kesimpulan

Hardware Anda sudah cukup untuk memulai proyek ini.

Prioritas awal:

```text
Ubuntu 24.04
    ↓
Ollama
    ↓
Llama 7B–8B
    ↓
Benchmark
    ↓
Next.js
    ↓
PostgreSQL
    ↓
RAG
    ↓
Docker/Nginx
    ↓
Remote Access
```

Jangan upgrade hardware sebelum benchmark menunjukkan kebutuhan tersebut. **SSD 128 GB adalah upgrade pertama yang paling masuk akal jika storage mulai menjadi masalah.**
