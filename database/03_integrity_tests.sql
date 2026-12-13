-- =============================================================================
-- CampusCare - Pengujian integritas data
-- Jalankan setelah 01_schema.sql dan 02_seed_testing_accounts.sql.
-- Seluruh pengujian berjalan di dalam satu transaksi dan di-ROLLBACK di akhir,
-- sehingga database tidak berubah.
-- Setiap skenario mencetak PASS atau FAIL. Skenario "harus ditolak" dianggap PASS
-- jika database menolak operasi tersebut.
-- =============================================================================
\set ON_ERROR_STOP 0
BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.expect_reject(label text, stmt text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE stmt;
  RAISE NOTICE 'FAIL  (seharusnya ditolak, tetapi berhasil): %', label;
EXCEPTION WHEN OTHERS THEN
  IF SQLSTATE LIKE '23%' THEN
    RAISE NOTICE 'PASS  ditolak [%]: %', SQLSTATE, label;
  ELSE
    RAISE NOTICE 'FAIL  ditolak karena alasan lain [%] %: %', SQLSTATE, SQLERRM, label;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.expect_ok(label text, stmt text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE stmt;
  RAISE NOTICE 'PASS  diterima: %', label;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'FAIL  (seharusnya diterima): % -> %', label, SQLERRM;
END $$;

-- ---- Data uji dasar -------------------------------------------------------
INSERT INTO categories (name) VALUES ('AC'), ('Proyektor');
INSERT INTO buildings (name, map_address) VALUES ('Gedung Uji A', 'Jakarta');
INSERT INTO floors (building_id, name) SELECT id, 'Lantai 1' FROM buildings WHERE name = 'Gedung Uji A';
INSERT INTO rooms (floor_id, name) SELECT f.id, 'R101' FROM floors f JOIN buildings b ON b.id = f.building_id
  WHERE b.name = 'Gedung Uji A' AND f.name = 'Lantai 1';

INSERT INTO reports (id, owner_id, category_id, room_id, loc_building_name, loc_floor_name, loc_room_name,
                     facility_name, title, description, before_photo_path)
SELECT 'CC-TEST0001', 'u2', c.id, r.id, 'Gedung Uji A', 'Lantai 1', 'R101',
       'AC Split', 'AC bocor', 'Air menetes dari unit', 'uploads/test1.jpg'
FROM categories c, rooms r WHERE c.name = 'AC' AND r.name = 'R101';

-- ---- A. Master data ---------------------------------------------------------
SELECT pg_temp.expect_reject('kategori duplikat dengan huruf berbeda',
  $q$INSERT INTO categories (name) VALUES ('  ac  ')$q$);
SELECT pg_temp.expect_reject('nama gedung kosong',
  $q$INSERT INTO buildings (name) VALUES ('   ')$q$);
SELECT pg_temp.expect_reject('lantai duplikat dalam gedung yang sama',
  $q$INSERT INTO floors (building_id, name) SELECT id, 'lantai 1' FROM buildings WHERE name='Gedung Uji A'$q$);
SELECT pg_temp.expect_ok('nama lantai sama di gedung berbeda',
  $q$INSERT INTO buildings (name) VALUES ('Gedung Uji B'); INSERT INTO floors (building_id, name) SELECT id,'Lantai 1' FROM buildings WHERE name='Gedung Uji B'$q$);

-- Kategori dipakai pengaduan -> tidak boleh dihapus
SELECT pg_temp.expect_reject('hapus kategori yang dipakai pengaduan',
  $q$DELETE FROM categories WHERE name = 'AC'$q$);

-- Hapus gedung yang lokasinya dipakai pengaduan -> harus ditolak seluruhnya
SELECT pg_temp.expect_reject('hapus gedung yang lokasinya dipakai pengaduan (RESTRICT)',
  $q$DELETE FROM buildings WHERE name = 'Gedung Uji A'$q$);
SELECT pg_temp.expect_ok('hapus gedung tanpa pengaduan cascade ke lantai dan ruangan',
  $q$DELETE FROM buildings WHERE name = 'Gedung Uji B'$q$);

-- ---- B. Pengguna dan profil --------------------------------------------------
SELECT pg_temp.expect_reject('email tidak huruf kecil',
  $q$INSERT INTO users (id,name,email,password_hash,role) VALUES ('x1','X','Upper@Test.id','h','Pelapor')$q$);
SELECT pg_temp.expect_reject('email duplikat',
  $q$INSERT INTO users (id,name,email,password_hash,role) VALUES ('x2','X','admin@campuscare.test','h','Pelapor')$q$);
SELECT pg_temp.expect_reject('role tidak valid',
  $q$INSERT INTO users (id,name,email,password_hash,role) VALUES ('x3','X','x3@t.id','h','Dosen')$q$);
SELECT pg_temp.expect_reject('Pelapor memakai profil Admin (role tidak cocok)',
  $q$INSERT INTO admin_profiles (user_id) VALUES ('u2')$q$);
SELECT pg_temp.expect_reject('Mahasiswa tanpa program studi',
  $q$UPDATE reporter_profiles SET reporter_type='Mahasiswa', academic_id='1234', faculty='FST' WHERE user_id='u2'$q$);
SELECT pg_temp.expect_reject('jenis pengguna tanpa NIM/NIP',
  $q$UPDATE reporter_profiles SET reporter_type='Dosen', academic_id=NULL, faculty='FST' WHERE user_id='u2'$q$);
SELECT pg_temp.expect_ok('Mahasiswa lengkap',
  $q$UPDATE reporter_profiles SET reporter_type='Mahasiswa', academic_id='1234567', faculty='FST', program='Teknik Informatika' WHERE user_id='u2'$q$);
SELECT pg_temp.expect_reject('NIM/NIP ganda',
  $q$INSERT INTO users (id,name,email,password_hash,role) VALUES ('x4','Y','y4@t.id','h','Pelapor');
     INSERT INTO reporter_profiles (user_id, reporter_type, academic_id) VALUES ('x4','Dosen','1234567')$q$);
SELECT pg_temp.expect_reject('Petugas tanpa wajib ganti sandi untuk Pelapor',
  $q$UPDATE users SET must_change_password = TRUE WHERE id = 'u2'$q$);

-- ---- C. Pengaduan -------------------------------------------------------------
SELECT pg_temp.expect_reject('status Ditolak tanpa alasan penolakan',
  $q$UPDATE reports SET status='Ditolak' WHERE id='CC-TEST0001'$q$);
SELECT pg_temp.expect_reject('status di luar daftar',
  $q$UPDATE reports SET status='Dibatalkan' WHERE id='CC-TEST0001'$q$);
SELECT pg_temp.expect_reject('Petugas sebagai pemilik pengaduan',
  $q$INSERT INTO reports (id, owner_id, category_id, room_id, loc_building_name, loc_floor_name, loc_room_name,
      facility_name, title, description, before_photo_path)
     SELECT 'CC-TEST0002','u1',c.id,r.id,'a','b','c','f','t','d','p' FROM categories c, rooms r WHERE c.name='AC' AND r.name='R101'$q$);
SELECT pg_temp.expect_reject('ID pengaduan tidak sesuai format',
  $q$INSERT INTO reports (id, owner_id, category_id, room_id, loc_building_name, loc_floor_name, loc_room_name,
      facility_name, title, description, before_photo_path)
     SELECT 'LAPOR-1','u2',c.id,r.id,'a','b','c','f','t','d','p' FROM categories c, rooms r WHERE c.name='AC' AND r.name='R101'$q$);
-- Ubah nama lokasi master tidak mengubah salinan lokasi pada riwayat pengaduan
SELECT pg_temp.expect_ok('ubah nama ruangan master',
  $q$UPDATE rooms SET name='R101 Baru' WHERE name='R101'$q$);
SELECT pg_temp.expect_ok('riwayat lokasi tetap terjaga setelah master berubah',
  $q$DO $$ BEGIN IF (SELECT loc_room_name FROM reports WHERE id='CC-TEST0001') <> 'R101' THEN RAISE EXCEPTION 'snapshot berubah'; END IF; END $$$q$);

-- ---- D. Penugasan -------------------------------------------------------------
SELECT pg_temp.expect_ok('penugasan pertama (offered) ke Petugas',
  $q$INSERT INTO assignments (report_id, officer_id, assigned_by) VALUES ('CC-TEST0001','u1','u0')$q$);
SELECT pg_temp.expect_reject('penugasan aktif kedua untuk pengaduan yang sama',
  $q$INSERT INTO assignments (report_id, officer_id, assigned_by) VALUES ('CC-TEST0001','u1','u0')$q$);
SELECT pg_temp.expect_reject('Admin ditugaskan sebagai Petugas',
  $q$INSERT INTO assignments (report_id, officer_id, assigned_by) VALUES ('CC-TEST0001','u0','u0')$q$);
SELECT pg_temp.expect_reject('status accepted tanpa waktu respons',
  $q$UPDATE assignments SET status='accepted' WHERE report_id='CC-TEST0001'$q$);
-- Petugas menolak -> penugasan dipertahankan sebagai riwayat, lalu dialihkan
SELECT pg_temp.expect_reject('tolak tanpa alasan',
  $q$UPDATE assignments SET status='declined', responded_at=now() WHERE report_id='CC-TEST0001' AND status='offered'$q$);
SELECT pg_temp.expect_ok('tolak dengan alasan',
  $q$UPDATE assignments SET status='declined', responded_at=now(), decline_reason='Sedang tugas lain' WHERE report_id='CC-TEST0001' AND status='offered'$q$);
SELECT pg_temp.expect_ok('alihkan ke petugas lain setelah penolakan (riwayat tetap ada)',
  $q$INSERT INTO assignments (report_id, officer_id, assigned_by) SELECT 'CC-TEST0001','u1','u0'$q$);
SELECT pg_temp.expect_ok('jumlah riwayat penugasan = 2 (1 declined, 1 offered)',
  $q$DO $$ BEGIN IF (SELECT count(*) FROM assignments WHERE report_id='CC-TEST0001') <> 2 THEN RAISE EXCEPTION 'jumlah salah'; END IF; END $$$q$);

-- ---- E. Jadwal, penyelesaian, rating -----------------------------------------
SELECT pg_temp.expect_ok('jadwal pertama',
  $q$INSERT INTO schedules (assignment_id, scheduled_at, set_by)
     SELECT id, now() + interval '1 day', 'u1' FROM assignments WHERE report_id='CC-TEST0001' AND status='offered'$q$);
SELECT pg_temp.expect_reject('dua jadwal berlaku untuk penugasan yang sama',
  $q$INSERT INTO schedules (assignment_id, scheduled_at, set_by)
     SELECT id, now() + interval '2 day', 'u1' FROM assignments WHERE report_id='CC-TEST0001' AND status='offered'$q$);
SELECT pg_temp.expect_ok('ubah jadwal: jadwal lama dinonaktifkan lalu jadwal baru',
  $q$UPDATE schedules SET is_current=FALSE WHERE is_current;
     INSERT INTO schedules (assignment_id, scheduled_at, set_by)
     SELECT id, now() + interval '2 day', 'u1' FROM assignments WHERE report_id='CC-TEST0001' AND status='offered'$q$);
INSERT INTO reports (id, owner_id, category_id, room_id, loc_building_name, loc_floor_name, loc_room_name,
                     facility_name, title, description, before_photo_path)
SELECT 'CC-TEST0003', 'u2', c.id, r.id, 'Gedung Uji A', 'Lantai 1', 'R101',
       'AC Split 2', 'AC kedua', 'Uji', 'uploads/test3.jpg'
FROM categories c, rooms r WHERE c.name = 'AC' AND r.name LIKE 'R101%';
INSERT INTO assignments (report_id, officer_id, assigned_by) VALUES ('CC-TEST0003','u1','u0');
SELECT pg_temp.expect_reject('penyelesaian yang penugasannya milik pengaduan lain (FK komposit)',
  $q$INSERT INTO completions (assignment_id, report_id, result_note, after_photo_path)
     SELECT a.id, 'CC-TEST0003', 'ok', 'p' FROM assignments a WHERE a.report_id='CC-TEST0001' AND a.status='declined'$q$);
SELECT pg_temp.expect_ok('penyelesaian dengan foto dan catatan',
  $q$UPDATE assignments SET status='accepted', responded_at=now() WHERE report_id='CC-TEST0001' AND status='offered';
     INSERT INTO completions (assignment_id, report_id, result_note, after_photo_path)
     SELECT id, report_id, 'Freon diisi ulang', 'uploads/after1.jpg' FROM assignments WHERE report_id='CC-TEST0001' AND status='accepted'$q$);
SELECT pg_temp.expect_reject('penugasan aktif ganda untuk pengaduan yang sudah punya penugasan aktif',
  $q$INSERT INTO assignments (report_id, officer_id, assigned_by) VALUES ('CC-TEST0001','u1','u0');
     UPDATE assignments SET status='completed', closed_at=now() WHERE report_id='CC-TEST0001' AND status='accepted';
     INSERT INTO completions (assignment_id, report_id, result_note, after_photo_path)
     SELECT id, report_id, 'dua', 'p' FROM assignments WHERE report_id='CC-TEST0001' AND status='offered'$q$);
SELECT pg_temp.expect_reject('rating dengan skor 6',
  $q$INSERT INTO ratings (report_id, rater_id, score, review) VALUES ('CC-TEST0001','u2',6,'bagus')$q$);
SELECT pg_temp.expect_reject('rating oleh bukan pemilik pengaduan',
  $q$INSERT INTO ratings (report_id, rater_id, score, review) VALUES ('CC-TEST0001','u1',5,'bagus')$q$);
SELECT pg_temp.expect_ok('rating pertama oleh pemilik',
  $q$INSERT INTO ratings (report_id, rater_id, score, review) VALUES ('CC-TEST0001','u2',5,'Cepat')$q$);
SELECT pg_temp.expect_reject('rating kedua untuk pengaduan yang sama',
  $q$INSERT INTO ratings (report_id, rater_id, score, review) VALUES ('CC-TEST0001','u2',4,'Lagi')$q$);

-- ---- F. Notifikasi dan deduplikasi ---------------------------------------------
SELECT pg_temp.expect_ok('notifikasi masuk ke kotak masuk pemilik',
  $q$INSERT INTO notifications (recipient_id, report_id, type, title, body)
     VALUES ('u2','CC-TEST0001','reportSent','Pengaduan berhasil terkirim','Menunggu konfirmasi')$q$);
SELECT pg_temp.expect_reject('notifikasi dengan jenis tidak dikenal',
  $q$INSERT INTO notifications (recipient_id, report_id, type, title, body)
     VALUES ('u2','CC-TEST0001','jenisAneh','t','b')$q$);
SELECT pg_temp.expect_ok('kunci dedup pertama',
  $q$INSERT INTO notification_dedup VALUES ('u2','CC-TEST0001','ratingReminder','review')$q$);
SELECT pg_temp.expect_reject('kunci dedup kedua (pengingat tidak boleh ganda)',
  $q$INSERT INTO notification_dedup VALUES ('u2','CC-TEST0001','ratingReminder','review')$q$);

-- ---- G. Penghapusan pengaduan -----------------------------------------------
SELECT pg_temp.expect_ok('hapus pengaduan mengikuti cascade ke riwayat anaknya',
  $q$DELETE FROM reports WHERE id='CC-TEST0001'$q$);
SELECT pg_temp.expect_ok('setelah pengaduan dihapus, tidak ada sisa penugasan/event/rating',
  $q$DO $$ BEGIN
     IF EXISTS (SELECT 1 FROM assignments WHERE report_id='CC-TEST0001')
        OR EXISTS (SELECT 1 FROM ratings WHERE report_id='CC-TEST0001') THEN
       RAISE EXCEPTION 'sisa data';
     END IF; END $$$q$);

ROLLBACK;
\echo '--- Selesai. Semua perubahan uji dibatalkan (ROLLBACK). ---'
