# CampusCare
### Campus Service & Facility Management System

CampusCare merupakan aplikasi berbasis web yang dikembangkan untuk mempermudah proses pengaduan, pengelolaan, dan pemeliharaan fasilitas di lingkungan UIN Syarif Hidayatullah Jakarta.

Aplikasi ini menghubungkan pelapor, administrator, dan petugas dalam satu sistem terintegrasi sehingga proses pelaporan kerusakan, penugasan petugas, pemantauan perbaikan, hingga evaluasi pelayanan dapat dilakukan secara efektif dan transparan.

Proyek ini dikembangkan untuk memenuhi tugas Ujian Akhir Semester (UAS) mata kuliah Pemrograman Berbasis Platform, Program Studi Teknik Informatika.

## Live Website

CampusCare telah di-deploy dan dapat diakses secara online melalui tautan berikut:

https://campuscare-frontend-lac.vercel.app/

Pengguna dapat mengakses aplikasi secara langsung melalui browser tanpa perlu melakukan instalasi aplikasi secara lokal.

## Tujuan Pengembangan

- Mempermudah civitas akademika dalam melaporkan kerusakan fasilitas kampus.
- Membantu administrator mengelola pengaduan dan penugasan petugas.
- Mempermudah petugas dalam mengelola pekerjaan perbaikan.
- Meningkatkan transparansi proses penanganan pengaduan.
- Meningkatkan kualitas pelayanan dan pemeliharaan fasilitas kampus.

## Fitur Utama

- Autentikasi dan otorisasi pengguna.
- Role-Based Access Control (RBAC).
- Dashboard berdasarkan peran pengguna.
- Pengajuan pengaduan kerusakan fasilitas.
- Unggah foto bukti kerusakan.
- Verifikasi dan penugasan pengaduan.
- Pengaturan jadwal pengerjaan.
- Pemantauan status pengaduan.
- Unggah foto bukti penyelesaian.
- Pengelolaan data kategori, fasilitas, dan lokasi.
- Riwayat pengaduan.
- Rating dan ulasan pelayanan.
- Notifikasi pengguna.
- Pengelolaan profil pengguna.
- Antarmuka responsif.

## Hak Akses Pengguna

### Administrator

- Melihat statistik pengaduan melalui dashboard.
- Melakukan verifikasi dan penolakan pengaduan.
- Menugaskan pengaduan kepada petugas.
- Mengelola data kategori, fasilitas, dan lokasi.
- Memantau riwayat dan perkembangan pengaduan.
- Memantau rating dan ulasan pelayanan.

### Petugas

- Melihat dashboard pekerjaan.
- Menerima atau menolak penugasan.
- Menentukan jadwal pengerjaan.
- Mengelola pekerjaan perbaikan fasilitas.
- Menyelesaikan pekerjaan dengan mengunggah foto bukti.
- Melihat riwayat pekerjaan.

### Pelapor

- Membuat pengaduan kerusakan fasilitas.
- Menambahkan informasi lokasi dan foto kerusakan.
- Memantau status pengaduan.
- Melihat jadwal dan hasil perbaikan.
- Melihat riwayat pengaduan pribadi.
- Memberikan rating dan ulasan pelayanan.

## Alur Kerja Sistem

1. Pelapor membuat pengaduan kerusakan fasilitas.
2. Administrator menerima dan memverifikasi pengaduan.
3. Administrator menugaskan pengaduan kepada petugas.
4. Petugas menerima penugasan dan menentukan jadwal pengerjaan.
5. Petugas melakukan perbaikan fasilitas.
6. Petugas mengunggah bukti penyelesaian pekerjaan.
7. Pelapor melihat hasil penyelesaian pengaduan.
8. Pelapor memberikan rating dan ulasan pelayanan.

## Tech Stack

### Frontend

- React.js
- Vite
- JavaScript
- Tailwind CSS
- React Router
- Lucide React
- Recharts

### Backend

- REST API
- Authentication and Authorization
- Business Logic
- Server-side Data Processing

### Database

- Relational Database
- Database Management
- Data Modeling
- Data Relationships

### Development Tools

- Visual Studio Code
- Git
- GitHub
- Node.js
- npm

## Arsitektur Sistem

CampusCare menggunakan arsitektur aplikasi yang memisahkan frontend, backend, dan database.

```mermaid
flowchart LR
    A[Pengguna] <--> B[Frontend]
    B <-->|REST API| C[Backend]
    C <--> D[(Database)]
```

Frontend bertanggung jawab terhadap antarmuka dan interaksi pengguna. Backend menangani logika bisnis, autentikasi, otorisasi, serta pemrosesan permintaan melalui API. Database digunakan untuk menyimpan dan mengelola data aplikasi.

## Struktur Repository

```text
CampusCare/
├── frontend/       # Antarmuka dan interaksi pengguna
├── backend/        # REST API dan logika bisnis
├── database/       # Struktur dan konfigurasi database
└── README.md      # Dokumentasi utama proyek
```

Dokumentasi teknis dan konfigurasi masing-masing bagian dapat dipelajari melalui direktori terkait.

## Development Team

| No. | Nama | NIM | Role |
| --- | --- | --- | --- |
| 1 | Muhammad Kafi Rajaba | 12409011050112 | Frontend Developer |
| 2 | Muhammad Tama Islami Saeputra Sitepu | 12409011070094 | Backend Developer |
| 3 | Rahmat Faisal | 12409011010022 | Database Developer |

## Project Status

- [x] Perancangan aplikasi
- [x] Pengembangan frontend
- [x] Pengembangan backend
- [x] Perancangan dan implementasi database
- [x] Integrasi frontend, backend, dan database
- [x] Pengujian fungsional aplikasi
- [x] Deployment aplikasi

**Status: Completed & Deployed**

## Academic Information

- **Universitas:** UIN Syarif Hidayatullah Jakarta
- **Fakultas:** Sains dan Teknologi
- **Program Studi:** Teknik Informatika
- **Mata Kuliah:** Pemrograman Berbasis Platform
- **Jenis Proyek:** Ujian Akhir Semester
- **Tahun:** 2026

---

<p align="center">
  <b>CampusCare</b><br>
  Better Facilities, Better Campus Experience.
  <br><br>
  © 2026 CampusCare Development Team
</p>