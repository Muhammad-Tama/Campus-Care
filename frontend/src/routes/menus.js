export const menus = {
  "Admin": {
    "": "Dashboard",
    "reports": "Kelola Pengaduan",
    "history": "Riwayat Pengaduan",
    "reviews": "Rating Pelayanan",
    "categories": "Data Kategori",
    "locations": "Data Lokasi",
    "users": "Data Pengguna"
  },
  "Petugas": {
    "": "Dashboard",
    "assignments": "Penugasan Saya",
    "history": "Riwayat Pekerjaan",
    "reviews": "Penilaian Saya"
  },
  "Pelapor": {
    "": "Dashboard",
    "new": "Buat Pengaduan",
    "history": "Riwayat Pengaduan"
  }
};

export function rolePath(role, page = "") {
  const segment = page === "new" ? "reports/create" : page || "dashboard";
  return `/${role.toLowerCase()}/${segment}`;
}
