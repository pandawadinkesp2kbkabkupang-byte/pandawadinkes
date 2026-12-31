export type UserRole = 'super_admin' | 'admin_kepegawaian' | 'keuangan' | 'pimpinan';

export type EmployeeStatus = 'PNS' | 'CPNS' | 'PPPK' | 'Non-ASN';

export type ClusterType = 'DINKES' | 'LABKESDA' | 'PUSKESMAS';

export type WorkspaceSection =
  | 'dashboard'
  | 'pegawai'
  | 'abk'
  | 'layanan'
  | 'keuangan'
  | 'pengaturan';

export type ServiceSubTab = 'kp' | 'cuti' | 'mutasi' | 'pensiun' | 'duk';

export interface UnitWork {
  id: string;
  name: string;
  shortName: string;
  cluster: ClusterType;
  district: string;
  address: string;
  /** Approximate geographic latitude in Kabupaten Kupang */
  lat: number;
  /** Approximate geographic longitude in Kabupaten Kupang */
  lng: number;
  /** Normalized map X coordinate (0-1000) computed or stored */
  headName?: string;
}

export type DocumentCategory =
  | 'SK CPNS/PPPK'
  | 'SK KGB'
  | 'SK Pangkat'
  | 'SK Mutasi/SPPT'
  | 'Izin/Tugas Belajar'
  | 'Surat Cuti'
  | 'STR/SIP'
  | 'Lainnya';

export interface DocumentScanResult {
  jenisDokumen: string;
  kategoriTerdeteksi: DocumentCategory;
  nomorSurat: string;
  tanggalSurat: string;
  tmtBerlaku: string;
  periodeBerakhir: string;
  /** Durasi terhitung otomatis: TMT s.d. tanggal berakhir, atau TMT s.d. tanggal scan */
  lamaTertera?: string;
  namaTertera: string;
  nipTertera: string;
  tanggalLahirTertera?: string;
  jenisKelaminTertera?: 'L' | 'P' | '';
  statusKepegawaianTertera?: 'PNS' | 'CPNS' | 'PPPK' | 'Non-ASN' | '';
  golonganTertera?: string;
  pangkatTertera?: string;
  jabatanTertera?: string;
  unitKerjaTertera?: string;
  pendidikanTertera?: string;
  jurusanTertera?: string;
  mkgTertera?: string;
  pejabatPenandatangan?: string;
  gajiLamaTertera?: number;
  gajiBaruTertera?: number;
  menuTerkait?: string[];
  ringkasanValidator: string;
  statusKecocokan: 'Cocok' | 'Perlu Verifikasi' | 'Tidak Sesuai';
  catatanKecocokan: string;
  poinValidasi: string[];
  saranPembaruan?: {
    tanggalLahir?: string;
    jenisKelamin?: 'L' | 'P' | '';
    statusKepegawaian?: 'PNS' | 'CPNS' | 'PPPK' | 'Non-ASN' | '';
    tmtCpns?: string;
    tmtKgbTerakhir?: string;
    gajiPokok?: number;
    tubelMulai?: string;
    tubelSelesai?: string;
    tmtPangkatTerakhir?: string;
    golRuang?: string;
    pangkat?: string;
    jabatan?: string;
    tempatBertugas?: string;
    pendidikan?: string;
    jurusan?: string;
    strBerlakuSampai?: string;
    kontrakBerakhir?: string;
    spptTanggal?: string;
    spptAsal?: string;
    keterangan?: string;
  };
  scannedAt: string;
}

export interface SupportingDocument {
  id: string;
  namaBerkas: string;
  mimeType: string;
  ukuranByte: number;
  kategoriDokumen: DocumentCategory;
  tanggalUnggah: string;
  /** Tautan berkas di Google Drive (siap integrasi API Drive & tautan manual) */
  driveWebViewLink?: string;
  /** ID berkas di Google Drive */
  driveFileId?: string;
  /** Pratinjau mini terkompresi untuk foto agar tetap tampil di menu Lihat */
  previewThumbDataUrl?: string;
  /** Hasil pembacaan mesin scan otomatis untuk validator */
  scanResult?: DocumentScanResult;
}

export interface Employee {
  id: string;
  /** 1. No (computed or stored sequence) */
  no: number;
  /** 2. Nama Pegawai */
  nama: string;
  /** 3. Tanggal Lahir (YYYY-MM-DD) */
  tanggalLahir: string;
  /** 4. Jenis Kelamin */
  jenisKelamin: 'L' | 'P';
  /** 5. NIP / NIPPPK / Kode */
  nip: string;
  /** 5b. NIK (16 digit) */
  nik?: string;
  /** 5c. NPWP */
  npwp?: string;
  /** 6. Pangkat */
  pangkat: string;
  /** 7. Gol.Ruang */
  golRuang: string;
  /** 8. Jabatan */
  jabatan: string;
  /** 9. Pendidikan */
  pendidikan: string;
  /** 10. Jurusan */
  jurusan: string;
  /** 11. TMT CPNS/PPPK (YYYY-MM-DD) */
  tmtCpns: string;
  /** 12. Tugas Belajar Mulai (YYYY-MM-DD or '') */
  tubelMulai: string;
  /** 12b. Tugas Belajar Selesai (YYYY-MM-DD or '') */
  tubelSelesai: string;
  /** 13. SPPT Tanggal (YYYY-MM-DD or '') */
  spptTanggal: string;
  /** 14. SPPT Asal Puskesmas / Unit */
  spptAsal: string;
  /** 15. Tempat Bertugas (matches UnitWork.name) */
  tempatBertugas: string;
  /** 16. Keterangan */
  keterangan: string;
  // Extended operational fields synced across modules
  statusKepegawaian: EmployeeStatus;
  /** Usia BUP: 58 (Pelaksana/JF Terampil/Pertama/Muda) atau 60 (Struktural/Madya/Dokter) */
  bupAge: 58 | 60;
  /** Last KGB TMT (YYYY-MM-DD) */
  tmtKgbTerakhir: string;
  /** Last KP TMT (YYYY-MM-DD) */
  tmtPangkatTerakhir: string;
  /** STR expiry date for Nakes (YYYY-MM-DD or '') */
  strBerlakuSampai: string;
  /** PPPK contract end date (YYYY-MM-DD or '') */
  kontrakBerakhir: string;
  /** Base salary in IDR */
  gajiPokok: number;
  /** Optional phone */
  telepon: string;
  /** Tautan folder Google Drive pribadi pegawai untuk arsip berkas & foto */
  driveFolderUrl?: string;
  /** Daftar berkas bukti dukung (SK KGB, Izin Belajar, Cuti, dll.) & hasil scan validator */
  dokumenPendukung?: SupportingDocument[];
}

export interface AbkPosition {
  id: string;
  unitId: string;
  unitName: string;
  cluster: ClusterType;
  jabatan: string;
  kelasJabatan: number; // KL 5 - 12
  standarAbk: number; // K
  kuotaKemenkes: number;
  usulanFormasi: number;
}

export type AnjabTimeUnitMode = 'MENIT' | 'JAM';

export interface AnjabTaskRow {
  id: string;
  uraian: string;
  hasilKerja: string;
  jumlahHasil: number;
  waktuPenyelesaian: number;
  keterangan?: string;
}

/**
 * Struktur Resmi 17 Butir Informasi Jabatan (PermenPAN-RB No. 1 Tahun 2020)
 * terintegrasi dengan perhitungan ABK (JAM / 1.250 atau MENIT / 75.000).
 */
export interface AnjabWorksheetData {
  /** 1.0 Nama Jabatan */
  namaJabatan: string;
  /** 2.0 Kode Jabatan */
  kodeJabatan: string;
  /** 3.0 Unit Kerja */
  unitKerja: {
    jptUtama: string;
    jptMadya: string;
    jptPratama: string;
    administrator: string;
    pengawas: string;
    pelaksana: string;
  };
  /** 4.0 Ikhtisar Jabatan */
  ikhtisarJabatan: string;
  /** 5.0 Kualifikasi Jabatan */
  kualifikasiJabatan: {
    pendidikanFormal: string;
    pendidikanPelatihan: string;
    pengalamanKerja: string;
  };
  /** 6.0 Tugas Pokok & Beban Kerja */
  timeUnitMode: AnjabTimeUnitMode;
  wke: number; // 1250 (JAM) atau 75000 (MENIT)
  tugasPokok: AnjabTaskRow[];
  /** 7.0 Hasil Kerja */
  hasilKerjaRingkasan: string;
  /** 8.0 Bahan Kerja */
  bahanKerja: string;
  /** 9.0 Perangkat Kerja */
  perangkatKerja: string;
  /** 10.0 Tanggung Jawab */
  tanggungJawab: string;
  /** 11.0 Wewenang */
  wewenang: string;
  /** 12.0 Korelasi Jabatan */
  korelasiJabatan: string;
  /** 13.0 Kondisi Lingkungan Kerja */
  kondisiLingkunganKerja: string;
  /** 14.0 Risiko Bahaya */
  risikoBahaya: string;
  /** 15.0 Syarat Jabatan */
  syaratJabatan: {
    keterampilanKerja: string;
    bakatKerja: string;
    temperamenKerja: string;
    minatKerja: string;
    upayaFisik: string;
    kondisiFisik: string;
    fungsiPekerjaan: string;
  };
  /** 16.0 Prestasi Kerja yang Diharapkan */
  prestasiKerja: string;
  /** 17.0 Kelas Jabatan */
  kelasJabatan: number;
  /** Metadata sumber dokumen */
  sourceFileName?: string;
  sourceKind?: 'json_resmi' | 'excel_impor' | 'template_standar' | 'custom';
  updatedAt?: string;
  isCustomSaved?: boolean;
}

export interface CutiRecord {
  id: string;
  employeeId: string;
  namaPegawai: string;
  nip: string;
  unit: string;
  jenisCuti: 'Tahunan' | 'Sakit' | 'Melahirkan' | 'Alasan Penting' | 'Besar';
  tanggalMulai: string;
  tanggalSelesai: string;
  jumlahHariKerja: number;
  alasan: string;
  status: 'Menunggu Atasan' | 'Menunggu Kasubag' | 'Disetujui' | 'Ditolak';
  tanggalPengajuan: string;
}

export interface MutasiRecord {
  id: string;
  employeeId: string;
  namaPegawai: string;
  nip: string;
  jenis: 'Mutasi' | 'Rotasi Nakes' | 'SPPT' | 'Plt Kepala Puskesmas' | 'Plh Kepala Puskesmas';
  unitAsal: string;
  unitTujuan: string;
  jabatanBaru: string;
  nomorSk: string;
  tmtSk: string;
  status: 'Draf' | 'Menunggu Persetujuan' | 'SK Diterbitkan';
  catatan: string;
}

export interface KpLog {
  id: string;
  employeeId: string;
  namaPegawai: string;
  nip: string;
  golLama: string;
  golBaru: string;
  pangkatBaru: string;
  nomorSk: string;
  tmtSk: string;
  status: 'Usulan' | 'SK Diterbitkan';
}

export interface KgbSyncRecord {
  id: string;
  employeeId: string;
  nomorNota: string;
  tanggalNota: string;
  tmtKgbBaru: string;
  gajiLama: number;
  gajiBaru: number;
  status: 'Siap Usul' | 'Diajukan Keuangan' | 'Selesai Disesuaikan';
}

export interface ArticleItem {
  id: string;
  judul: string;
  ringkasan: string;
  isi: string;
  kategori: string;
  tanggal: string;
  penulis: string;
  gambar: string;
}

export interface GalleryItem {
  id: string;
  judul: string;
  lokasi: string;
  tanggal: string;
  kategori: string;
  gambar: string;
}

export interface UserAccount {
  id: string;
  username: string;
  password: string;
  nama: string;
  nip: string;
  jabatan: string;
  role: UserRole;
  aktif: boolean;
  /** Optional unit lock ('ALL'/undefined = all 36 units; exact UnitWork.name = scoped to that unit only) */
  assignedUnit?: string;
}

export interface ActivityLog {
  id: string;
  waktu: string;
  pengguna: string;
  role: UserRole;
  modul: string;
  aksi: string;
  detail: string;
}

export type WarningType =
  | 'KGB'
  | 'STR'
  | 'KONTRAK_PPPK'
  | 'PENSIUN_BUP'
  | 'KP'
  | 'CUTI_MUTASI';

export interface EarlyWarningItem {
  id: string;
  employeeId?: string;
  nama: string;
  nip: string;
  unit: string;
  jenis: WarningType;
  labelJenis: string;
  jatuhTempo: string;
  sisaHari: number;
  status: 'Terlambat' | 'Kritis' | 'Segera' | 'Menunggu';
  detail: string;
  actionTarget: WorkspaceSection;
  actionSubTab?: ServiceSubTab;
}

export interface AppSettings {
  runningText: string;
  namaInstansi: string;
  alamatInstansi: string;
  namaKadis: string;
  nipKadis: string;
  namaKasubag: string;
  nipKasubag: string;
  namaBendahara: string;
  nipBendahara: string;
  lastAutoBackup: string;
}

export interface AppState {
  employees: Employee[];
  abkPositions: AbkPosition[];
  cutiRecords: CutiRecord[];
  mutasiRecords: MutasiRecord[];
  kpLogs: KpLog[];
  kgbRecords: KgbSyncRecord[];
  articles: ArticleItem[];
  gallery: GalleryItem[];
  users: UserAccount[];
  activityLogs: ActivityLog[];
  settings: AppSettings;
}
