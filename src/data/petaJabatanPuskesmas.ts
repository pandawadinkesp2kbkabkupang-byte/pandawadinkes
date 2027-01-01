import { AbkPosition } from '../types';
import { PUSKESMAS_UNITS } from './units';

export type PuskesmasGroupKind = 'structural' | 'jf_madya' | 'jf_utama' | 'pelaksana';

export interface PuskesmasTemplateSpec {
  key: string;
  groupKind: PuskesmasGroupKind;
  jabatan: string;
  kelasJabatan: number;
  defaultK: number;
  subtitle?: string;
}

/**
 * 2 jabatan struktural pimpinan UPTD Puskesmas pada Peta Jabatan Lampiran II.
 * (Kepala Dinas Kesehatan KL 14, IV/c - S1 tampil sebagai simpul atasan langsung di bagan.)
 */
export const OFFICIAL_PUSKESMAS_STRUCTURAL: PuskesmasTemplateSpec[] = [
  {
    key: 'head',
    groupKind: 'structural',
    jabatan: 'Kepala UPTD Puskesmas',
    kelasJabatan: 9,
    defaultK: 1,
    subtitle: 'III/b - D3/S1',
  },
  {
    key: 'tu',
    groupKind: 'structural',
    jabatan: 'Kepala Sub Bagian Tata Usaha',
    kelasJabatan: 8,
    defaultK: 1,
    subtitle: 'IV/b - D3',
  },
];

/**
 * 11 Jabatan Fungsional Ahli Madya standar pada UPTD Puskesmas (Lampiran II).
 */
export const OFFICIAL_PUSKESMAS_JF_MADYA: PuskesmasTemplateSpec[] = [
  { key: 'jfm-1', groupKind: 'jf_madya', jabatan: 'JF Dokter Ahli Madya', kelasJabatan: 12, defaultK: 0 },
  { key: 'jfm-2', groupKind: 'jf_madya', jabatan: 'JF Dokter Gigi Ahli Madya', kelasJabatan: 12, defaultK: 0 },
  { key: 'jfm-3', groupKind: 'jf_madya', jabatan: 'JF Apoteker Ahli Madya', kelasJabatan: 12, defaultK: 0 },
  { key: 'jfm-4', groupKind: 'jf_madya', jabatan: 'JF Bidan Ahli Madya', kelasJabatan: 12, defaultK: 0 },
  { key: 'jfm-5', groupKind: 'jf_madya', jabatan: 'JF Perawat Ahli Madya', kelasJabatan: 12, defaultK: 0 },
  { key: 'jfm-6', groupKind: 'jf_madya', jabatan: 'JF Pranata Labkes Ahli Madya', kelasJabatan: 12, defaultK: 0 },
  { key: 'jfm-7', groupKind: 'jf_madya', jabatan: 'JF Sanitasi Lingkungan Ahli Madya', kelasJabatan: 11, defaultK: 0 },
  { key: 'jfm-8', groupKind: 'jf_madya', jabatan: 'JF Nutrisionis Ahli Madya', kelasJabatan: 11, defaultK: 0 },
  { key: 'jfm-9', groupKind: 'jf_madya', jabatan: 'JF Administrator Kesehatan Ahli Madya', kelasJabatan: 11, defaultK: 0 },
  { key: 'jfm-10', groupKind: 'jf_madya', jabatan: 'JF Epidemiologi Ahli Madya', kelasJabatan: 11, defaultK: 0 },
  { key: 'jfm-11', groupKind: 'jf_madya', jabatan: 'JF Promkes & Ilmu Perilaku Ahli Madya', kelasJabatan: 11, defaultK: 0 },
];

/**
 * 7 Jabatan Pelaksana standar di bawah Kasubag Tata Usaha UPTD Puskesmas
 * (gabungan lengkap Model 1 & Model 2 Lampiran II).
 */
export const OFFICIAL_PUSKESMAS_PELAKSANA: PuskesmasTemplateSpec[] = [
  { key: 'jp-1', groupKind: 'pelaksana', jabatan: 'Penelaah Teknis Kebijakan', kelasJabatan: 7, defaultK: 0 },
  { key: 'jp-2', groupKind: 'pelaksana', jabatan: 'Penata Kelola Layanan Kesehatan', kelasJabatan: 7, defaultK: 0 },
  { key: 'jp-3', groupKind: 'pelaksana', jabatan: 'Pengolah Data dan Informasi', kelasJabatan: 6, defaultK: 0 },
  { key: 'jp-4', groupKind: 'pelaksana', jabatan: 'Pengelola Layanan Kesehatan', kelasJabatan: 6, defaultK: 0 },
  { key: 'jp-5', groupKind: 'pelaksana', jabatan: 'Pengadministrasi Perkantoran', kelasJabatan: 5, defaultK: 0 },
  { key: 'jp-7', groupKind: 'pelaksana', jabatan: 'Operator Layanan Operasional', kelasJabatan: 5, defaultK: 0 },
  { key: 'jp-6', groupKind: 'pelaksana', jabatan: 'Operator Layanan Kesehatan', kelasJabatan: 5, defaultK: 0 },
];

/**
 * 53 Jabatan Fungsional Utama standar UPTD Puskesmas (Lampiran II).
 * Rincian: Dokter (2), Dokter Gigi (2), Adminkes (2), Entomolog (2), Psikologi Klinis (1),
 * Epidemiolog (2), Promkes (2), Asisten Apoteker (3), Apoteker (2), Perawat (5), Bidan (5),
 * Pranata Labkes (5), Terapis Gigi (5), Nutrisionis Kesehatan (5), Sanitasi Lingkungan (5),
 * Teknisi Elektromedis (5) -> Total 53.
 */
export const OFFICIAL_PUSKESMAS_JF_UTAMA: PuskesmasTemplateSpec[] = [
  // Dokter (2)
  { key: 'jfu-01', groupKind: 'jf_utama', jabatan: 'JF Dokter Ahli Pertama', kelasJabatan: 9, defaultK: 0 },
  { key: 'jfu-02', groupKind: 'jf_utama', jabatan: 'JF Dokter Ahli Muda', kelasJabatan: 10, defaultK: 0 },
  // Dokter Gigi (2)
  { key: 'jfu-03', groupKind: 'jf_utama', jabatan: 'JF Dokter Gigi Ahli Pertama', kelasJabatan: 9, defaultK: 0 },
  { key: 'jfu-04', groupKind: 'jf_utama', jabatan: 'JF Dokter Gigi Ahli Muda', kelasJabatan: 10, defaultK: 0 },
  // Administrator Kesehatan (2)
  { key: 'jfu-05', groupKind: 'jf_utama', jabatan: 'JF Administrator Kesehatan Ahli Pertama', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-06', groupKind: 'jf_utama', jabatan: 'JF Administrator Kesehatan Ahli Muda', kelasJabatan: 9, defaultK: 0 },
  // Entomolog Kesehatan (2)
  { key: 'jfu-07', groupKind: 'jf_utama', jabatan: 'JF Entomolog Kesehatan Ahli Pertama', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-08', groupKind: 'jf_utama', jabatan: 'JF Entomolog Kesehatan Ahli Muda', kelasJabatan: 9, defaultK: 0 },
  // Psikologi Klinis (1)
  { key: 'jfu-09', groupKind: 'jf_utama', jabatan: 'JF Psikologi Klinis Ahli Pertama', kelasJabatan: 8, defaultK: 0 },
  // Epidemiologi (2)
  { key: 'jfu-10', groupKind: 'jf_utama', jabatan: 'JF Epidemiologi Ahli Pertama', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-11', groupKind: 'jf_utama', jabatan: 'JF Epidemiologi Ahli Muda', kelasJabatan: 9, defaultK: 0 },
  // Promkes & Ilmu Perilaku (2)
  { key: 'jfu-12', groupKind: 'jf_utama', jabatan: 'JF Promkes & Ilmu Perilaku Ahli Pertama', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-13', groupKind: 'jf_utama', jabatan: 'JF Promkes & Ilmu Perilaku Ahli Muda', kelasJabatan: 9, defaultK: 0 },
  // Asisten Apoteker (3)
  { key: 'jfu-14', groupKind: 'jf_utama', jabatan: 'JF Asisten Apoteker Terampil', kelasJabatan: 6, defaultK: 0 },
  { key: 'jfu-15', groupKind: 'jf_utama', jabatan: 'JF Asisten Apoteker Mahir', kelasJabatan: 7, defaultK: 0 },
  { key: 'jfu-16', groupKind: 'jf_utama', jabatan: 'JF Asisten Apoteker Penyelia', kelasJabatan: 8, defaultK: 0 },
  // Apoteker (2)
  { key: 'jfu-17', groupKind: 'jf_utama', jabatan: 'JF Apoteker Ahli Pertama', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-18', groupKind: 'jf_utama', jabatan: 'JF Apoteker Ahli Muda', kelasJabatan: 9, defaultK: 0 },
  // Perawat (5)
  { key: 'jfu-19', groupKind: 'jf_utama', jabatan: 'JF Perawat Terampil', kelasJabatan: 6, defaultK: 0 },
  { key: 'jfu-20', groupKind: 'jf_utama', jabatan: 'JF Perawat Mahir', kelasJabatan: 7, defaultK: 0 },
  { key: 'jfu-21', groupKind: 'jf_utama', jabatan: 'JF Perawat Penyelia', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-22', groupKind: 'jf_utama', jabatan: 'JF Perawat Ahli Pertama', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-23', groupKind: 'jf_utama', jabatan: 'JF Perawat Ahli Muda', kelasJabatan: 8, defaultK: 0 },
  // Bidan (5)
  { key: 'jfu-24', groupKind: 'jf_utama', jabatan: 'JF Bidan Terampil', kelasJabatan: 6, defaultK: 0 },
  { key: 'jfu-25', groupKind: 'jf_utama', jabatan: 'JF Bidan Mahir', kelasJabatan: 7, defaultK: 0 },
  { key: 'jfu-26', groupKind: 'jf_utama', jabatan: 'JF Bidan Penyelia', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-27', groupKind: 'jf_utama', jabatan: 'JF Bidan Ahli Pertama', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-28', groupKind: 'jf_utama', jabatan: 'JF Bidan Ahli Muda', kelasJabatan: 9, defaultK: 0 },
  // Pranata Labkes (5)
  { key: 'jfu-29', groupKind: 'jf_utama', jabatan: 'JF Pranata Labkes Terampil', kelasJabatan: 6, defaultK: 0 },
  { key: 'jfu-30', groupKind: 'jf_utama', jabatan: 'JF Pranata Labkes Mahir', kelasJabatan: 7, defaultK: 0 },
  { key: 'jfu-31', groupKind: 'jf_utama', jabatan: 'JF Pranata Labkes Penyelia', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-32', groupKind: 'jf_utama', jabatan: 'JF Pranata Labkes Ahli Pertama', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-33', groupKind: 'jf_utama', jabatan: 'JF Pranata Labkes Ahli Muda', kelasJabatan: 9, defaultK: 0 },
  // Terapis Gigi (5)
  { key: 'jfu-34', groupKind: 'jf_utama', jabatan: 'JF Terapis Gigi Terampil', kelasJabatan: 6, defaultK: 0 },
  { key: 'jfu-35', groupKind: 'jf_utama', jabatan: 'JF Terapis Gigi Mahir', kelasJabatan: 7, defaultK: 0 },
  { key: 'jfu-36', groupKind: 'jf_utama', jabatan: 'JF Terapis Gigi Penyelia', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-37', groupKind: 'jf_utama', jabatan: 'JF Terapis Gigi Ahli Pertama', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-38', groupKind: 'jf_utama', jabatan: 'JF Terapis Gigi Ahli Muda', kelasJabatan: 8, defaultK: 0 },
  // Nutrisionis Kesehatan (5)
  { key: 'jfu-39', groupKind: 'jf_utama', jabatan: 'JF Nutrisionis Kesehatan Terampil', kelasJabatan: 6, defaultK: 0 },
  { key: 'jfu-40', groupKind: 'jf_utama', jabatan: 'JF Nutrisionis Kesehatan Mahir', kelasJabatan: 7, defaultK: 0 },
  { key: 'jfu-41', groupKind: 'jf_utama', jabatan: 'JF Nutrisionis Kesehatan Penyelia', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-42', groupKind: 'jf_utama', jabatan: 'JF Nutrisionis Kesehatan Ahli Pertama', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-43', groupKind: 'jf_utama', jabatan: 'JF Nutrisionis Kesehatan Ahli Muda', kelasJabatan: 9, defaultK: 0 },
  // Sanitasi Lingkungan (5)
  { key: 'jfu-44', groupKind: 'jf_utama', jabatan: 'JF Sanitasi Lingkungan Terampil', kelasJabatan: 6, defaultK: 0 },
  { key: 'jfu-45', groupKind: 'jf_utama', jabatan: 'JF Sanitasi Lingkungan Mahir', kelasJabatan: 7, defaultK: 0 },
  { key: 'jfu-46', groupKind: 'jf_utama', jabatan: 'JF Sanitasi Lingkungan Penyelia', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-47', groupKind: 'jf_utama', jabatan: 'JF Sanitasi Lingkungan Ahli Pertama', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-48', groupKind: 'jf_utama', jabatan: 'JF Sanitasi Lingkungan Ahli Muda', kelasJabatan: 9, defaultK: 0 },
  // Teknisi Elektromedis (5)
  { key: 'jfu-49', groupKind: 'jf_utama', jabatan: 'JF Teknisi Elektromedis Terampil', kelasJabatan: 6, defaultK: 0 },
  { key: 'jfu-50', groupKind: 'jf_utama', jabatan: 'JF Teknisi Elektromedis Mahir', kelasJabatan: 7, defaultK: 0 },
  { key: 'jfu-51', groupKind: 'jf_utama', jabatan: 'JF Teknisi Elektromedis Penyelia', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-52', groupKind: 'jf_utama', jabatan: 'JF Teknisi Elektromedis Ahli Pertama', kelasJabatan: 8, defaultK: 0 },
  { key: 'jfu-53', groupKind: 'jf_utama', jabatan: 'JF Teknisi Elektromedis Ahli Muda', kelasJabatan: 8, defaultK: 0 },
];

/** 71 formasi jabatan standar per Puskesmas (11 Ahli Madya + 7 Pelaksana + 53 JF Utama) */
export const OFFICIAL_PUSKESMAS_FORMASI_71: PuskesmasTemplateSpec[] = [
  ...OFFICIAL_PUSKESMAS_JF_MADYA,
  ...OFFICIAL_PUSKESMAS_PELAKSANA,
  ...OFFICIAL_PUSKESMAS_JF_UTAMA,
];

/** Alias kompatibilitas ke OFFICIAL_PUSKESMAS_FORMASI_71 */
export const OFFICIAL_PUSKESMAS_FORMASI_70: PuskesmasTemplateSpec[] = OFFICIAL_PUSKESMAS_FORMASI_71;

/** Seluruh baris template per Puskesmas: 2 struktural + 71 formasi standar = 73 baris */
export const OFFICIAL_PUSKESMAS_ALL_TEMPLATE: PuskesmasTemplateSpec[] = [
  ...OFFICIAL_PUSKESMAS_STRUCTURAL,
  ...OFFICIAL_PUSKESMAS_FORMASI_71,
];

const JF_MADYA_NORM_SET = new Set(
  OFFICIAL_PUSKESMAS_JF_MADYA.map((spec) => normPuskesmasTitle(spec.jabatan))
);

export function normPuskesmasTitle(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^\s*(?:jabatan\s+fungsional|jf\.?)\s+/i, '')
    .replace(/\bprilaku\b/g, 'perilaku')
    .replace(/\bepidemiolog\b/g, 'epidemiologi')
    .replace(/\bpromosi\s+(?:ilmu\s+)?kesehatan\s+(?:dan|&)\s+/g, 'promkes & ')
    .replace(/\blaboratorium\s+kesehatan\b/g, 'labkes')
    .replace(/\btenaga\s+sanitasi\s+lingkungan\b/g, 'sanitasi lingkungan')
    .replace(/\bahli\s+(pertama|muda|madya|utama)\b/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isPuskesmasJfMadyaJabatan(jabatan: string): boolean {
  const norm = normPuskesmasTitle(jabatan);
  if (JF_MADYA_NORM_SET.has(norm)) return true;
  return /\bmadya\b/.test(norm);
}

/**
 * Membangun seluruh 73 posisi template resmi (2 struktural + 71 formasi standar)
 * untuk 1 unit UPTD Puskesmas tertentu.
 */
export function buildOfficialPuskesmasPositionsForUnit(
  unitId: string,
  unitName: string
): AbkPosition[] {
  return OFFICIAL_PUSKESMAS_ALL_TEMPLATE.map((spec) => ({
    id: `official-${unitId}-${spec.key}`,
    unitId,
    unitName,
    cluster: 'PUSKESMAS',
    jabatan: spec.jabatan,
    kelasJabatan: spec.kelasJabatan,
    standarAbk: spec.defaultK,
    kuotaKemenkes: 0,
    usulanFormasi: spec.defaultK > 0 ? spec.defaultK : 0,
  }));
}

/**
 * Memastikan seluruh 26 UPTD Puskesmas memiliki template 71 formasi jabatan standar
 * + 2 simpul struktural tanpa menghapus atau menimpa data/perubahan pengguna.
 */
export function ensureOfficialPuskesmasPositions(existing: AbkPosition[]): AbkPosition[] {
  const existingKeys = new Set(
    existing.map((p) => `${p.unitId}|${normPuskesmasTitle(p.jabatan)}`)
  );
  const existingNameKeys = new Set(
    existing.map((p) => `${p.unitName.trim().toLowerCase()}|${normPuskesmasTitle(p.jabatan)}`)
  );
  const existingIds = new Set(existing.map((p) => p.id));

  const toAppend: AbkPosition[] = [];
  for (const pkm of PUSKESMAS_UNITS) {
    const unitLower = pkm.name.trim().toLowerCase();
    for (const spec of OFFICIAL_PUSKESMAS_ALL_TEMPLATE) {
      const normTitle = normPuskesmasTitle(spec.jabatan);
      const id = `official-${pkm.id}-${spec.key}`;
      const k1 = `${pkm.id}|${normTitle}`;
      const k2 = `${unitLower}|${normTitle}`;
      if (existingIds.has(id) || existingKeys.has(k1) || existingNameKeys.has(k2)) {
        continue;
      }
      toAppend.push({
        id,
        unitId: pkm.id,
        unitName: pkm.name,
        cluster: 'PUSKESMAS',
        jabatan: spec.jabatan,
        kelasJabatan: spec.kelasJabatan,
        standarAbk: spec.defaultK,
        kuotaKemenkes: 0,
        usulanFormasi: spec.defaultK > 0 ? spec.defaultK : 0,
      });
      existingIds.add(id);
      existingKeys.add(k1);
      existingNameKeys.add(k2);
    }
  }

  if (toAppend.length === 0) return existing;
  return [...existing, ...toAppend];
}
