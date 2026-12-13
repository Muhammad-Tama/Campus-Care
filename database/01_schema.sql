-- =============================================================================
-- CampusCare - Skema Database (PostgreSQL 16)
-- Urutan: jalankan file ini pertama, kemudian 02_seed_testing_accounts.sql.
-- Semua tabel dibuat tanpa data operasional (tidak ada data demo).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- Fungsi bantu: perbarui updated_at setiap UPDATE
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- -----------------------------------------------------------------------------
-- 1. USERS dan profil per role
-- -----------------------------------------------------------------------------
CREATE TABLE users (
  id                   VARCHAR(40)  PRIMARY KEY,
  name                 VARCHAR(100) NOT NULL CHECK (btrim(name) <> ''),
  email                VARCHAR(254) NOT NULL CHECK (email = lower(email) AND email LIKE '%_@_%'),
  password_hash        VARCHAR(255) NOT NULL,            -- hash dari backend (lihat dokumentasi)
  phone                VARCHAR(30),
  avatar_path          VARCHAR(255),                     -- referensi file foto profil
  role                 VARCHAR(10)  NOT NULL CHECK (role IN ('Admin', 'Petugas', 'Pelapor')),
  active               BOOLEAN      NOT NULL DEFAULT TRUE,
  must_change_password BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),
  -- Hanya Petugas yang boleh diwajibkan mengganti kata sandi awal.
  CONSTRAINT users_must_change_petugas_only CHECK (NOT must_change_password OR role = 'Petugas'),
  -- Target komposit untuk FK yang memastikan role pengguna.
  CONSTRAINT users_id_role_uq UNIQUE (id, role)
);
CREATE UNIQUE INDEX users_email_uq ON users (email);
CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE admin_profiles (
  user_id   VARCHAR(40) PRIMARY KEY,
  role      VARCHAR(10) NOT NULL DEFAULT 'Admin' CHECK (role = 'Admin'),
  job_title VARCHAR(100),                                 -- Jabatan
  CONSTRAINT admin_profiles_user_fk FOREIGN KEY (user_id, role)
    REFERENCES users (id, role) ON DELETE CASCADE
);

CREATE TABLE officer_profiles (
  user_id   VARCHAR(40) PRIMARY KEY,
  role      VARCHAR(10)  NOT NULL DEFAULT 'Petugas' CHECK (role = 'Petugas'),
  skills    VARCHAR(160) NOT NULL DEFAULT '',             -- Keahlian (teks bebas, sesuai frontend)
  CONSTRAINT officer_profiles_user_fk FOREIGN KEY (user_id, role)
    REFERENCES users (id, role) ON DELETE CASCADE
);

CREATE TABLE reporter_profiles (
  user_id       VARCHAR(40)  PRIMARY KEY,
  role          VARCHAR(10)  NOT NULL DEFAULT 'Pelapor' CHECK (role = 'Pelapor'),
  reporter_type VARCHAR(30)  CHECK (reporter_type IN ('Mahasiswa', 'Dosen', 'Tenaga Kependidikan')),
  academic_id   VARCHAR(30),                              -- NIM untuk Mahasiswa, NIP untuk lainnya
  faculty       VARCHAR(100),                             -- Fakultas
  program       VARCHAR(100),                             -- Program studi / jurusan
  CONSTRAINT reporter_profiles_user_fk FOREIGN KEY (user_id, role)
    REFERENCES users (id, role) ON DELETE CASCADE,
  -- Jenis dan NIM/NIP harus diisi bersama; Mahasiswa wajib mengisi program studi.
  CONSTRAINT reporter_identity_complete CHECK (
    (reporter_type IS NULL AND academic_id IS NULL)
    OR (reporter_type IS NOT NULL AND academic_id IS NOT NULL
        AND (reporter_type <> 'Mahasiswa' OR program IS NOT NULL))
  )
);
CREATE UNIQUE INDEX reporter_academic_id_uq ON reporter_profiles (academic_id)
  WHERE academic_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 2. MASTER DATA: kategori dan lokasi (Gedung -> Lantai -> Ruangan/Area)
-- -----------------------------------------------------------------------------
CREATE TABLE categories (
  id         INTEGER      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       VARCHAR(80)  NOT NULL CHECK (btrim(name) <> ''),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
-- Nama kategori unik tanpa membedakan huruf besar/kecil dan spasi di tepi.
CREATE UNIQUE INDEX categories_name_uq ON categories (lower(btrim(name)));
CREATE TRIGGER categories_set_updated_at BEFORE UPDATE ON categories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE buildings (
  id          INTEGER      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        VARCHAR(100) NOT NULL CHECK (btrim(name) <> ''),
  map_address VARCHAR(255),                               -- alamat untuk Google Maps (opsional)
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX buildings_name_uq ON buildings (lower(btrim(name)));
CREATE TRIGGER buildings_set_updated_at BEFORE UPDATE ON buildings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE floors (
  id          INTEGER     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  building_id INTEGER     NOT NULL REFERENCES buildings (id) ON DELETE CASCADE,
  name        VARCHAR(60) NOT NULL CHECK (btrim(name) <> ''),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Unique index ini juga melayani pencarian floors berdasarkan building_id.
CREATE UNIQUE INDEX floors_building_name_uq ON floors (building_id, lower(btrim(name)));
CREATE TRIGGER floors_set_updated_at BEFORE UPDATE ON floors
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE rooms (
  id         INTEGER      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  floor_id   INTEGER      NOT NULL REFERENCES floors (id) ON DELETE CASCADE,
  name       VARCHAR(100) NOT NULL CHECK (btrim(name) <> ''),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX rooms_floor_name_uq ON rooms (floor_id, lower(btrim(name)));
CREATE TRIGGER rooms_set_updated_at BEFORE UPDATE ON rooms
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. REPORTS (pengaduan)
-- -----------------------------------------------------------------------------
CREATE TABLE reports (
  id                 VARCHAR(20)  PRIMARY KEY CHECK (id ~ '^CC-[A-Z0-9]{8}$'),
  owner_id           VARCHAR(40)  NOT NULL,
  owner_role         VARCHAR(10)  NOT NULL DEFAULT 'Pelapor' CHECK (owner_role = 'Pelapor'),
  category_id        INTEGER      NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
  room_id            INTEGER      NOT NULL REFERENCES rooms (id) ON DELETE RESTRICT,
  -- Salinan nama lokasi saat pengaduan dibuat. Menjaga riwayat jika nama master berubah.
  loc_building_name  VARCHAR(100) NOT NULL,
  loc_floor_name     VARCHAR(60)  NOT NULL,
  loc_room_name      VARCHAR(100) NOT NULL,
  facility_name      VARCHAR(140) NOT NULL CHECK (btrim(facility_name) <> ''),
  title              VARCHAR(200) NOT NULL CHECK (btrim(title) <> ''),
  description        TEXT         NOT NULL CHECK (btrim(description) <> ''),
  before_photo_path  VARCHAR(255) NOT NULL,               -- foto bukti pengaduan
  status             VARCHAR(10)  NOT NULL DEFAULT 'Menunggu'
                     CHECK (status IN ('Menunggu', 'Diproses', 'Selesai', 'Ditolak')),
  verified           BOOLEAN      NOT NULL DEFAULT FALSE, -- sudah dikonfirmasi Admin
  rejection_reason   TEXT,                                -- alasan penolakan laporan
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT reports_owner_fk FOREIGN KEY (owner_id, owner_role)
    REFERENCES users (id, role) ON DELETE RESTRICT,
  CONSTRAINT reports_rejection_reason_required CHECK (
    status <> 'Ditolak' OR (rejection_reason IS NOT NULL AND btrim(rejection_reason) <> '')),
  -- Target komposit: rating hanya boleh diberikan oleh pemilik pengaduan.
  CONSTRAINT reports_id_owner_uq UNIQUE (id, owner_id)
);
CREATE INDEX reports_status_created_idx ON reports (status, created_at DESC);
CREATE INDEX reports_owner_created_idx  ON reports (owner_id, created_at DESC);
CREATE INDEX reports_category_idx       ON reports (category_id);
CREATE INDEX reports_room_idx           ON reports (room_id);
CREATE TRIGGER reports_set_updated_at BEFORE UPDATE ON reports
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. ASSIGNMENTS (penugasan). Satu pengaduan dapat memiliki banyak riwayat
--    penugasan, tetapi hanya satu yang aktif (offered atau accepted).
-- -----------------------------------------------------------------------------
CREATE TABLE assignments (
  id                      BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  report_id               VARCHAR(20)  NOT NULL REFERENCES reports (id) ON DELETE CASCADE,
  officer_id              VARCHAR(40)  NOT NULL,
  officer_role            VARCHAR(10)  NOT NULL DEFAULT 'Petugas' CHECK (officer_role = 'Petugas'),
  assigned_by             VARCHAR(40)  NOT NULL,
  assigned_by_role        VARCHAR(10)  NOT NULL DEFAULT 'Admin' CHECK (assigned_by_role = 'Admin'),
  status                  VARCHAR(12)  NOT NULL DEFAULT 'offered'
                          CHECK (status IN ('offered', 'accepted', 'declined', 'cancelled', 'completed')),
  assigned_at             TIMESTAMPTZ  NOT NULL DEFAULT now(),  -- waktu penugasan
  responded_at            TIMESTAMPTZ,                          -- waktu terima atau tolak
  decline_reason          TEXT,                                 -- alasan penolakan Petugas
  rejection_request       TEXT,                                 -- permintaan penolakan laporan oleh Petugas
  rejection_requested_at  TIMESTAMPTZ,
  closed_at               TIMESTAMPTZ,                          -- waktu dibatalkan atau selesai
  CONSTRAINT assignments_officer_fk FOREIGN KEY (officer_id, officer_role)
    REFERENCES users (id, role) ON DELETE RESTRICT,
  CONSTRAINT assignments_admin_fk FOREIGN KEY (assigned_by, assigned_by_role)
    REFERENCES users (id, role) ON DELETE RESTRICT,
  CONSTRAINT assignments_responded_required CHECK (
    status NOT IN ('accepted', 'declined') OR responded_at IS NOT NULL),
  CONSTRAINT assignments_decline_reason_required CHECK (
    status <> 'declined' OR (decline_reason IS NOT NULL AND btrim(decline_reason) <> '')),
  CONSTRAINT assignments_closed_required CHECK (
    status NOT IN ('cancelled', 'completed') OR closed_at IS NOT NULL),
  -- Target komposit untuk memastikan completion merujuk pengaduan yang sama.
  CONSTRAINT assignments_id_report_uq UNIQUE (id, report_id)
);
-- Aturan inti: paling banyak satu penugasan aktif per pengaduan.
CREATE UNIQUE INDEX assignments_one_active_uq ON assignments (report_id)
  WHERE status IN ('offered', 'accepted');
CREATE INDEX assignments_officer_status_idx ON assignments (officer_id, status);
-- Catatan: assignments tidak memiliki updated_at; perubahan dicatat di report_events.

-- -----------------------------------------------------------------------------
-- 5. SCHEDULES (jadwal pengerjaan dan riwayat perubahannya)
-- -----------------------------------------------------------------------------
CREATE TABLE schedules (
  id            BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  assignment_id BIGINT      NOT NULL REFERENCES assignments (id) ON DELETE CASCADE,
  scheduled_at  TIMESTAMPTZ NOT NULL,                  -- disimpan sebagai UTC; ditampilkan Asia/Jakarta
  is_current    BOOLEAN     NOT NULL DEFAULT TRUE,
  set_by        VARCHAR(40) NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  note          TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Hanya satu jadwal berlaku per penugasan; riwayat lama tetap tersimpan.
CREATE UNIQUE INDEX schedules_one_current_uq ON schedules (assignment_id) WHERE is_current;

-- -----------------------------------------------------------------------------
-- 6. COMPLETIONS (penyelesaian pekerjaan dan foto bukti)
-- -----------------------------------------------------------------------------
CREATE TABLE completions (
  assignment_id    BIGINT       PRIMARY KEY,
  report_id        VARCHAR(20)  NOT NULL UNIQUE,
  completed_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  result_note      TEXT         NOT NULL CHECK (btrim(result_note) <> ''),
  after_photo_path VARCHAR(255) NOT NULL,              -- foto bukti penyelesaian
  CONSTRAINT completions_assignment_fk FOREIGN KEY (assignment_id, report_id)
    REFERENCES assignments (id, report_id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------------------
-- 7. COMMENTS, RATINGS
-- -----------------------------------------------------------------------------
CREATE TABLE comments (
  id         BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  report_id  VARCHAR(20) NOT NULL REFERENCES reports (id) ON DELETE CASCADE,
  author_id  VARCHAR(40) NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  body       TEXT        NOT NULL CHECK (btrim(body) <> ''),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX comments_report_created_idx ON comments (report_id, created_at);

-- Satu rating per pengaduan (report_id sebagai primary key).
-- FK komposit memastikan pemberi rating adalah pemilik pengaduan.
CREATE TABLE ratings (
  report_id  VARCHAR(20) PRIMARY KEY,
  rater_id   VARCHAR(40) NOT NULL,
  score      SMALLINT    NOT NULL CHECK (score BETWEEN 1 AND 5),
  review     TEXT        NOT NULL CHECK (btrim(review) <> ''),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ratings_report_owner_fk FOREIGN KEY (report_id, rater_id)
    REFERENCES reports (id, owner_id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------------------
-- 8. REPORT_EVENTS (riwayat perubahan status dan timeline)
--    Mencatat setiap aksi pada pengaduan, termasuk perubahan status.
-- -----------------------------------------------------------------------------
CREATE TABLE report_events (
  id            BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  report_id     VARCHAR(20) NOT NULL REFERENCES reports (id) ON DELETE CASCADE,
  assignment_id BIGINT      REFERENCES assignments (id) ON DELETE SET NULL,
  action        VARCHAR(30) NOT NULL CHECK (action IN (
                  'create', 'edit', 'verify', 'assign', 'reassign', 'confirmAssignment',
                  'accept', 'decline', 'schedule', 'finish', 'request', 'approve',
                  'continue', 'reject', 'comment', 'rate')),
  actor_id      VARCHAR(40) NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  from_status   VARCHAR(10) CHECK (from_status IN ('Menunggu', 'Diproses', 'Selesai', 'Ditolak')),
  to_status     VARCHAR(10) CHECK (to_status IN ('Menunggu', 'Diproses', 'Selesai', 'Ditolak')),
  note          TEXT,
  scheduled_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT report_events_status_change CHECK (from_status IS NULL OR to_status IS NOT NULL)
);
CREATE INDEX report_events_report_created_idx ON report_events (report_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 9. NOTIFICATIONS dan kunci deduplikasi
-- -----------------------------------------------------------------------------
CREATE TABLE notifications (
  id           BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recipient_id VARCHAR(40)  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  report_id    VARCHAR(20)  NOT NULL REFERENCES reports (id) ON DELETE CASCADE,
  type         VARCHAR(40)  NOT NULL CHECK (type IN (
                 'reportReceived', 'reportSent', 'reportEdited', 'reportConfirmed',
                 'confirmedAndAssigned', 'staffAssigned', 'staffChanged', 'newAssignment',
                 'assignmentUpdated', 'assignmentTransferred', 'assignmentCancelled',
                 'assignmentAccepted', 'assignmentDeclined', 'workScheduled', 'scheduleUpdated',
                 'rejectionRequested', 'workContinues', 'reportRejected', 'workFinished',
                 'newComment', 'reviewReceived', 'assignmentReminder', 'scheduleReminder',
                 'ratingReminder')),
  title        VARCHAR(200) NOT NULL,
  body         TEXT         NOT NULL,
  is_read      BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX notifications_inbox_idx ON notifications (recipient_id, is_read, created_at DESC);
CREATE INDEX notifications_report_idx ON notifications (report_id);

-- Kunci idempotensi: satu kejadian menghasilkan paling banyak satu notifikasi per penerima.
-- Tabel ini tetap menyimpan kunci meskipun pengguna menghapus item di kotak masuk,
-- sehingga pengingat tidak dibuat ulang.
CREATE TABLE notification_dedup (
  recipient_id VARCHAR(40) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  report_id    VARCHAR(20) NOT NULL,
  type         VARCHAR(40) NOT NULL,
  event_key    VARCHAR(120) NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (recipient_id, report_id, type, event_key)
);

COMMIT;
