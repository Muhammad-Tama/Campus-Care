# CampusCare

CampusCare membantu warga kampus melaporkan kerusakan fasilitas. Admin mengelola master data dan menugaskan pengaduan, Petugas menjadwalkan dan mendokumentasikan perbaikan, lalu Pelapor dapat memberi ulasan. Frontend memakai React, Vite, React Router, Lucide, Recharts, CSS, dan native Fetch API.

## Menjalankan aplikasi

Gunakan Node.js 22.12 atau lebih baru. Dari folder yang berisi package.json, jalankan npm ci lalu npm run dev. Salin .env.example menjadi .env.local bila perlu mengubah konfigurasi. Restart Vite setelah mengubah environment variable. Jalankan npm run build untuk produksi dan npm run preview untuk memeriksa hasil build. Hosting SPA perlu mengarahkan URL halaman ke index.html.

| Environment variable | Penggunaan |
| --- | --- |
| VITE_USE_MOCK_API | true (default) memakai penyimpanan browser, false memilih API Mode |
| VITE_API_BASE_URL | Base URL API, misalnya http://localhost:8000/api |

### Akun testing Mock Mode

| Role | Email | Kata sandi awal |
| --- | --- | --- |
| Admin | admin@campuscare.test | CampusCare123! |
| Petugas | petugas@campuscare.test | CampusCare123! |
| Pelapor | pelapor@campuscare.test | CampusCare123! |

Mulai dengan akun Admin untuk menambahkan kategori dan hierarki gedung, lantai, serta ruangan. Setelah itu, Pelapor bisa mengirim pengaduan dengan nama barang/fasilitas dan foto. Petugas menggunakan akun testing untuk menerima penugasan dan menentukan jadwal. Akun Petugas yang dibuat Admin melalui UI mengganti kata sandi awal pada login pertama. Mock Mode menggunakan sesi per tab dan data lokal bersama per origin.

Pada pembukaan pertama setelah revisi pembersihan, Mock Mode mengganti seluruh data operasional lokal dengan kondisi kosong dan memulihkan tiga akun testing di atas. Sesi lama diakhiri dan pilihan bahasa tetap tersimpan. Data yang dibuat setelah reset tersimpan saat halaman dimuat ulang, login kembali, atau aplikasi dijalankan ulang.

## Struktur frontend

- src/pages dan src/routes memuat halaman per role dan aturan navigasi.
- src/components, src/layouts, dan src/locales menangani komponen UI, layout, dan ID/EN.
- src/contexts mengelola sesi, loading, error, dan snapshot data.
- src/services/campusService.js memilih adaptor. mockCampusService.js memakai aturan domain dan src/data/mockStore.js. apiCampusService.js menghubungkan operasi UI ke HTTP melalui api.js.

## Usulan API untuk koordinasi tim

API Mode memakai Fetch dengan credentials: include. Server perlu menyediakan sesi cookie, konfigurasi CORS yang sesuai bila lintas origin, perlindungan CSRF, serta otorisasi setiap request berdasarkan sesi. Untuk login Petugas yang perlu mengganti kata sandi, server menerbitkan sesi terbatas sampai kata sandi diperbarui. Mode API hanya membaca data dari URL yang dikonfigurasi.

Usulan di bawah menggambarkan mapping adaptor saat ini. Tim perlu menyepakati endpoint, nama field, model sesi, error, dan aturan upload sebelum integrasi.

| Method dan endpoint | Request | Respons yang dibutuhkan |
| --- | --- | --- |
| GET /workspace | Cookie sesi | { user, users, categories, locations, reports, notifications } sesuai ruang lingkup role. 401 atau user: null untuk tamu |
| POST /auth/login | email, password | { user: { id, role, active, mustChangePassword, ...profil } } dan cookie sesi |
| POST /auth/register | name, email, password, confirm, phone, reporterType, academicId, faculty, program | 2xx dan cookie akun Pelapor baru |
| POST /auth/logout | Cookie sesi | 204 dan sesi berakhir |
| PATCH /auth/initial-password, /profile/password | currentPassword, password, confirm | 204. Penggantian kata sandi awal mengaktifkan sesi penuh |
| PATCH /profile | Profil terkait role, currentPassword untuk perubahan email, avatar opsional, removeAvatar untuk menghapus foto | 2xx |
| POST /users/technicians, PATCH /users/:id | name, phone, skills, active. Tambah memakai email, password, confirm. active saat ini dikirim sebagai yes/no | 2xx, ID Petugas dibentuk server |
| POST /categories, PATCH /categories/:key, DELETE /categories/:key | name untuk tambah/edit. Adaptor memakai nama kategori lama sebagai key | 2xx |
| POST /locations/:level, PATCH /locations/:level/:id | name, buildingId, floorId sesuai tingkat. mapAddress opsional pada gedung, string kosong menghapus peta | 2xx |
| DELETE /locations/:level/:id | name, floors, rooms dari konfirmasi. level adalah building, floor, atau room | 204, atau 409 dengan LOCATION_IN_USE / LOCATION_DELETE_CHANGED |
| POST /reports, PATCH /reports/:id, DELETE /reports/:id | title, description, facilityName, category, buildingId, floorId, roomId, photo saat unggah | Tambah mengembalikan { id }. Edit/hapus dapat 204 |
| POST /reports/:id/actions/:action | staff untuk assign, date dan/atau note untuk terima/ubah jadwal, note untuk tolak atau permintaan, photo dan note untuk finish | 2xx. Perubahan status, penugasan, riwayat, dan notifikasi dibuat server |
| POST /reports/:id/rating, POST /reports/:id/comments | score dan note untuk rating, note untuk komentar | 2xx |
| POST /notifications/actions | operation: markRead, remove, atau removeRead. ids opsional untuk subset | 2xx, hanya berlaku pada kotak masuk pemilik sesi |

Request biasa berupa JSON. Saat ada gambar baru, request berupa multipart dengan field data berisi JSON dan field photo atau avatar berisi file. Edit tanpa file mempertahankan foto lama. Untuk error, kirim status HTTP dan { code } yang dapat diterjemahkan oleh frontend. Adaptor juga menangani body kosong, kegagalan jaringan, dan respons yang bukan JSON. Setelah mutasi berhasil, frontend memuat ulang /workspace.

Efek aksi pengaduan yang perlu disepakati meliputi assign, accept, decline, schedule, finish, reject, request, approve, dan continue. Server perlu memvalidasi kepemilikan pengaduan, otorisasi role, status sebelumnya, akun aktif, dan syarat data setiap aksi. Jadwal dari input datetime-local memakai waktu kampus Asia/Jakarta. Timestamp kejadian sebaiknya ISO 8601 dengan zona waktu.

## Data yang dibutuhkan frontend dan database

Nama tabel berikut merupakan usulan. API dapat memetakan skema relasional ke bentuk snapshot workspace:

| Entitas | Field dan relasi utama |
| --- | --- |
| Users dan profil | id string stabil, email unik, role Admin/Petugas/Pelapor, name, active, mustChangePassword, phone, avatar. Profil dapat memuat reporterType, academicId, faculty, program, skills, jobTitle. Hash sandi hanya di server |
| Categories | id stabil dan name unik. Snapshot UI saat ini memakai array nama kategori |
| Buildings, floors, rooms | id dan name di setiap tingkat. Floor merujuk gedung, room merujuk lantai. Gedung menyimpan mapAddress dan dapat menerima koordinat lama. Snapshot berupa locations berisi nested floors dan rooms |
| Reports | id, owner, category, facilityName, title, description, status, created, location, before, after, result, verified, staff, assignment, schedule, finished, completedBy, past, request, rejectionReason, timeline, comments, rating. ID relasional dan salinan nama lokasi dapat disimpan bersama |
| Assignments, jadwal, dan riwayat | report_id, technician_id, status penugasan, waktu terjadwal dan aktual, alasan, serta aktor. Timeline API memakai action, by, time, note, date, staff, previousStaff, fromStatus, status sesuai aksi |
| Comments dan ratings | Komentar merujuk pengaduan dan penulis dengan by, time, note. Rating satu per pengaduan berisi score, note, time, dan identitas pemberi melalui relasi pengaduan |
| Notifications | id, reportId, recipient { id, role }, type, eventId, time, read, details. Pertahankan idempotensi pembuatan notifikasi, termasuk pengingat |

Lokasi pada snapshot pengaduan memakai buildingId, floorId, roomId serta building, floor, room, lat, lng. Untuk menghapus lokasi, lakukan pemeriksaan referensi pengaduan dan penghapusan hierarki dalam satu transaksi. Gunakan cascade untuk hubungan induk ke turunan dan restrict pada referensi dari pengaduan.

Backend dan database belum tersedia. Bagian yang masih harus dikerjakan tim mencakup sesi dan hak akses, mapping skema dan DTO, penyimpanan file, transaksi alur pengaduan, pembuatan notifikasi dan pengingat, konfigurasi lingkungan, serta uji integrasi dengan server nyata. Akun testing berlaku pada Mock Mode.
