-- =============================================================================
-- CampusCare - Seed tiga akun testing (Admin, Petugas, Pelapor)
-- Hanya menambahkan akun dan profil. Tidak ada data demo lain.
-- Kredensial mengikuti README: kata sandi awal CampusCare123!
-- Hash di bawah adalah SHA-256(email|password), sama dengan mock frontend.
-- Jika backend memakai algoritma lain (mis. bcrypt/argon2), hash harus dibuat ulang
-- dengan algoritma tersebut. Lihat dokumentasi bagian "Hash kata sandi".
-- Jalankan setelah 01_schema.sql. Aman dijalankan ulang (idempotent).
-- =============================================================================

BEGIN;

INSERT INTO users (id, name, email, password_hash, phone, role, active, must_change_password) VALUES
  ('u0', 'Alya Rahman', 'admin@campuscare.test',
   'cfacec2faeb8098a13d4c539e98404ee78978594974fbd2f8ce5b3c39dd01e1e', NULL, 'Admin', TRUE, FALSE),
  ('u1', 'Rafi Putra', 'petugas@campuscare.test',
   '0df1797211f019119a6c01aa9890844e22d6453d501198044dc6594a80be940e', NULL, 'Petugas', TRUE, FALSE),
  ('u2', 'Nadia Aulia', 'pelapor@campuscare.test',
   'f4fdd17157f4b7f8c933cd0f073a62696773039b889e080c9bba0d6658785dce', NULL, 'Pelapor', TRUE, FALSE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO admin_profiles (user_id, job_title) VALUES ('u0', NULL)
  ON CONFLICT (user_id) DO NOTHING;

INSERT INTO officer_profiles (user_id, skills) VALUES ('u1', '')
  ON CONFLICT (user_id) DO NOTHING;

-- Data identitas Pelapor belum tersedia pada akun testing, sehingga dibiarkan NULL.
-- Aturan wajib diisi berlaku saat registrasi melalui aplikasi.
INSERT INTO reporter_profiles (user_id) VALUES ('u2')
  ON CONFLICT (user_id) DO NOTHING;

COMMIT;
