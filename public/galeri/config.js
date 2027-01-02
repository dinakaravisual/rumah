/* ============================================================
   KONFIGURASI INDUK — satu kode, banyak brand.
   Urutan di BRANDS menentukan urutan tampilan di dashboard & form
   (paling atas = opsi default utama saat membuat project baru).
   Brand yang memakai backend yang sama berbagi Google Sheet & PIN,
   sehingga tidak perlu membuat Apps Script baru.
   ============================================================ */
const CONFIG = {
  PHOTO_MAX_PX: 2048,   // sisi terpanjang untuk versi "Simpan ke Foto"
  PHOTO_QUALITY: 0.9,   // kualitas JPEG (0.1 - 1)

  // Satu alamat admin untuk semua brand. Kosongkan bila admin boleh dibuka dari semua domain.
  ADMIN_URL: "",

  DEFAULT_BRAND: "berkunjungkerumah",   // opsi utama saat buat project baru

  // Tautan cepat ekosistem di sidebar dashboard admin
  ECOSYSTEM: [
    { label: "Landing Rumah", url: "https://rumah.bydinakara.com" },
    { label: "Admin Booking", url: "https://rumah.bydinakara.com/booking/?akses=ruang-admin" },
    { label: "Galeri Dinakara", url: "https://galeri.bydinakara.com" }
  ],

  BRANDS: {
    berkunjungkerumah: {
      name: "BERKUNJUNG KE RUMAH",
      vendor: "Berkunjung ke Rumah",
      short: "Berkunjung ke Rumah",
      color: "#169C62",
      pillBg: "#DCFCE7",
      pillTx: "#166534",
      wa: "6289673859670",
      backend: "berkunjungkerumah",
      api: "https://script.google.com/macros/s/AKfycbx3xGvslutU62V7kkbGu1cTkfYandtFBi328IxYpe22SIN80ScTV4DjU7VZlKykyfd-8Q/exec",
      hosts: ["rumah.bydinakara.com", "berkunjungkerumah.vercel.app"],
      domain: "berkunjungkerumah.vercel.app",
      linkBase: "https://rumah.bydinakara.com/galeri/g"
    },
    dinakara: {
      name: "DINAKARA VISUAL",
      vendor: "Dinakara Visual",
      short: "Dinakara Visual",
      color: "#D9A441",
      pillBg: "#FEF3C7",
      pillTx: "#92400E",
      wa: "6287787577211",
      backend: "dinakara",
      api: "https://script.google.com/macros/s/AKfycbzVp4OTX6NxiAz-VZIbaLvcR0USEyJLuzUBskdyEPX3xd2Q5yS-96LfckkbLpcbDBk/exec",
      hosts: ["galeri.bydinakara.com", "dinakara-gallery.vercel.app"],
      domain: "galeri.bydinakara.com"
    },
    bersamadinakara: {
      name: "BERSAMA DINAKARA",
      vendor: "Bersama Dinakara",
      short: "Bersama Dinakara",
      tag: "Wisuda",
      color: "#4F5BD5",
      pillBg: "#EEF0FF",
      pillTx: "#3730A3",
      wa: "6287787577211",
      backend: "dinakara",
      api: "https://script.google.com/macros/s/AKfycbzVp4OTX6NxiAz-VZIbaLvcR0USEyJLuzUBskdyEPX3xd2Q5yS-96LfckkbLpcbDBk/exec",
      hosts: [],
      domain: "galeri.bydinakara.com"
    }
  }
};
