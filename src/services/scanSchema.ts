/**
 * Shared pure schema & prompt contract for POST /api/scan-document
 * Used by BOTH Express preview (server.ts) and Cloudflare Worker (worker/index.ts).
 */

export const DOCUMENT_CATEGORIES_ENUM = [
  'SK CPNS/PPPK',
  'SK KGB',
  'SK Pangkat',
  'SK Mutasi/SPPT',
  'Izin/Tugas Belajar',
  'Surat Cuti',
  'STR/SIP',
  'Lainnya',
] as const;

export interface SharedEmployeeScanContext {
  nama?: string;
  nip?: string;
  tanggalLahir?: string;
  jenisKelamin?: string;
  golRuang?: string;
  pangkat?: string;
  jabatan?: string;
  pendidikan?: string;
  jurusan?: string;
  tempatBertugas?: string;
  statusKepegawaian?: string;
  tmtCpns?: string;
  tmtKgbTerakhir?: string;
  tmtPangkatTerakhir?: string;
  gajiPokok?: number;
  strBerlakuSampai?: string;
  kontrakBerakhir?: string;
  tubelMulai?: string;
  tubelSelesai?: string;
}

export const SHARED_VALIDATOR_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    jenisDokumen: {
      type: 'string',
      description:
        'Judul atau jenis dokumen resmi yang terbaca pada berkas, mis. SK CPNS, SK PPPK, SK Kenaikan Gaji Berkala, SK Kenaikan Pangkat, SPPT, Surat Izin/Tugas Belajar, Surat Cuti Tahunan, STR/SIP.',
    },
    kategoriTerdeteksi: {
      type: 'string',
      enum: [...DOCUMENT_CATEGORIES_ENUM],
      description: 'Kategori dokumen kepegawaian PANDAWA yang paling sesuai.',
    },
    nomorSurat: {
      type: 'string',
      description: 'Nomor surat / SK resmi yang tertera persis sesuai dokumen, atau "-" jika tidak terlihat.',
    },
    tanggalSurat: {
      type: 'string',
      description: 'Tanggal penetapan surat format YYYY-MM-DD, atau "".',
    },
    tmtBerlaku: {
      type: 'string',
      description:
        'Tanggal TMT berlaku / TMT pengangkatan CPNS/PPPK / TMT KGB / TMT Pangkat / TMT Mutasi / mulai Cuti atau Tubel (format YYYY-MM-DD) atau "".',
    },
    periodeBerakhir: {
      type: 'string',
      description:
        'Tanggal selesai / berakhir kontrak PPPK / selesai Cuti atau Tubel / masa berlaku STR-SIP (format YYYY-MM-DD) atau "".',
    },
    namaTertera: {
      type: 'string',
      description: 'Nama lengkap pegawai (beserta gelar jika tertera) yang tertulis pada dokumen.',
    },
    nipTertera: {
      type: 'string',
      description: 'NIP / NIPPPK 18 digit yang tertulis pada dokumen (tanpa spasi berlebih), atau "-".',
    },
    tanggalLahirTertera: {
      type: 'string',
      description: 'Tanggal lahir pegawai yang tertulis di dokumen format YYYY-MM-DD, atau "".',
    },
    jenisKelaminTertera: {
      type: 'string',
      enum: ['L', 'P', ''],
      description: 'Jenis kelamin pegawai (L = Laki-laki, P = Perempuan, atau "" jika tidak tertera).',
    },
    statusKepegawaianTertera: {
      type: 'string',
      enum: ['CPNS', 'PNS', 'PPPK', 'Non-ASN', ''],
      description: 'Status kepegawaian sesuai dokumen (CPNS, PNS, PPPK, Non-ASN, atau "").',
    },
    golonganTertera: {
      type: 'string',
      description: 'Golongan/ruang yang tercantum pada SK (mis. III/b, III/c, IX), atau "".',
    },
    pangkatTertera: {
      type: 'string',
      description: 'Nama pangkat jika tercantum (mis. Penata Muda Tk. I), atau "".',
    },
    jabatanTertera: {
      type: 'string',
      description: 'Nama jabatan/formasi lengkap yang tercantum pada dokumen, atau "".',
    },
    unitKerjaTertera: {
      type: 'string',
      description:
        'Nama unit kerja / Puskesmas / Labkesda / Bidang / Dinas tempat bertugas atau unit tujuan penempatan pada SK, atau "".',
    },
    pendidikanTertera: {
      type: 'string',
      description: 'Jenjang pendidikan jika tercantum (mis. S1, S1 Profesi, D3, D4, S2, SMA), atau "".',
    },
    jurusanTertera: {
      type: 'string',
      description: 'Program studi/jurusan pendidikan jika tercantum (mis. Kedokteran, Keperawatan, Kebidanan, Apoteker), atau "".',
    },
    mkgTertera: {
      type: 'string',
      description: 'Masa Kerja Golongan (MKG) yang tertulis di SK (mis. "0 tahun 0 bulan" atau "10 tahun 0 bulan"), atau "".',
    },
    pejabatPenandatangan: {
      type: 'string',
      description: 'Jabatan pejabat yang menetapkan/menandatangani SK (mis. Bupati Kupang, Kepala BKPSDM), atau "".',
    },
    gajiLamaTertera: {
      type: 'number',
      description: 'Nominal gaji pokok lama (angka bulat Rupiah tanpa titik) jika ada pada dokumen, atau 0.',
    },
    gajiBaruTertera: {
      type: 'number',
      description:
        'Nominal gaji pokok baru / gaji pokok 100% atau 80% CPNS yang tercantum pada SK (angka bulat Rupiah tanpa titik), atau 0.',
    },
    menuTerkait: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Daftar menu PANDAWA yang terdampak oleh dokumen ini, mis. ["Master Pegawai", "Peta Jabatan & ABK", "Keuangan & KGB", "Layanan ASN · DUK & BUP", "Radar Peringatan Dini"].',
    },
    ringkasanValidator: {
      type: 'string',
      description:
        'Ringkasan padat 2-3 kalimat bahasa Indonesia formal yang menyebutkan jenis SK, nama/NIP tertera, TMT, jabatan/unit/golongan/gaji penting, serta apakah cocok atau berbeda dengan pegawai yang sedang dibuka.',
    },
    statusKecocokan: {
      type: 'string',
      enum: ['Cocok', 'Perlu Verifikasi', 'Tidak Sesuai'],
      description:
        'WAJIB "Tidak Sesuai" bila Nama atau NIP pada dokumen berbeda dengan profil Master Pegawai yang sedang dibuka. "Cocok" hanya bila Nama dan NIP cocok. "Perlu Verifikasi" bila sebagian informasi tidak terbaca jelas.',
    },
    catatanKecocokan: {
      type: 'string',
      description:
        'Penjelasan tegas hasil perbandingan Nama, NIP, Golongan, Jabatan, Unit Kerja, TMT, dan Gaji antara dokumen dan Master Pegawai.',
    },
    poinValidasi: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Daftar 3-6 poin pemeriksaan penting bagi validator (nomor SK, pejabat penandatangan, kecocokan NIP/nama, TMT, MKG/gaji pokok, dampak ke menu ABK/Keuangan/DUK/BUP/STR).',
    },
    saranPembaruan: {
      type: 'object',
      properties: {
        tanggalLahir: { type: 'string' },
        jenisKelamin: { type: 'string', enum: ['L', 'P', ''] },
        statusKepegawaian: { type: 'string', enum: ['CPNS', 'PNS', 'PPPK', 'Non-ASN', ''] },
        tmtCpns: { type: 'string' },
        tmtKgbTerakhir: { type: 'string' },
        gajiPokok: { type: 'number' },
        tubelMulai: { type: 'string' },
        tubelSelesai: { type: 'string' },
        tmtPangkatTerakhir: { type: 'string' },
        golRuang: { type: 'string' },
        pangkat: { type: 'string' },
        jabatan: { type: 'string' },
        tempatBertugas: { type: 'string' },
        pendidikan: { type: 'string' },
        jurusan: { type: 'string' },
        strBerlakuSampai: { type: 'string' },
        kontrakBerakhir: { type: 'string' },
        spptTanggal: { type: 'string' },
        spptAsal: { type: 'string' },
        keterangan: { type: 'string' },
      },
      required: [
        'tanggalLahir',
        'jenisKelamin',
        'statusKepegawaian',
        'tmtCpns',
        'tmtKgbTerakhir',
        'gajiPokok',
        'tubelMulai',
        'tubelSelesai',
        'tmtPangkatTerakhir',
        'golRuang',
        'pangkat',
        'jabatan',
        'tempatBertugas',
        'pendidikan',
        'jurusan',
        'strBerlakuSampai',
        'kontrakBerakhir',
        'spptTanggal',
        'spptAsal',
        'keterangan',
      ],
    },
  },
  required: [
    'jenisDokumen',
    'kategoriTerdeteksi',
    'nomorSurat',
    'tanggalSurat',
    'tmtBerlaku',
    'periodeBerakhir',
    'namaTertera',
    'nipTertera',
    'tanggalLahirTertera',
    'jenisKelaminTertera',
    'statusKepegawaianTertera',
    'golonganTertera',
    'pangkatTertera',
    'jabatanTertera',
    'unitKerjaTertera',
    'pendidikanTertera',
    'jurusanTertera',
    'mkgTertera',
    'pejabatPenandatangan',
    'gajiLamaTertera',
    'gajiBaruTertera',
    'menuTerkait',
    'ringkasanValidator',
    'statusKecocokan',
    'catatanKecocokan',
    'poinValidasi',
    'saranPembaruan',
  ],
};

export const SHARED_SCAN_SYSTEM_INSTRUCTION =
  'Anda adalah mesin ekstraksi dan verifikasi dokumen kepegawaian ASN/PPPK pada Dinas Kesehatan, Pengendalian Penduduk dan KB Kabupaten Kupang (aplikasi PANDAWA). Baca dokumen secara menyeluruh dan presisi — baik SK CPNS, SK PNS, SK PPPK, SK KGB, SK Kenaikan Pangkat, SK Mutasi/SPPT, Surat Izin/Tugas Belajar, Surat Cuti, maupun STR/SIP. Bandingkan secara tegas dengan profil Master Pegawai yang sedang dibuka. Jika NIP atau Nama berbeda, WAJIB tetapkan statusKecocokan="Tidak Sesuai".';

function bound(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

export function buildSharedScanPrompt(params: {
  fileName: string;
  kategoriHint: string;
  emp: SharedEmployeeScanContext;
}): string {
  const { fileName, kategoriHint, emp } = params;
  return [
    `Nama berkas diunggah: ${bound(fileName, 180) || 'dokumen-asn'}`,
    `Kategori awal pilihan operator: ${bound(kategoriHint, 60) || 'Lainnya'} (koreksi otomatis bila isi dokumen berbeda, mis. file adalah SK CPNS namun operator memilih SK KGB!)`,
    'Data Pegawai di Master PANDAWA yang sedang dibuka (untuk dicocokkan):',
    `- Nama: ${bound(emp.nama, 160) || '-'}`,
    `- NIP/NIPPPK: ${bound(emp.nip, 40) || '-'}`,
    `- Tanggal Lahir: ${bound(emp.tanggalLahir, 20) || '-'}`,
    `- Status: ${bound(emp.statusKepegawaian, 20) || '-'}`,
    `- Pangkat/Golongan: ${bound(emp.pangkat, 80)} (${bound(emp.golRuang, 20)})`,
    `- Jabatan: ${bound(emp.jabatan, 140)}`,
    `- Pendidikan/Jurusan: ${bound(emp.pendidikan, 60)} / ${bound(emp.jurusan, 100)}`,
    `- Unit Penempatan: ${bound(emp.tempatBertugas, 140)}`,
    `- TMT CPNS/PPPK di DB: ${bound(emp.tmtCpns, 20) || '-'}`,
    `- TMT KGB Terakhir di DB: ${bound(emp.tmtKgbTerakhir, 20) || '-'}`,
    `- TMT Pangkat Terakhir di DB: ${bound(emp.tmtPangkatTerakhir, 20) || '-'}`,
    `- Gaji Pokok di DB: Rp ${Number(emp.gajiPokok) || 0}`,
    `- STR Berlaku s.d.: ${bound(emp.strBerlakuSampai, 20) || '-'}`,
    `- Kontrak PPPK Berakhir: ${bound(emp.kontrakBerakhir, 20) || '-'}`,
    `- Tugas Belajar di DB: ${bound(emp.tubelMulai, 20) || '-'} s.d. ${bound(emp.tubelSelesai, 20) || '-'}`,
    '',
    'Instruksi penting:',
    '1. Klasifikasikan dokumen ke kategori tepat: "SK CPNS/PPPK", "SK KGB", "SK Pangkat", "SK Mutasi/SPPT", "Izin/Tugas Belajar", "Surat Cuti", "STR/SIP", atau "Lainnya".',
    '2. Ekstrak seluruh field penting: Nomor SK/Surat, Tanggal Surat, TMT Berlaku, Periode Berakhir, Nama, NIP/NIPPPK, Tanggal Lahir, Jenis Kelamin, Status Kepegawaian, Golongan/Ruang, Pangkat, Jabatan, Unit Kerja/Penempatan, Pendidikan, Jurusan, MKG, Pejabat Penandatangan, Gaji Pokok Lama, dan Gaji Pokok Baru (angka bulat Rupiah tanpa titik).',
    '3. Untuk SK CPNS/PPPK: isi `saranPembaruan.tmtCpns` dengan TMT pengangkatan, `statusKepegawaian` ("CPNS"/"PPPK"), `golRuang`, `jabatan`, `tempatBertugas`, `pendidikan`, `jurusan`, `tanggalLahir`, `gajiPokok` (gunakan gaji pokok 100% jika tertera, atau nominal gaji tertera pada SK), dan `kontrakBerakhir` khusus PPPK jika ada.',
    '4. Untuk SK KGB: isi `saranPembaruan.tmtKgbTerakhir` dan `gajiPokok` (gaji baru).',
    '5. Untuk SK Pangkat: isi `saranPembaruan.tmtPangkatTerakhir`, `golRuang`, `pangkat`.',
    '6. Untuk SK Mutasi/SPPT: isi `saranPembaruan.tempatBertugas` (unit tujuan bila definitif), `spptTanggal`, `spptAsal`, `jabatan`.',
    '7. Untuk Izin/Tugas Belajar: isi `saranPembaruan.tubelMulai`, `tubelSelesai`.',
    '8. Untuk STR/SIP: isi `saranPembaruan.strBerlakuSampai`.',
    '9. Semua tanggal bahasa Indonesia (mis. "1 Mei 2025") WAJIB dikonversi ke YYYY-MM-DD. Jika tidak tercantum, isi "".',
    '10. WAJIB isi `ringkasanValidator` (2-3 kalimat spesifik), `catatanKecocokan`, `poinValidasi` (3-6 poin konkret), dan `menuTerkait`.',
  ].join('\n');
}
