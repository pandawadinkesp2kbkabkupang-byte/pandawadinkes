import { AbkPosition, AppState, Employee } from '../types';
import { DINKES_UNITS, PUSKESMAS_UNITS, UNITS } from './units';
import { ensureOfficialPetaPositions } from './petaJabatanResmi';

// Exact paths returned by generate_image in Phase 1
export const ASSETS = {
  heroKupang: '/assets/aistudio/image_acd63e35.png',
  galleryPuskesmas: '/src/assets/images/gallery_puskesmas_service_1798615102630.jpg',
  galleryRakor: '/src/assets/images/gallery_rakor_sdmk_1798615101833.jpg',
  galleryLabkesda: '/src/assets/images/gallery_labkesda_1798615103370.jpg',
  articleDigitalHr: '/src/assets/images/article_digital_hr_1798615102928.jpg',
  popupTransformasi: '/src/assets/images/popup_peta_kupang_fullbleed_1798747405706.jpg',
};

const SEED_EMPLOYEES: Employee[] = [
  // === DINAS KESEHATAN INDUK (9 Klaster) ===
  {
    id: 'emp-001',
    no: 1,
    nama: 'drg. Yoel Laitabun, M.Kes',
    tanggalLahir: '1967-04-12',
    jenisKelamin: 'L',
    nip: '196704121996031004',
    pangkat: 'Pembina Utama Muda',
    golRuang: 'IV/c',
    jabatan: 'Kepala Dinas',
    pendidikan: 'S2',
    jurusan: 'Ilmu Kesehatan Masyarakat',
    tmtCpns: '1996-03-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'JF di bawah Kadinkesp2KB',
    keterangan: 'Pejabat Pimpinan Tinggi Pratama',
    statusKepegawaian: 'PNS',
    bupAge: 60,
    tmtKgbTerakhir: '2025-02-01',
    tmtPangkatTerakhir: '2022-04-01',
    strBerlakuSampai: '',
    kontrakBerakhir: '',
    gajiPokok: 5384200,
    telepon: '081239011001',
  },
  {
    id: 'emp-002',
    no: 2,
    nama: 'Dr. Martha Tallo, S.KM., M.PH',
    tanggalLahir: '1978-08-21',
    jenisKelamin: 'P',
    nip: '197808212005012011',
    pangkat: 'Pembina Tk. I',
    golRuang: 'IV/b',
    jabatan: 'Epidemiolog Kesehatan Madya',
    pendidikan: 'S3',
    jurusan: 'Epidemiologi',
    tmtCpns: '2005-01-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'JF di bawah Kadinkesp2KB',
    keterangan: 'Koordinator JF Ahli Madya',
    statusKepegawaian: 'PNS',
    bupAge: 60,
    tmtKgbTerakhir: '2025-01-01',
    tmtPangkatTerakhir: '2023-04-01',
    strBerlakuSampai: '2027-02-15',
    kontrakBerakhir: '',
    gajiPokok: 4721800,
    telepon: '081239011002',
  },
  {
    id: 'emp-003',
    no: 3,
    nama: 'Yohanis B. Neno, S.Sos., M.Si',
    tanggalLahir: '1969-02-14',
    jenisKelamin: 'L',
    nip: '196902141994031008',
    pangkat: 'Pembina',
    golRuang: 'IV/a',
    jabatan: 'Analis Kepegawaian Muda',
    pendidikan: 'S2',
    jurusan: 'Administrasi Publik',
    tmtCpns: '1994-03-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Sekretariat (Umum dan Kepegawaian)',
    keterangan: 'Kasubag Umum & Kepegawaian',
    statusKepegawaian: 'PNS',
    bupAge: 58,
    tmtKgbTerakhir: '2024-12-01',
    tmtPangkatTerakhir: '2022-10-01',
    strBerlakuSampai: '',
    kontrakBerakhir: '',
    gajiPokok: 4689400,
    telepon: '081239011003',
  },
  {
    id: 'emp-004',
    no: 4,
    nama: 'Melkisedek M. Timate, S.Kom',
    tanggalLahir: '1990-11-03',
    jenisKelamin: 'L',
    nip: '199011032019031009',
    pangkat: 'Penata Muda Tk. I',
    golRuang: 'III/b',
    jabatan: 'Pranata Komputer Pertama',
    pendidikan: 'S1',
    jurusan: 'Sistem Informasi',
    tmtCpns: '2019-03-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Sekretariat (Umum dan Kepegawaian)',
    keterangan: 'Pengelola Data SIMPEG & PANDAWA',
    statusKepegawaian: 'PNS',
    bupAge: 58,
    tmtKgbTerakhir: '2025-03-01',
    tmtPangkatTerakhir: '2023-04-01',
    strBerlakuSampai: '',
    kontrakBerakhir: '',
    gajiPokok: 3241500,
    telepon: '081239011004',
  },
  {
    id: 'emp-005',
    no: 5,
    nama: 'Desi Natalia Kase, A.Md.Ak',
    tanggalLahir: '1994-12-19',
    jenisKelamin: 'P',
    nip: '199412192020122014',
    pangkat: 'Pengatur Tk. I',
    golRuang: 'II/d',
    jabatan: 'Pengadministrasi Kepegawaian',
    pendidikan: 'D3',
    jurusan: 'Akuntansi',
    tmtCpns: '2020-12-01',
    tubelMulai: '2025-09-01',
    tubelSelesai: '2027-08-31',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Sekretariat (Umum dan Kepegawaian)',
    keterangan: 'Tugas Belajar S1 Undana Kupang',
    statusKepegawaian: 'PNS',
    bupAge: 58,
    tmtKgbTerakhir: '2025-01-01',
    tmtPangkatTerakhir: '2022-12-01',
    strBerlakuSampai: '',
    kontrakBerakhir: '',
    gajiPokok: 2791100,
    telepon: '081239011005',
  },
  {
    id: 'emp-006',
    no: 6,
    nama: 'Fransiskus X. Oematan, S.E',
    tanggalLahir: '1983-06-08',
    jenisKelamin: 'L',
    nip: '198306082010011015',
    pangkat: 'Penata',
    golRuang: 'III/c',
    jabatan: 'Bendahara Gaji',
    pendidikan: 'S1',
    jurusan: 'Akuntansi Keuangan',
    tmtCpns: '2010-01-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Sekretariat (Keuangan)',
    keterangan: 'PIC Rekonsiliasi KGB & Payroll',
    statusKepegawaian: 'PNS',
    bupAge: 58,
    tmtKgbTerakhir: '2025-01-01',
    tmtPangkatTerakhir: '2022-10-01',
    strBerlakuSampai: '',
    kontrakBerakhir: '',
    gajiPokok: 3791200,
    telepon: '081239011006',
  },
  {
    id: 'emp-007',
    no: 7,
    nama: 'Yuliana M. Boki, S.E',
    tanggalLahir: '1989-07-17',
    jenisKelamin: 'P',
    nip: '198907172015032006',
    pangkat: 'Penata Muda Tk. I',
    golRuang: 'III/b',
    jabatan: 'Analis Keuangan',
    pendidikan: 'S1',
    jurusan: 'Manajemen Keuangan',
    tmtCpns: '2015-03-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Sekretariat (Keuangan)',
    keterangan: 'Verifikator Nota Pengantar KGB',
    statusKepegawaian: 'PNS',
    bupAge: 58,
    tmtKgbTerakhir: '2025-02-01',
    tmtPangkatTerakhir: '2023-04-01',
    strBerlakuSampai: '',
    kontrakBerakhir: '',
    gajiPokok: 3428000,
    telepon: '081239011007',
  },
  {
    id: 'emp-008',
    no: 8,
    nama: 'Stefanus R. Loin, S.KM',
    tanggalLahir: '1985-03-22',
    jenisKelamin: 'L',
    nip: '198503222011011004',
    pangkat: 'Penata Tk. I',
    golRuang: 'III/d',
    jabatan: 'Perencana Ahli Muda',
    pendidikan: 'S1',
    jurusan: 'Kesehatan Masyarakat',
    tmtCpns: '2011-01-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Sekretariat (Perencanaan, Evaluasi dan Pelaporan)',
    keterangan: 'Koordinator Renstra & LAKIP',
    statusKepegawaian: 'PNS',
    bupAge: 58,
    tmtKgbTerakhir: '2025-01-01',
    tmtPangkatTerakhir: '2023-04-01',
    strBerlakuSampai: '',
    kontrakBerakhir: '',
    gajiPokok: 3981200,
    telepon: '081239011008',
  },
  {
    id: 'emp-009',
    no: 9,
    nama: 'Meryani F. Taopan, S.KM., M.Kes',
    tanggalLahir: '1981-05-11',
    jenisKelamin: 'P',
    nip: '198105112006042022',
    pangkat: 'Pembina',
    golRuang: 'IV/a',
    jabatan: 'Kepala Bidang Kesehatan Masyarakat',
    pendidikan: 'S2',
    jurusan: 'Promosi Kesehatan',
    tmtCpns: '2006-04-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Bidang Kesehatan Masyarakat',
    keterangan: 'Eselon III.b',
    statusKepegawaian: 'PNS',
    bupAge: 60,
    tmtKgbTerakhir: '2024-11-15',
    tmtPangkatTerakhir: '2022-04-01',
    strBerlakuSampai: '',
    kontrakBerakhir: '',
    gajiPokok: 4489000,
    telepon: '081239011009',
  },
  {
    id: 'emp-010',
    no: 10,
    nama: 'Novita A. Fobia, S.Gz',
    tanggalLahir: '1991-11-29',
    jenisKelamin: 'P',
    nip: '199111292019032018',
    pangkat: 'Penata Muda Tk. I',
    golRuang: 'III/b',
    jabatan: 'Nutrisionis Pertama',
    pendidikan: 'S1',
    jurusan: 'Ilmu Gizi',
    tmtCpns: '2019-03-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Bidang Kesehatan Masyarakat',
    keterangan: 'Program Penurunan Stunting',
    statusKepegawaian: 'PNS',
    bupAge: 58,
    tmtKgbTerakhir: '2025-03-01',
    tmtPangkatTerakhir: '2023-04-01',
    strBerlakuSampai: '2027-01-20',
    kontrakBerakhir: '',
    gajiPokok: 3241500,
    telepon: '081239011010',
  },
  {
    id: 'emp-011',
    no: 11,
    nama: 'Kornelis H. Baitanu, S.KM., M.Epid',
    tanggalLahir: '1976-09-09',
    jenisKelamin: 'L',
    nip: '197609092003121006',
    pangkat: 'Pembina Tk. I',
    golRuang: 'IV/b',
    jabatan: 'Kepala Bidang P2P',
    pendidikan: 'S2',
    jurusan: 'Epidemiologi Lapangan',
    tmtCpns: '2003-12-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)',
    keterangan: 'Surveilans & Imunisasi',
    statusKepegawaian: 'PNS',
    bupAge: 60,
    tmtKgbTerakhir: '2025-01-01',
    tmtPangkatTerakhir: '2023-10-01',
    strBerlakuSampai: '',
    kontrakBerakhir: '',
    gajiPokok: 4721800,
    telepon: '081239011011',
  },
  {
    id: 'emp-012',
    no: 12,
    nama: 'dr. Rosalia D. Mauk, M.Kes',
    tanggalLahir: '1980-01-19',
    jenisKelamin: 'P',
    nip: '198001192008032001',
    pangkat: 'Pembina',
    golRuang: 'IV/a',
    jabatan: 'Kepala Bidang Yankes',
    pendidikan: 'S2',
    jurusan: 'Manajemen Pelayanan Kesehatan',
    tmtCpns: '2008-03-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Bidang Pelayanan Kesehatan (Yankes)',
    keterangan: 'Akreditasi Puskesmas & Rujukan',
    statusKepegawaian: 'PNS',
    bupAge: 60,
    tmtKgbTerakhir: '2024-12-15',
    tmtPangkatTerakhir: '2022-04-01',
    strBerlakuSampai: '2027-02-02',
    kontrakBerakhir: '',
    gajiPokok: 4389200,
    telepon: '081239011012',
  },
  {
    id: 'emp-013',
    no: 13,
    nama: 'Apt. Hendrikus L. Kono, S.Farm., M.Farm',
    tanggalLahir: '1982-10-15',
    jenisKelamin: 'L',
    nip: '198210152009031004',
    pangkat: 'Penata Tk. I',
    golRuang: 'III/d',
    jabatan: 'Kepala Bidang SDK',
    pendidikan: 'S2',
    jurusan: 'Farmasi Klinik',
    tmtCpns: '2009-03-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Bidang Sumber Daya Kesehatan (SDK)',
    keterangan: 'Renbut SDMK & Farmasi Alkes',
    statusKepegawaian: 'PNS',
    bupAge: 58,
    tmtKgbTerakhir: '2025-02-10',
    tmtPangkatTerakhir: '2022-10-01',
    strBerlakuSampai: '2027-03-30',
    kontrakBerakhir: '',
    gajiPokok: 4125400,
    telepon: '081239011013',
  },
  {
    id: 'emp-014',
    no: 14,
    nama: 'Beatrix M. Lopo, S.Sos., M.M',
    tanggalLahir: '1968-06-30',
    jenisKelamin: 'P',
    nip: '196806301993032005',
    pangkat: 'Pembina Tk. I',
    golRuang: 'IV/b',
    jabatan: 'Kepala Bidang KB, Ketahanan dan Kesejahteraan',
    pendidikan: 'S2',
    jurusan: 'Manajemen Sumber Daya',
    tmtCpns: '1993-03-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Bidang KB, Ketahanan dan Kesejahteraan',
    keterangan: 'Mendekati BUP 60 tahun (2028)',
    statusKepegawaian: 'PNS',
    bupAge: 60,
    tmtKgbTerakhir: '2025-03-01',
    tmtPangkatTerakhir: '2022-10-01',
    strBerlakuSampai: '',
    kontrakBerakhir: '',
    gajiPokok: 5120000,
    telepon: '081239011014',
  },
  {
    id: 'emp-015',
    no: 15,
    nama: 'Aprianus T. Mau, S.K.M',
    tanggalLahir: '1996-04-04',
    jenisKelamin: 'L',
    nip: '199604042024211003',
    pangkat: 'PPPK Gol. IX',
    golRuang: 'IX',
    jabatan: 'Penyuluh KB Ahli Pertama',
    pendidikan: 'S1',
    jurusan: 'Kesehatan Masyarakat',
    tmtCpns: '2024-03-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Bidang KB, Ketahanan dan Kesejahteraan',
    keterangan: 'Kontrak PPPK Formasi 2024',
    statusKepegawaian: 'PPPK',
    bupAge: 58,
    tmtKgbTerakhir: '2024-12-01',
    tmtPangkatTerakhir: '2024-03-01',
    strBerlakuSampai: '',
    kontrakBerakhir: '2027-03-31',
    gajiPokok: 3203600,
    telepon: '081239011015',
  },

  // === UPTD LABKESDA KABUPATEN KUPANG ===
  {
    id: 'emp-016',
    no: 16,
    nama: 'dr. Gabriel P. Ndapa, Sp.PK',
    tanggalLahir: '1982-02-26',
    jenisKelamin: 'L',
    nip: '198202262010011011',
    pangkat: 'Pembina',
    golRuang: 'IV/a',
    jabatan: 'Kepala UPTD Labkesda',
    pendidikan: 'Spesialis',
    jurusan: 'Patologi Klinik',
    tmtCpns: '2010-01-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'UPTD Labkesda Kabupaten Kupang',
    keterangan: 'Penanggung Jawab Laboratorium',
    statusKepegawaian: 'PNS',
    bupAge: 60,
    tmtKgbTerakhir: '2025-01-10',
    tmtPangkatTerakhir: '2023-04-01',
    strBerlakuSampai: '2027-04-12',
    kontrakBerakhir: '',
    gajiPokok: 4287800,
    telepon: '081239011016',
  },
  {
    id: 'emp-017',
    no: 17,
    nama: 'Rina W. Kamlasi, A.Md.AK',
    tanggalLahir: '1993-07-12',
    jenisKelamin: 'P',
    nip: '199307122020122008',
    pangkat: 'Pengatur',
    golRuang: 'II/c',
    jabatan: 'Pranata Laboratorium Kesehatan Terampil',
    pendidikan: 'D3',
    jurusan: 'Analis Kesehatan',
    tmtCpns: '2020-12-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'UPTD Labkesda Kabupaten Kupang',
    keterangan: 'Pemeriksaan Kimia Klinik & Air',
    statusKepegawaian: 'PNS',
    bupAge: 58,
    tmtKgbTerakhir: '2024-11-20',
    tmtPangkatTerakhir: '2022-12-01',
    strBerlakuSampai: '2027-01-10',
    kontrakBerakhir: '',
    gajiPokok: 2685900,
    telepon: '081239011017',
  },
  {
    id: 'emp-018',
    no: 18,
    nama: 'Yosua T. Manafe, S.Tr.AK',
    tanggalLahir: '1995-03-19',
    jenisKelamin: 'L',
    nip: '199503192023211007',
    pangkat: 'PPPK Gol. IX',
    golRuang: 'IX',
    jabatan: 'Pranata Laboratorium Kesehatan Ahli Pertama',
    pendidikan: 'D4',
    jurusan: 'Teknologi Laboratorium Medis',
    tmtCpns: '2023-05-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'UPTD Labkesda Kabupaten Kupang',
    keterangan: 'Unit Mikrobiologi',
    statusKepegawaian: 'PPPK',
    bupAge: 58,
    tmtKgbTerakhir: '2024-12-01',
    tmtPangkatTerakhir: '2023-05-01',
    strBerlakuSampai: '2027-05-19',
    kontrakBerakhir: '2027-04-30',
    gajiPokok: 3203600,
    telepon: '081239011018',
  },
];

// Deterministic roster generator across all 26 Puskesmas so every single unit is populated
const FIRST_NAMES_M = ['Yosef', 'Petrus', 'Daniel', 'Marten', 'Semuel', 'Rikardus', 'Arnoldus', 'Benyamin', 'Paulus', 'Imanuel', 'Markus', 'Lukas', 'Aloysius', 'Gregorius', 'Andreas'];
const FIRST_NAMES_F = ['Maria', 'Agnes', 'Elisabeth', 'Marta', 'Magdalena', 'Ruth', 'Debora', 'Sonia', 'Klara', 'Kristina', 'Veronika', 'Gracia', 'Teresia', 'Lidia', 'Naomi'];
const LAST_NAMES = ['Bria', 'Kase', 'Neno', 'Timate', 'Mauk', 'Oematan', 'Kono', 'Lopo', 'Sakan', 'Bani', 'Kamlasi', 'Manafe', 'Tallo', 'Fobia', 'Taopan', 'Dethan', 'Nalle', 'Boki', 'Loin', 'Laitabun'];

const PKM_ROLES: {
  jabatan: string;
  pendidikan: string;
  jurusan: string;
  bupAge: 58 | 60;
  hasStr: boolean;
  prefix?: string;
}[] = [
  { jabatan: 'Dokter Ahli Muda', pendidikan: 'S1 Profesi', jurusan: 'Kedokteran Umum', bupAge: 60, hasStr: true, prefix: 'dr. ' },
  { jabatan: 'Perawat Mahir', pendidikan: 'D3', jurusan: 'Keperawatan', bupAge: 58, hasStr: true },
  { jabatan: 'Bidan Terampil', pendidikan: 'D3', jurusan: 'Kebidanan', bupAge: 58, hasStr: true },
  { jabatan: 'Apoteker Pertama', pendidikan: 'S1 Profesi', jurusan: 'Farmasi', bupAge: 58, hasStr: true, prefix: 'Apt. ' },
];

PUSKESMAS_UNITS.forEach((pkm, idx) => {
  const count = idx < 6 ? 4 : 3; // Total ~84 employees across 26 Puskesmas + 18 Dinkes/Labkesda = ~102+
  for (let j = 0; j < count; j++) {
    const role = PKM_ROLES[j];
    const isFemale = (idx + j) % 2 === 1;
    const fName = isFemale
      ? FIRST_NAMES_F[(idx * 3 + j) % FIRST_NAMES_F.length]
      : FIRST_NAMES_M[(idx * 2 + j) % FIRST_NAMES_M.length];
    const lName = LAST_NAMES[(idx + j * 4) % LAST_NAMES.length];
    const fullName = `${role.prefix || ''}${fName} ${lName}`;

    // Mix realistic years for BUP, KGB, KP, Tubel, SPPT, PPPK, Non-ASN
    const birthYear = idx % 7 === 0 && j === 1 ? 1968 : idx % 9 === 0 && j === 0 ? 1967 : 1984 + ((idx + j * 3) % 14);
    const birthMonth = String(((idx + j * 2) % 12) + 1).padStart(2, '0');
    const birthDay = String(((idx * 5 + j * 3) % 27) + 1).padStart(2, '0');
    const dob = `${birthYear}-${birthMonth}-${birthDay}`;

    const isPppk = j === 3 || (idx % 4 === 0 && j === 2);
    const isNonAsn = idx % 6 === 5 && j === 2;
    const statusKepegawaian: Employee['statusKepegawaian'] = isNonAsn
      ? 'Non-ASN'
      : isPppk
      ? 'PPPK'
      : 'PNS';

    const golRuang =
      statusKepegawaian === 'Non-ASN'
        ? '-'
        : statusKepegawaian === 'PPPK'
        ? j === 0 || j === 3
          ? 'IX'
          : 'VII'
        : j === 0
        ? idx % 3 === 0
          ? 'III/d'
          : 'III/c'
        : j === 1
        ? 'III/a'
        : 'II/d';

    const pangkat =
      statusKepegawaian === 'Non-ASN'
        ? 'Tenaga Kontrak Daerah'
        : statusKepegawaian === 'PPPK'
        ? `PPPK Gol. ${golRuang}`
        : golRuang === 'III/d'
        ? 'Penata Tk. I'
        : golRuang === 'III/c'
        ? 'Penata'
        : golRuang === 'III/a'
        ? 'Penata Muda'
        : 'Pengatur Tk. I';

    const tmtYear = birthYear + 25;
    const clampedTmtYear = Math.min(2024, Math.max(1996, tmtYear));
    const tmtCpns = `${clampedTmtYear}-${String(((idx + j) % 10) + 1).padStart(2, '0')}-01`;

    // Spread KGB & KP dates realistically across 2024-2026 so Cut-Off simulation shifts visibly
    const kgbYear = (idx * 3 + j) % 7 === 0 ? 2024 : (idx + j) % 3 === 0 ? 2025 : 2026;
    const kgbMonth = String(((idx * 2 + j * 3) % 12) + 1).padStart(2, '0');
    const tmtKgbTerakhir = statusKepegawaian === 'Non-ASN' ? '' : `${kgbYear}-${kgbMonth}-01`;

    const kpYear = idx % 4 === 0 && j === 0 ? 2022 : 2023;
    const tmtPangkatTerakhir = statusKepegawaian === 'PNS' ? `${kpYear}-04-01` : tmtCpns;

    // Select 3 Tubel active employees at Puskesmas to demonstrate ABK auto-exclusion
    const isTubel = (idx === 1 && j === 1) || (idx === 4 && j === 0) || (idx === 10 && j === 2);
    // Select 4 SPPT redistributed employees
    const hasSppt = idx === 2 && j === 2 || idx === 7 && j === 1 || idx === 13 && j === 1 || idx === 18 && j === 2;
    const spptSource = hasSppt ? PUSKESMAS_UNITS[(idx + 5) % PUSKESMAS_UNITS.length].name : '';

    const strExp =
      role.hasStr && idx % 5 === 0 && j === 1
        ? '2027-01-25'
        : role.hasStr && idx % 8 === 0 && j === 2
        ? '2026-12-18'
        : role.hasStr
        ? '2029-08-30'
        : '';

    const kontrakBerakhir =
      statusKepegawaian === 'PPPK'
        ? idx % 4 === 0
          ? '2027-02-28'
          : '2028-12-31'
        : '';

    const nip =
      statusKepegawaian === 'Non-ASN'
        ? `N-${String(idx + 1).padStart(2, '0')}${j + 1}`
        : `${birthYear}${birthMonth}${birthDay}${clampedTmtYear}03${isFemale ? '2' : '1'}${String((idx * 3 + j) % 900 + 10).padStart(3, '0')}`;

    SEED_EMPLOYEES.push({
      id: `emp-pkm-${idx}-${j}`,
      no: SEED_EMPLOYEES.length + 1,
      nama: fullName,
      tanggalLahir: dob,
      jenisKelamin: isFemale ? 'P' : 'L',
      nip,
      pangkat,
      golRuang,
      jabatan: role.jabatan,
      pendidikan: role.pendidikan,
      jurusan: role.jurusan,
      tmtCpns,
      tubelMulai: isTubel ? '2025-09-01' : '',
      tubelSelesai: isTubel ? '2027-08-31' : '',
      spptTanggal: hasSppt ? '2026-06-01' : '',
      spptAsal: spptSource,
      tempatBertugas: pkm.name,
      keterangan: isTubel
        ? 'Sedang Tugas Belajar (Dikecualikan dari ABK Aktif)'
        : hasSppt
        ? `Penugasan SPPT dari ${spptSource}`
        : j === 0 && idx < 3
        ? 'Merangkap Plt Kepala Puskesmas'
        : '',
      statusKepegawaian,
      bupAge: role.bupAge,
      tmtKgbTerakhir,
      tmtPangkatTerakhir,
      strBerlakuSampai: strExp,
      kontrakBerakhir,
      gajiPokok:
        statusKepegawaian === 'Non-ASN'
          ? 1850000
          : statusKepegawaian === 'PPPK'
          ? 3203600
          : j === 0
          ? 3981200
          : j === 1
          ? 3150400
          : 2791100,
      telepon: `08123902${String(idx * 10 + j).padStart(4, '0')}`,
    });
  }
});

// Add one extra Perawat Mahir in Puskesmas Tarus and Puskesmas Oesao to show REAL surplus -> deficit SPPT recommendation!
SEED_EMPLOYEES.push(
  {
    id: 'emp-surplus-1',
    no: SEED_EMPLOYEES.length + 1,
    nama: 'Agustinus P. Sakan, A.Md.Kep',
    tanggalLahir: '1991-09-10',
    jenisKelamin: 'L',
    nip: '199109102019031017',
    pangkat: 'Pengatur Tk. I',
    golRuang: 'II/d',
    jabatan: 'Perawat Mahir',
    pendidikan: 'D3',
    jurusan: 'Keperawatan',
    tmtCpns: '2019-03-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Puskesmas Tarus',
    keterangan: 'Kelebihan tenaga perawat (kandidat redistribusi SPPT)',
    statusKepegawaian: 'PNS',
    bupAge: 58,
    tmtKgbTerakhir: '2025-03-01',
    tmtPangkatTerakhir: '2023-04-01',
    strBerlakuSampai: '2028-09-10',
    kontrakBerakhir: '',
    gajiPokok: 2791100,
    telepon: '081239099001',
  },
  {
    id: 'emp-surplus-2',
    no: SEED_EMPLOYEES.length + 2,
    nama: 'Kristina Bani, A.Md.Kep',
    tanggalLahir: '1992-01-23',
    jenisKelamin: 'P',
    nip: '199201232020122019',
    pangkat: 'Pengatur Tk. I',
    golRuang: 'II/d',
    jabatan: 'Perawat Mahir',
    pendidikan: 'D3',
    jurusan: 'Keperawatan',
    tmtCpns: '2020-12-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Puskesmas Tarus',
    keterangan: 'Pelayanan Rawat Jalan',
    statusKepegawaian: 'PNS',
    bupAge: 58,
    tmtKgbTerakhir: '2024-12-01',
    tmtPangkatTerakhir: '2023-12-01',
    strBerlakuSampai: '2028-01-23',
    kontrakBerakhir: '',
    gajiPokok: 2791100,
    telepon: '081239099002',
  },
  {
    id: 'emp-surplus-3',
    no: SEED_EMPLOYEES.length + 3,
    nama: 'Elisabeth Dethan, A.Md.Keb',
    tanggalLahir: '1993-04-08',
    jenisKelamin: 'P',
    nip: '199304082020122021',
    pangkat: 'Pengatur Tk. I',
    golRuang: 'II/d',
    jabatan: 'Bidan Terampil',
    pendidikan: 'D3',
    jurusan: 'Kebidanan',
    tmtCpns: '2020-12-01',
    tubelMulai: '',
    tubelSelesai: '',
    spptTanggal: '',
    spptAsal: '',
    tempatBertugas: 'Puskesmas Naibonat',
    keterangan: 'Kelebihan bidan di unit perkotaan',
    statusKepegawaian: 'PNS',
    bupAge: 58,
    tmtKgbTerakhir: '2024-12-01',
    tmtPangkatTerakhir: '2023-12-01',
    strBerlakuSampai: '2029-04-08',
    kontrakBerakhir: '',
    gajiPokok: 2791100,
    telepon: '081239099003',
  }
);

function buildSeedAbk(): AbkPosition[] {
  const rows: AbkPosition[] = [];
  // Dinkes 9 units
  const dinkesDefs = [
    { unit: DINKES_UNITS[0], jabatan: 'Kepala Dinas Kesehatan', kl: 14, k: 1, kuota: 1 },
    { unit: DINKES_UNITS[0], jabatan: 'Epidemiolog Kesehatan Madya', kl: 11, k: 2, kuota: 2 },
    { unit: DINKES_UNITS[1], jabatan: 'Analis Kepegawaian Muda', kl: 9, k: 2, kuota: 2 },
    { unit: DINKES_UNITS[1], jabatan: 'Pranata Komputer Pertama', kl: 8, k: 2, kuota: 2 },
    { unit: DINKES_UNITS[1], jabatan: 'Pengadministrasi Kepegawaian', kl: 5, k: 2, kuota: 1 },
    { unit: DINKES_UNITS[2], jabatan: 'Bendahara Gaji', kl: 7, k: 1, kuota: 1 },
    { unit: DINKES_UNITS[2], jabatan: 'Analis Keuangan', kl: 8, k: 2, kuota: 2 },
    { unit: DINKES_UNITS[3], jabatan: 'Perencana Ahli Muda', kl: 10, k: 2, kuota: 2 },
    { unit: DINKES_UNITS[4], jabatan: 'Kepala Bidang Kesehatan Masyarakat', kl: 11, k: 1, kuota: 1 },
    { unit: DINKES_UNITS[4], jabatan: 'Nutrisionis Pertama', kl: 8, k: 3, kuota: 2 },
    { unit: DINKES_UNITS[5], jabatan: 'Kepala Bidang P2P', kl: 11, k: 1, kuota: 1 },
    { unit: DINKES_UNITS[6], jabatan: 'Kepala Bidang Yankes', kl: 11, k: 1, kuota: 1 },
    { unit: DINKES_UNITS[7], jabatan: 'Kepala Bidang SDK', kl: 11, k: 1, kuota: 1 },
    { unit: DINKES_UNITS[8], jabatan: 'Kepala Bidang KB, Ketahanan dan Kesejahteraan', kl: 11, k: 1, kuota: 1 },
    { unit: DINKES_UNITS[8], jabatan: 'Penyuluh KB Ahli Pertama', kl: 8, k: 4, kuota: 3 },
  ];
  dinkesDefs.forEach((d, i) => {
    rows.push({
      id: `abk-dk-${i}`,
      unitId: d.unit.id,
      unitName: d.unit.name,
      cluster: 'DINKES',
      jabatan: d.jabatan,
      kelasJabatan: d.kl,
      standarAbk: d.k,
      kuotaKemenkes: d.kuota,
      usulanFormasi: Math.max(0, d.k - 1),
    });
  });

  // UPTD Labkesda
  const lab = UNITS.find((u) => u.cluster === 'LABKESDA')!;
  rows.push(
    { id: 'abk-lab-0', unitId: lab.id, unitName: lab.name, cluster: 'LABKESDA', jabatan: 'Kepala UPTD Labkesda', kelasJabatan: 9, standarAbk: 1, kuotaKemenkes: 1, usulanFormasi: 0 },
    { id: 'abk-lab-1', unitId: lab.id, unitName: lab.name, cluster: 'LABKESDA', jabatan: 'Pranata Laboratorium Kesehatan Terampil', kelasJabatan: 6, standarAbk: 3, kuotaKemenkes: 3, usulanFormasi: 2 },
    { id: 'abk-lab-2', unitId: lab.id, unitName: lab.name, cluster: 'LABKESDA', jabatan: 'Pranata Laboratorium Kesehatan Ahli Pertama', kelasJabatan: 8, standarAbk: 2, kuotaKemenkes: 2, usulanFormasi: 1 }
  );

  // 26 Puskesmas
  PUSKESMAS_UNITS.forEach((pkm, idx) => {
    const isSurplusPerawat = pkm.id === 'pkm-tarus';
    const isSurplusBidan = pkm.id === 'pkm-naibonat';
    rows.push(
      {
        id: `abk-${pkm.id}-dr`,
        unitId: pkm.id,
        unitName: pkm.name,
        cluster: 'PUSKESMAS',
        jabatan: 'Dokter Ahli Muda',
        kelasJabatan: 10,
        standarAbk: idx < 10 ? 2 : 1,
        kuotaKemenkes: idx < 10 ? 2 : 1,
        usulanFormasi: idx < 10 ? 1 : 0,
      },
      {
        id: `abk-${pkm.id}-prw`,
        unitId: pkm.id,
        unitName: pkm.name,
        cluster: 'PUSKESMAS',
        jabatan: 'Perawat Mahir',
        kelasJabatan: 7,
        standarAbk: isSurplusPerawat ? 1 : idx % 3 === 0 ? 3 : 2,
        kuotaKemenkes: idx % 3 === 0 ? 3 : 2,
        usulanFormasi: isSurplusPerawat ? 0 : idx % 3 === 0 ? 2 : 1,
      },
      {
        id: `abk-${pkm.id}-bdn`,
        unitId: pkm.id,
        unitName: pkm.name,
        cluster: 'PUSKESMAS',
        jabatan: 'Bidan Terampil',
        kelasJabatan: 6,
        standarAbk: isSurplusBidan ? 1 : idx % 2 === 0 ? 2 : 3,
        kuotaKemenkes: idx % 2 === 0 ? 2 : 3,
        usulanFormasi: isSurplusBidan ? 0 : idx % 2 === 0 ? 1 : 2,
      },
      {
        id: `abk-${pkm.id}-apt`,
        unitId: pkm.id,
        unitName: pkm.name,
        cluster: 'PUSKESMAS',
        jabatan: 'Apoteker Pertama',
        kelasJabatan: 8,
        standarAbk: 1,
        kuotaKemenkes: 1,
        usulanFormasi: idx >= 6 ? 1 : 0,
      }
    );
  });

  return ensureOfficialPetaPositions(rows);
}

export function createSeedState(): AppState {
  return {
    employees: SEED_EMPLOYEES,
    abkPositions: buildSeedAbk(),
    cutiRecords: [
      {
        id: 'cuti-001',
        employeeId: 'emp-004',
        namaPegawai: 'Melkisedek M. Timate, S.Kom',
        nip: '199011032019031009',
        unit: 'Sekretariat (Umum dan Kepegawaian)',
        jenisCuti: 'Tahunan',
        tanggalMulai: '2026-10-12',
        tanggalSelesai: '2026-10-15',
        jumlahHariKerja: 4,
        alasan: 'Keperluan keluarga di Soe',
        status: 'Disetujui',
        tanggalPengajuan: '2026-10-02',
      },
      {
        id: 'cuti-002',
        employeeId: 'emp-010',
        namaPegawai: 'Novita A. Fobia, S.Gz',
        nip: '199111292019032018',
        unit: 'Bidang Kesehatan Masyarakat',
        jenisCuti: 'Tahunan',
        tanggalMulai: '2027-01-11',
        tanggalSelesai: '2027-01-15',
        jumlahHariKerja: 5,
        alasan: 'Istirahat tahunan keluarga',
        status: 'Menunggu Kasubag',
        tanggalPengajuan: '2026-12-22',
      },
      {
        id: 'cuti-003',
        employeeId: 'emp-017',
        namaPegawai: 'Rina W. Kamlasi, A.Md.AK',
        nip: '199307122020122008',
        unit: 'UPTD Labkesda Kabupaten Kupang',
        jenisCuti: 'Sakit',
        tanggalMulai: '2027-01-04',
        tanggalSelesai: '2027-01-06',
        jumlahHariKerja: 3,
        alasan: 'Pemulihan pasca rawat jalan',
        status: 'Menunggu Atasan',
        tanggalPengajuan: '2026-12-28',
      },
    ],
    mutasiRecords: [
      {
        id: 'mut-001',
        employeeId: 'emp-surplus-1',
        namaPegawai: 'Agustinus P. Sakan, A.Md.Kep',
        nip: '199109102019031017',
        jenis: 'SPPT',
        unitAsal: 'Puskesmas Tarus',
        unitTujuan: 'Puskesmas Oepoli',
        jabatanBaru: 'Perawat Mahir',
        nomorSk: '800.1.3.1/412/DINKESP2KB/2026',
        tmtSk: '2027-02-01',
        status: 'Menunggu Persetujuan',
        catatan: 'Pemerataan tenaga kesehatan perbatasan RI-RDTL',
      },
      {
        id: 'mut-002',
        employeeId: 'emp-pkm-0-0',
        namaPegawai: SEED_EMPLOYEES.find((e) => e.id === 'emp-pkm-0-0')?.nama || 'Dokter Puskesmas Tarus',
        nip: SEED_EMPLOYEES.find((e) => e.id === 'emp-pkm-0-0')?.nip || '-',
        jenis: 'Plt Kepala Puskesmas',
        unitAsal: 'Puskesmas Tarus',
        unitTujuan: 'Puskesmas Tarus',
        jabatanBaru: 'Plt. Kepala Puskesmas Tarus',
        nomorSk: '821.2/109/BKD-KPG/2026',
        tmtSk: '2026-11-01',
        status: 'SK Diterbitkan',
        catatan: 'Berlaku sampai pelantikan pejabat definitif',
      },
    ],
    kpLogs: [
      {
        id: 'kp-001',
        employeeId: 'emp-008',
        namaPegawai: 'Stefanus R. Loin, S.KM',
        nip: '198503222011011004',
        golLama: 'III/c',
        golBaru: 'III/d',
        pangkatBaru: 'Penata Tk. I',
        nomorSk: '823/208/BKD-KPG/2023',
        tmtSk: '2023-04-01',
        status: 'SK Diterbitkan',
      },
    ],
    kgbRecords: [
      {
        id: 'kgb-001',
        employeeId: 'emp-003',
        nomorNota: '822.3/014/UMPEG-DINKES/2026',
        tanggalNota: '2026-12-20',
        tmtKgbBaru: '2026-12-01',
        gajiLama: 4689400,
        gajiBaru: 4837100,
        status: 'Diajukan Keuangan',
      },
    ],
    articles: [
      {
        id: 'art-1',
        judul: 'Transformasi Satu Data Kepegawaian 36 Unit Kerja Kabupaten Kupang',
        ringkasan:
          'PANDAWA-DINKESP2KB menyatukan rekapitulasi manual dari Dinas Kesehatan Induk, UPTD Labkesda, dan 26 Puskesmas menjadi satu basis data real-time.',
        isi: 'Implementasi PANDAWA-DINKESP2KB menghapus disparitas format Excel antar unit kerja. Melalui mesin impor universal 16 kolom standar, seluruh perubahan status KGB, KP, STR, hingga Tugas Belajar terpantau langsung oleh Sub Bagian Umum & Kepegawaian serta Keuangan.',
        kategori: 'Digitalisasi ASN',
        tanggal: '2026-12-21',
        penulis: 'Tim Umum & Kepegawaian',
        gambar: ASSETS.articleDigitalHr,
      },
      {
        id: 'art-2',
        judul: 'Pemetaan ABK & Redistribusi Nakes Wilayah Amfoang dan Semau',
        ringkasan:
          'Analisis beban kerja terbaru secara otomatis mengecualikan pegawai Tugas Belajar untuk menampilkan kekosongan layanan riil di Puskesmas perbatasan.',
        isi: 'Rapat koordinasi SDMK tahun 2026 menekankan pentingnya redistribusi berbasis data melalui Surat Perintah Penugasan Tugas (SPPT). Unit kerja perkotaan yang surplus perawat dan bidan diprioritaskan membantu Puskesmas terpencil.',
        kategori: 'Perencanaan SDMK',
        tanggal: '2026-12-14',
        penulis: 'Bidang SDK',
        gambar: ASSETS.galleryRakor,
      },
      {
        id: 'art-3',
        judul: 'Layanan Pengajuan KGB Otomatis Terintegrasi Sub Bagian Keuangan',
        ringkasan:
          'Radar peringatan dini 90 hari memastikan tidak ada lagi keterlambatan penyesuaian gaji berkala bagi ASN di seluruh Kabupaten Kupang.',
        isi: 'Nota pengantar KGB kini diterbitkan langsung dari sistem beserta perbandingan gaji pokok lama dan baru, mempermudah bendahara gaji melakukan rekonsiliasi SIPD tepat waktu.',
        kategori: 'Kesejahteraan ASN',
        tanggal: '2026-12-05',
        penulis: 'Sekretariat Keuangan',
        gambar: ASSETS.galleryPuskesmas,
      },
    ],
    gallery: [
      {
        id: 'gal-1',
        judul: 'Rapat Koordinasi Renbut & ABK SDMK 2026',
        lokasi: 'Aula DinkesP2KB Oelamasi',
        tanggal: '2026-12-10',
        kategori: 'Koordinasi',
        gambar: ASSETS.galleryRakor,
      },
      {
        id: 'gal-2',
        judul: 'Supervisi Layanan Kesehatan Primer & Nakes',
        lokasi: 'Puskesmas Tarus, Kupang Tengah',
        tanggal: '2026-11-28',
        kategori: 'Pelayanan',
        gambar: ASSETS.galleryPuskesmas,
      },
      {
        id: 'gal-3',
        judul: 'Uji Kualitas Sampel & Kalibrasi Labkesda',
        lokasi: 'UPTD Labkesda Kabupaten Kupang',
        tanggal: '2026-11-15',
        kategori: 'Laboratorium',
        gambar: ASSETS.galleryLabkesda,
      },
      {
        id: 'gal-4',
        judul: 'Peluncuran Arsip Digital 16 Kolom Standar',
        lokasi: 'Sub Bag Umum & Kepegawaian',
        tanggal: '2026-11-02',
        kategori: 'Digitalisasi',
        gambar: ASSETS.articleDigitalHr,
      },
    ],
    users: [
      {
        id: 'usr-1',
        username: 'superadmin',
        password: '123',
        nama: 'Maryati',
        nip: '199011032019031009',
        jabatan: 'Super Admin Kepegawaian',
        role: 'super_admin',
        aktif: true,
      },
      {
        id: 'usr-2',
        username: 'kepegawaian',
        password: '123',
        nama: 'Yohanis B. Neno, S.Sos., M.Si',
        nip: '196902141994031008',
        jabatan: 'Kasubag Umum & Kepegawaian',
        role: 'admin_kepegawaian',
        aktif: true,
      },
      {
        id: 'usr-3',
        username: 'keuangan',
        password: '123',
        nama: 'Fransiskus X. Oematan, S.E',
        nip: '198306082010011015',
        jabatan: 'Bendahara Gaji / Keuangan',
        role: 'keuangan',
        aktif: true,
      },
      {
        id: 'usr-4',
        username: 'pimpinan',
        password: '123',
        nama: 'drg. Yoel Laitabun, M.Kes',
        nip: '196704121996031004',
        jabatan: 'Kepala Dinas Kesehatan P2KB',
        role: 'pimpinan',
        aktif: true,
      },
    ],
    activityLogs: [
      {
        id: 'log-1',
        waktu: '2026-12-29T09:15:00',
        pengguna: 'Yohanis B. Neno, S.Sos., M.Si',
        role: 'admin_kepegawaian',
        modul: 'Master Pegawai',
        aksi: 'Sinkronisasi Data',
        detail: `Rekonsiliasi awal ${SEED_EMPLOYEES.length} pegawai lintas 36 unit kerja Kabupaten Kupang.`,
      },
      {
        id: 'log-2',
        waktu: '2026-12-28T14:40:00',
        pengguna: 'Fransiskus X. Oematan, S.E',
        role: 'keuangan',
        modul: 'Sinkronisasi Keuangan',
        aksi: 'Nota KGB Diterbitkan',
        detail: 'Nota KGB 822.3/014/UMPEG-DINKES/2026 diajukan untuk rekonsiliasi gaji.',
      },
      {
        id: 'log-3',
        waktu: '2026-12-22T10:05:00',
        pengguna: 'Maryati',
        role: 'super_admin',
        modul: 'Peta Jabatan & ABK',
        aksi: 'Analisis Redistribusi',
        detail: 'Menandai surplus Perawat Mahir di Puskesmas Tarus untuk usulan SPPT ke Oepoli.',
      },
    ],
    settings: {
      runningText:
        'Pengumuman Kepegawaian: Batas akhir verifikasi usulan Kenaikan Pangkat periode April 2027 adalah 25 Januari 2027 · Seluruh Kepala Puskesmas harap memperbarui masa berlaku STR Tenaga Kesehatan · Rekonsiliasi KGB terintegrasi langsung dengan Sub Bagian Keuangan.',
      namaInstansi:
        'Dinas Kesehatan, Pengendalian Penduduk dan Keluarga Berencana Kabupaten Kupang',
      alamatInstansi: 'Jl. Timor Raya Km. 36, Oelamasi, Kabupaten Kupang, Nusa Tenggara Timur',
      namaKadis: 'drg. Yoel Laitabun, M.Kes',
      nipKadis: '196704121996031004',
      namaKasubag: 'Yohanis B. Neno, S.Sos., M.Si',
      nipKasubag: '196902141994031008',
      namaBendahara: 'Fransiskus X. Oematan, S.E',
      nipBendahara: '198306082010011015',
      lastAutoBackup: '2026-12-29T09:15:00',
    },
  };
}
