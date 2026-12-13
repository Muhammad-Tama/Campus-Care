# CampusCare: Perancangan Database

Dokumen ini menjelaskan hasil analisis frontend, perancangan ERD, normalisasi, keputusan desain, cara instalasi, serta hasil pengujian integritas data untuk proyek CampusCare (Campus Service & Facility Management).

## 1. Ringkasan

| Item | Keterangan |
|---|---|
| DBMS | PostgreSQL 16 (lihat catatan di bagian 10) |
| Jumlah tabel | 17 tabel |
| Skema | `01_schema.sql` |
| Seed | `02_seed_testing_accounts.sql` (hanya tiga akun testing dan profilnya) |
| Pengujian | `03_integrity_tests.sql`, hasil 46 PASS dan 0 FAIL (lihat `hasil_pengujian.txt`) |
| Seluruh proses | `00_run_all.sh` |

Database awal kosong dari data operasional. Tidak ada kategori, lokasi, pengaduan, penugasan, jadwal, rating, komentar, atau notifikasi demo, sesuai bagian Larangan pada brief.

## 2. Hasil analisis frontend

Analisis dilakukan terhadap `src/services/` (terutama `reportService.js`, `userService.js`, `masterDataService.js`, `authService.js`, `notificationService.js`), `src/data/`, dan dokumentasi API di `README.md`. Aturan bisnis yang ditemukan di kode dan dipetakan ke database:

| Perilaku di frontend | Representasi di database |
|---|---|
| Tiga role: Admin, Petugas, Pelapor | `users.role` dengan CHECK, plus tiga tabel profil |
| Petugas wajib ganti kata sandi awal saat login pertama | `users.must_change_password` (hanya boleh TRUE untuk Petugas) |
| Pelapor memilih Mahasiswa, Dosen, atau Tenaga Kependidikan; Mahasiswa wajib program studi | `reporter_profiles.reporter_type`, `academic_id`, `program`, dengan CHECK |
| Lokasi bertingkat Gedung, Lantai, Ruangan, dengan nama unik per tingkat | `buildings`, `floors`, `rooms` dengan unique index case-insensitive |
| Pengaduan dipilih dari gedung, lantai, dan ruangan sekaligus | `reports.room_id` (gedung dan lantai diturunkan lewat ruangan) |
| Status Menunggu, Diproses, Selesai, Ditolak | `reports.status` dengan CHECK |
| Status Ditolak wajib memiliki alasan | CHECK `reports_rejection_reason_required` |
| `assignment` berisi offered, accepted, declined | `assignments.status` dengan nilai tambahan cancelled dan completed |
| Penugasan ulang setelah Petugas menolak, dan `past` menyimpan Petugas sebelumnya | Setiap penugasan adalah baris baru. Riwayat Petugas diperoleh dari baris `declined` |
| `request` (permintaan penolakan oleh Petugas) | `assignments.rejection_request`, karena permintaan selalu terkait penugasan yang aktif |
| `schedule` dan riwayat perubahan jadwal | Tabel `schedules` dengan `is_current`, satu jadwal berlaku per penugasan |
| `finished`, `completedBy`, `after`, `result` | Tabel `completions` (foto bukti, catatan hasil, waktu selesai) |
| `comments` | Tabel `comments` |
| `rating`, satu per pengaduan, hanya oleh pemilik | Tabel `ratings` dengan `report_id` sebagai primary key dan FK komposit ke pemilik |
| `timeline`, sumber riwayat dan kebutuhan audit | Tabel `report_events` (action, aktor, status awal dan akhir, catatan, jadwal) |
| `notifications` dengan `read`, jenis, dan `details` | Tabel `notifications` |
| Notifikasi tidak dibuat ulang setelah dihapus pengguna | Tabel `notification_dedup` |
| Gedung dapat memiliki alamat peta | `buildings.map_address` |

Ada dua keputusan pemetaan yang perlu diketahui. Pertama, mock frontend menyimpan `lat` dan `lng` pada setiap gedung, tetapi brief menyatakan koordinat tidak wajib, sehingga kolom tersebut tidak dibuat dan alamat Google Maps disimpan sebagai `map_address`. Kedua, field `staff` dan `past` pada pengaduan di frontend tidak disimpan sebagai kolom di `reports`, melainkan diturunkan dari riwayat `assignments`, sehingga tidak ada data ganda yang bisa tidak sinkron.

## 3. Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o| ADMIN_PROFILES : "memiliki profil"
    USERS ||--o| OFFICER_PROFILES : "memiliki profil"
    USERS ||--o| REPORTER_PROFILES : "memiliki profil"
    USERS ||--o{ REPORTS : "mengajukan (Pelapor)"
    USERS ||--o{ ASSIGNMENTS : "menjadi Petugas"
    USERS ||--o{ ASSIGNMENTS : "menugaskan (Admin)"
    USERS ||--o{ COMMENTS : "menulis"
    USERS ||--o{ REPORT_EVENTS : "melakukan aksi"
    USERS ||--o{ NOTIFICATIONS : "menerima"
    BUILDINGS ||--o{ FLOORS : "memiliki"
    FLOORS ||--o{ ROOMS : "memiliki"
    CATEGORIES ||--o{ REPORTS : "dikelompokkan"
    ROOMS ||--o{ REPORTS : "lokasi (RESTRICT)"
    REPORTS ||--o{ ASSIGNMENTS : "memiliki riwayat"
    ASSIGNMENTS ||--o{ SCHEDULES : "dijadwalkan"
    ASSIGNMENTS ||--o| COMPLETIONS : "diselesaikan"
    REPORTS ||--o| COMPLETIONS : "selesai"
    REPORTS ||--o{ COMMENTS : "memiliki"
    REPORTS ||--o| RATINGS : "dinilai satu kali"
    REPORTS ||--o{ REPORT_EVENTS : "timeline"
    ASSIGNMENTS |o--o{ REPORT_EVENTS : "terkait"
    REPORTS ||--o{ NOTIFICATIONS : "memicu"
```

Catatan membaca diagram: `||--o{` berarti satu-ke-banyak, `||--o|` berarti satu-ke-nol-atau-satu. Tabel `notification_dedup` tidak digambarkan karena hanya berisi kunci idempotensi tanpa relasi keras.

## 4. Normalisasi

Skema berada pada Third Normal Form (3NF) dengan dua pengecualian yang disengaja:

1. **Snapshot lokasi pada `reports`** (`loc_building_name`, `loc_floor_name`, `loc_room_name`). Nama lokasi disimpan lagi meskipun bisa diperoleh dari `room_id`. Ini melanggar 3NF karena ada ketergantungan transitif lewat `room_id`. Pelanggaran ini diperlukan agar riwayat pengaduan tetap menampilkan lokasi saat pengaduan dibuat, meskipun nama gedung atau ruangan kemudian diubah. Brief secara eksplisit meminta riwayat dijaga terhadap perubahan master data.
2. **Kolom `status` pada `reports`** sebenarnya dapat diturunkan dari status penugasan dan penyelesaian. Kolom ini dipertahankan sebagai sumber tunggal untuk filter daftar dan notifikasi. Konsistensinya dengan tabel penugasan dijaga aplikasi dalam satu transaksi (lihat bagian 6). Ini adalah trade-off yang sadar, bukan kelalaian normalisasi.

Dependensi fungsional utama:
- `users.id` menentukan seluruh atribut akun. Atribut profil bergantung pada `user_id` di tabel profil masing-masing.
- `rooms.id` menentukan `floor_id` dan lewat `floors` menentukan `building_id`. Dengan demikian `reports` cukup menyimpan `room_id`.
- `assignments.id` menentukan Petugas, Admin pemberi tugas, status, dan alasan penolakan. Satu pengaduan dapat memiliki banyak baris penugasan, sehingga penugasan dipisahkan dari `reports`.

## 5. Aturan integritas yang dijaga database

Aturan berikut ditegakkan langsung oleh constraint, sehingga berlaku walaupun aplikasi melewatinya:

| Aturan | Mekanisme | Dibuktikan oleh |
|---|---|---|
| Email unik dan selalu huruf kecil | Unique index dan CHECK | Skenario email duplikat dan huruf besar |
| Role valid dan konsisten dengan profil | Target `UNIQUE (id, role)` plus FK komposit di setiap tabel profil dan tabel referensi | Pelapor memakai profil Admin ditolak; Petugas sebagai pemilik ditolak |
| Admin dan Petugas tidak bisa menjadi pemilik pengaduan | `owner_role` CHECK dan FK komposit | Skenario Petugas sebagai pemilik |
| Hanya Admin yang dapat memberi tugas, hanya Petugas yang dapat ditugaskan | `officer_role`, `assigned_by_role` dengan FK komposit | Admin ditugaskan sebagai Petugas ditolak |
| Paling banyak satu penugasan aktif per pengaduan | Partial unique index pada `status IN ('offered','accepted')` | Penugasan aktif kedua ditolak |
| Penolakan Petugas wajib alasan dan waktu respons | CHECK pada `assignments` | Tolak tanpa alasan ditolak |
| Paling banyak satu jadwal berlaku per penugasan | Partial unique index pada `is_current` | Dua jadwal berlaku ditolak; perubahan jadwal berhasil |
| Penyelesaian harus merujuk penugasan milik pengaduan yang sama | FK komposit `(assignment_id, report_id)` | Penyelesaian dengan penugasan pengaduan lain ditolak |
| Satu rating per pengaduan, hanya oleh pemilik | `ratings.report_id` sebagai PK dan FK komposit ke `reports(id, owner_id)` | Rating kedua dan rating oleh bukan pemilik ditolak |
| Skor rating 1 sampai 5 | CHECK | Skor 6 ditolak |
| Nama master unik tanpa memperhatikan huruf besar dan spasi | Unique index pada `lower(btrim(name))`, dengan scope per induk untuk lantai dan ruangan | Lantai duplikat dalam gedung yang sama ditolak |
| Kategori, gedung, lantai, dan ruangan yang dipakai pengaduan tidak bisa dihapus | FK `ON DELETE RESTRICT` | Hapus kategori yang dipakai dan hapus gedung yang lokasinya dipakai ditolak |
| Notifikasi tidak dibuat dua kali untuk kejadian yang sama | PK pada `notification_dedup` | Kunci kedua ditolak |
| Jenis notifikasi hanya nilai yang dikenal | CHECK | Jenis tidak dikenal ditolak |
| Status hanya empat nilai yang sah | CHECK | Status di luar daftar ditolak |

## 6. Aturan yang tidak bisa sepenuhnya dijaga constraint

Beberapa aturan melibatkan beberapa tabel sekaligus. SQL standar tidak memiliki CHECK lintas tabel tanpa trigger yang berat, sehingga aturan ini menjadi tanggung jawab backend dan harus dijalankan dalam satu transaksi:

- Status pengaduan **Diproses** hanya boleh ada bila penugasan aktif berstatus `accepted`.
- Status **Selesai** hanya boleh ada bila terdapat baris `completions` untuk pengaduan tersebut, dan penugasannya berstatus `completed`.
- Status **Menunggu** dengan penugasan aktif `offered` menandakan penugasan belum dijawab Petugas.
- Rating hanya boleh dibuat setelah status **Selesai**.
- Jadwal harus berada di masa depan saat dibuat atau diubah. CHECK tidak bisa memakai `now()` di PostgreSQL, sehingga validasi dilakukan aplikasi.
- Komentar dan rating hanya boleh dibuat oleh pihak yang memiliki akses sesuai matriks izin di `allowed()`.

Setiap aksi pada pengaduan (accept, decline, schedule, finish, dan seterusnya) sebaiknya dijalankan dalam satu transaksi yang memperbarui `reports`, `assignments`, `schedules`, `completions`, `report_events`, dan `notifications` sekaligus. Dengan begitu tidak ada keadaan setengah jadi.

## 7. Mekanisme penghapusan lokasi

Brief meminta Admin dapat menghapus gedung beserta hierarkinya tanpa menghapus anak data secara manual, tetapi riwayat pengaduan harus tetap aman. Desain yang dipakai:

- `floors.building_id` dan `rooms.floor_id` memakai `ON DELETE CASCADE`. Menghapus gedung otomatis menghapus lantai dan ruangan di bawahnya.
- `reports.room_id` memakai `ON DELETE RESTRICT`. Jika ada pengaduan yang merujuk ruangan di bawah gedung tersebut, seluruh penghapusan gagal dengan SQLSTATE `23503` dan tidak ada yang terhapus sebagian.
- Salinan nama lokasi pada `reports` menjaga tampilan riwayat.

Backend harus memetakan SQLSTATE `23503` pada tabel lokasi menjadi respons HTTP 409 dengan kode `LOCATION_IN_USE`, sesuai kontrak di README. Operasi dibungkus transaksi dan dapat memakai pemeriksaan impact seperti `locationDeletionImpact` pada mock untuk mengembalikan jumlah lantai dan ruangan yang terdampak.

Penghapusan pengaduan (`DELETE /reports/:id`) hanya dilakukan saat pengaduan belum diverifikasi dan belum punya penugasan. Operasi ini memicu cascade ke `assignments`, `schedules`, `completions`, `comments`, `ratings`, `report_events`, dan `notifications` milik pengaduan tersebut. Ini aman karena cascade hanya berjalan dari pengaduan ke turunannya, bukan dari master data.

## 8. Hash kata sandi

Frontend mock memakai SHA-256 dari `email|password`. Nilai ini dipakai di seed agar akun testing sama dengan mock. Nilai hash di seed sudah diverifikasi dengan `sha256sum` terhadap kata sandi `CampusCare123!` pada README.

SHA-256 tanpa salt dan tanpa faktor kerja tidak aman untuk produksi. Rekomendasi:
- Backend memakai **bcrypt** atau **argon2id**.
- Kolom `password_hash` berukuran `VARCHAR(255)`, cukup untuk bcrypt (60 karakter) dan argon2 (sekitar 100 karakter).
- Jika backend memakai algoritma berbeda, seed harus dijalankan ulang dengan hash baru. Kredensial tetap sama.

## 9. Penyimpanan file foto

Database hanya menyimpan path atau URL file, bukan isi gambar. Kolom yang menyimpan referensi file:
- `users.avatar_path`
- `reports.before_photo_path` (foto bukti pengaduan)
- `completions.after_photo_path` (foto bukti penyelesaian)

Frontend membatasi foto JPEG atau PNG maksimal 5 MB dan mengecilkannya menjadi sekitar 900 piksel. Backend disarankan menyimpan file di storage lokal atau object storage, dengan nama file acak. Path yang disimpan harus relatif terhadap direktori upload agar dapat dipindahkan.

## 10. Catatan tentang DBMS

Brief meminta DBMS sesuai kesepakatan dengan Backend Developer dan ketentuan tugas UAS. Dokumen ini memakai **PostgreSQL 16** karena mendukung fitur yang dibutuhkan skema ini secara langsung: partial unique index, FK komposit, identity column, dan JSON. Jika ketentuan tugas mewajibkan Oracle, beberapa bagian perlu diterjemahkan:
- `GENERATED ALWAYS AS IDENTITY` menjadi identity column Oracle 12c ke atas.
- Partial unique index (`WHERE status IN (...)`) tidak tersedia di Oracle. Padanannya adalah function-based unique index dengan `CASE WHEN status IN ('offered','accepted') THEN report_id END`.
- Unique index dengan `lower(btrim(name))` didukung sebagai function-based index.
- `TIMESTAMPTZ` menjadi `TIMESTAMP WITH TIME ZONE`, dan `BOOLEAN` menjadi `NUMBER(1)` dengan CHECK.
- Trigger `set_updated_at` ditulis ulang dalam PL/SQL.

## 11. Yang sengaja tidak dibuat

Sesuai larangan pada brief:
- Tidak ada tabel master fasilitas. Nama barang ditulis bebas di `reports.facility_name`.
- Tidak ada tabel jenis teknisi. Keahlian Petugas disimpan sebagai teks di `officer_profiles.skills`.
- Tidak ada unit kerja atau estimasi waktu.
- Tidak ada data demo.
- Tidak ada reset database setiap aplikasi dijalankan. Skrip `00_run_all.sh` hanya dijalankan manual saat pengembangan.
- Tidak ada cascade dari master data ke riwayat pengaduan.

Tabel sesi (session) juga tidak dibuat di sini karena merupakan tanggung jawab backend. Jika backend memilih menyimpan sesi di database, tabel tersebut dapat ditambahkan tanpa mengubah skema yang ada.

## 12. Cara instalasi dan penggunaan

Prasyarat: PostgreSQL 14 atau lebih baru (diuji pada 16).

Membangun database dari nol dan menjalankan pengujian:

```bash
cd campuscare-db
DB_NAME=campuscare PSQL_CMD="psql -U postgres -h localhost" ./00_run_all.sh
```

Atau secara manual:

```bash
createdb campuscare
psql -d campuscare -v ON_ERROR_STOP=1 -f 01_schema.sql
psql -d campuscare -v ON_ERROR_STOP=1 -f 02_seed_testing_accounts.sql
psql -d campuscare -f 03_integrity_tests.sql      # pengujian, semuanya di-ROLLBACK
```

Setelah seed, tiga akun testing dapat dipakai:

| Role | Email | Kata sandi awal |
|---|---|---|
| Admin | admin@campuscare.test | CampusCare123! |
| Petugas | petugas@campuscare.test | CampusCare123! |
| Pelapor | pelapor@campuscare.test | CampusCare123! |

Konfigurasi environment untuk backend (contoh):

```env
DATABASE_URL=postgresql://campuscare_app:GANTI_PASSWORD@localhost:5432/campuscare
DB_POOL_MIN=2
DB_POOL_MAX=10
```

Gunakan pengguna database khusus aplikasi dengan hak `SELECT, INSERT, UPDATE, DELETE` saja, bukan superuser. Sediakan juga pengguna terpisah untuk migrasi yang memiliki hak DDL.

Seed bersifat idempotent. Menjalankannya ulang tidak membuat duplikat, karena memakai `ON CONFLICT DO NOTHING`.

## 13. Hasil pengujian integritas

Pengujian dijalankan pada PostgreSQL 16.16. Setiap skenario yang harus ditolak dinyatakan lulus hanya jika error yang muncul berasal dari kelas `23` (pelanggaran integritas). Error lain, misalnya kolom tidak ditemukan, dihitung sebagai FAIL. Aturan ini dipasang setelah pengujian awal menunjukkan bahwa error `42703` sempat lolos sebagai "ditolak" secara tidak tepat.

Ringkasan:
- Master data: 7 skenario (duplikat, kosong, cascade, RESTRICT)
- Pengguna dan profil: 9 skenario (email, role, profil, NIM ganda, wajib ganti sandi)
- Pengaduan: 6 skenario (status, alasan, format ID, pemilik, snapshot lokasi)
- Penugasan: 8 skenario (penugasan aktif ganda, penolakan, pengalihan, riwayat)
- Jadwal, penyelesaian, rating: 10 skenario
- Notifikasi dan deduplikasi: 4 skenario
- Penghapusan dan cascade: 2 skenario

Total: 7 + 9 + 6 + 8 + 10 + 4 + 2 = 46 skenario.

Hasil lengkap ada di `hasil_pengujian.txt`. Semua 46 skenario lulus.

Dua bug ditemukan selama pengujian dan sudah diperbaiki:
1. Trigger `updated_at` terpasang pada `assignments`, padahal tabel itu tidak memiliki kolom tersebut.
2. Skenario penyelesaian menggunakan subquery yang tidak menghasilkan baris, sehingga uji tampak lulus tanpa menguji apa pun. Skenario sudah diganti dengan kasus yang benar-benar memicu FK komposit.

## 14. Koordinasi dengan Backend Developer

Hal-hal berikut perlu disepakati sebelum integrasi final:

1. **DBMS dan driver.** Konfirmasi PostgreSQL atau Oracle sesuai ketentuan tugas.
2. **Algoritma hash.** Pilih bcrypt atau argon2id. Seed harus dibuat ulang bila berbeda.
3. **Pemetaan error.** SQLSTATE `23503` pada penghapusan lokasi menjadi 409 `LOCATION_IN_USE`. SQLSTATE `23505` pada nama duplikat menjadi 409 `DUPLICATE`. SQLSTATE `23514` menjadi 400.
4. **Identitas kategori dan lokasi.** Frontend memakai nama sebagai key (`PATCH /categories/:key`). Database memakai integer id. Backend perlu menyediakan id dalam snapshot `workspace`, atau frontend diubah agar memakai id.
5. **Batas panjang.** Batas yang dipilih: judul 200 karakter, nama barang 140, keahlian 160, nama kategori 80, nama gedung 100, nama lantai 60, nama ruangan 100, alamat peta 255, email 254. Frontend sebaiknya menampilkan batas yang sama.
6. **Foto.** Konfirmasi mekanisme penyimpanan file dan format path.
7. **Transaksi aksi pengaduan.** Setiap aksi dalam bagian 6 harus memakai transaksi dan `SELECT ... FOR UPDATE` pada baris `reports` untuk mencegah dua Admin menugaskan pengaduan yang sama secara bersamaan. Partial unique index menjadi lapisan terakhir, tetapi kunci baris mencegah error yang membingungkan.
8. **Zona waktu.** Jadwal disimpan sebagai `TIMESTAMPTZ` (UTC). Tampilan memakai Asia/Jakarta sesuai README.
9. **Pembersihan notifikasi.** Backend harus membuat notifikasi dan kunci dedup dalam transaksi yang sama.

## 15. Data dictionary

Bagian ini dibuat langsung dari katalog PostgreSQL setelah skema diuji, sehingga sesuai dengan database yang dihasilkan. Kolom ber-`Default / keterangan` kosong tidak memiliki default.


#### `admin_profiles`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `user_id` | VARCHAR(40) | Ya |  |
| `role` | VARCHAR(10) | Ya | `'Admin'::character varying` |
| `job_title` | VARCHAR(100) | Tidak |  |

#### `assignments`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `id` | BIGINT | Ya | Identity (auto) |
| `report_id` | VARCHAR(20) | Ya |  |
| `officer_id` | VARCHAR(40) | Ya |  |
| `officer_role` | VARCHAR(10) | Ya | `'Petugas'::character varying` |
| `assigned_by` | VARCHAR(40) | Ya |  |
| `assigned_by_role` | VARCHAR(10) | Ya | `'Admin'::character varying` |
| `status` | VARCHAR(12) | Ya | `'offered'::character varying` |
| `assigned_at` | TIMESTAMPTZ | Ya | `now()` |
| `responded_at` | TIMESTAMPTZ | Tidak |  |
| `decline_reason` | TEXT | Tidak |  |
| `rejection_request` | TEXT | Tidak |  |
| `rejection_requested_at` | TIMESTAMPTZ | Tidak |  |
| `closed_at` | TIMESTAMPTZ | Tidak |  |

#### `buildings`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `id` | INTEGER | Ya | Identity (auto) |
| `name` | VARCHAR(100) | Ya |  |
| `map_address` | VARCHAR(255) | Tidak |  |
| `created_at` | TIMESTAMPTZ | Ya | `now()` |
| `updated_at` | TIMESTAMPTZ | Ya | `now()` |

#### `categories`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `id` | INTEGER | Ya | Identity (auto) |
| `name` | VARCHAR(80) | Ya |  |
| `created_at` | TIMESTAMPTZ | Ya | `now()` |
| `updated_at` | TIMESTAMPTZ | Ya | `now()` |

#### `comments`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `id` | BIGINT | Ya | Identity (auto) |
| `report_id` | VARCHAR(20) | Ya |  |
| `author_id` | VARCHAR(40) | Ya |  |
| `body` | TEXT | Ya |  |
| `created_at` | TIMESTAMPTZ | Ya | `now()` |

#### `completions`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `assignment_id` | BIGINT | Ya |  |
| `report_id` | VARCHAR(20) | Ya |  |
| `completed_at` | TIMESTAMPTZ | Ya | `now()` |
| `result_note` | TEXT | Ya |  |
| `after_photo_path` | VARCHAR(255) | Ya |  |

#### `floors`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `id` | INTEGER | Ya | Identity (auto) |
| `building_id` | INTEGER | Ya |  |
| `name` | VARCHAR(60) | Ya |  |
| `created_at` | TIMESTAMPTZ | Ya | `now()` |
| `updated_at` | TIMESTAMPTZ | Ya | `now()` |

#### `notification_dedup`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `recipient_id` | VARCHAR(40) | Ya |  |
| `report_id` | VARCHAR(20) | Ya |  |
| `type` | VARCHAR(40) | Ya |  |
| `event_key` | VARCHAR(120) | Ya |  |
| `created_at` | TIMESTAMPTZ | Ya | `now()` |

#### `notifications`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `id` | BIGINT | Ya | Identity (auto) |
| `recipient_id` | VARCHAR(40) | Ya |  |
| `report_id` | VARCHAR(20) | Ya |  |
| `type` | VARCHAR(40) | Ya |  |
| `title` | VARCHAR(200) | Ya |  |
| `body` | TEXT | Ya |  |
| `is_read` | BOOLEAN | Ya | `false` |
| `created_at` | TIMESTAMPTZ | Ya | `now()` |

#### `officer_profiles`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `user_id` | VARCHAR(40) | Ya |  |
| `role` | VARCHAR(10) | Ya | `'Petugas'::character varying` |
| `skills` | VARCHAR(160) | Ya | `''::character varying` |

#### `ratings`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `report_id` | VARCHAR(20) | Ya |  |
| `rater_id` | VARCHAR(40) | Ya |  |
| `score` | SMALLINT | Ya |  |
| `review` | TEXT | Ya |  |
| `created_at` | TIMESTAMPTZ | Ya | `now()` |

#### `report_events`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `id` | BIGINT | Ya | Identity (auto) |
| `report_id` | VARCHAR(20) | Ya |  |
| `assignment_id` | BIGINT | Tidak |  |
| `action` | VARCHAR(30) | Ya |  |
| `actor_id` | VARCHAR(40) | Ya |  |
| `from_status` | VARCHAR(10) | Tidak |  |
| `to_status` | VARCHAR(10) | Tidak |  |
| `note` | TEXT | Tidak |  |
| `scheduled_at` | TIMESTAMPTZ | Tidak |  |
| `created_at` | TIMESTAMPTZ | Ya | `now()` |

#### `reporter_profiles`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `user_id` | VARCHAR(40) | Ya |  |
| `role` | VARCHAR(10) | Ya | `'Pelapor'::character varying` |
| `reporter_type` | VARCHAR(30) | Tidak |  |
| `academic_id` | VARCHAR(30) | Tidak |  |
| `faculty` | VARCHAR(100) | Tidak |  |
| `program` | VARCHAR(100) | Tidak |  |

#### `reports`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `id` | VARCHAR(20) | Ya |  |
| `owner_id` | VARCHAR(40) | Ya |  |
| `owner_role` | VARCHAR(10) | Ya | `'Pelapor'::character varying` |
| `category_id` | INTEGER | Ya |  |
| `room_id` | INTEGER | Ya |  |
| `loc_building_name` | VARCHAR(100) | Ya |  |
| `loc_floor_name` | VARCHAR(60) | Ya |  |
| `loc_room_name` | VARCHAR(100) | Ya |  |
| `facility_name` | VARCHAR(140) | Ya |  |
| `title` | VARCHAR(200) | Ya |  |
| `description` | TEXT | Ya |  |
| `before_photo_path` | VARCHAR(255) | Ya |  |
| `status` | VARCHAR(10) | Ya | `'Menunggu'::character varying` |
| `verified` | BOOLEAN | Ya | `false` |
| `rejection_reason` | TEXT | Tidak |  |
| `created_at` | TIMESTAMPTZ | Ya | `now()` |
| `updated_at` | TIMESTAMPTZ | Ya | `now()` |

#### `rooms`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `id` | INTEGER | Ya | Identity (auto) |
| `floor_id` | INTEGER | Ya |  |
| `name` | VARCHAR(100) | Ya |  |
| `created_at` | TIMESTAMPTZ | Ya | `now()` |
| `updated_at` | TIMESTAMPTZ | Ya | `now()` |

#### `schedules`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `id` | BIGINT | Ya | Identity (auto) |
| `assignment_id` | BIGINT | Ya |  |
| `scheduled_at` | TIMESTAMPTZ | Ya |  |
| `is_current` | BOOLEAN | Ya | `true` |
| `set_by` | VARCHAR(40) | Ya |  |
| `note` | TEXT | Tidak |  |
| `created_at` | TIMESTAMPTZ | Ya | `now()` |

#### `users`

| Kolom | Tipe | Wajib | Default / keterangan |
|---|---|---|---|
| `id` | VARCHAR(40) | Ya |  |
| `name` | VARCHAR(100) | Ya |  |
| `email` | VARCHAR(254) | Ya |  |
| `password_hash` | VARCHAR(255) | Ya |  |
| `phone` | VARCHAR(30) | Tidak |  |
| `avatar_path` | VARCHAR(255) | Tidak |  |
| `role` | VARCHAR(10) | Ya |  |
| `active` | BOOLEAN | Ya | `true` |
| `must_change_password` | BOOLEAN | Ya | `false` |
| `created_at` | TIMESTAMPTZ | Ya | `now()` |
| `updated_at` | TIMESTAMPTZ | Ya | `now()` |
