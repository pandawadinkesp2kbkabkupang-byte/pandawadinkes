import { AbkPosition } from '../types';
import { ComputedAbkRow, computeUsulanFormasi } from '../utils/calculations';
import { ensureOfficialPuskesmasPositions } from './petaJabatanPuskesmas';

export interface OfficialPetaRowSpec {
  key: string;
  unitId: string;
  unitName: string;
  cluster: 'DINKES' | 'LABKESDA';
  groupKind: 'structural' | 'jf' | 'pelaksana';
  jabatan: string;
  kelasJabatan: number;
  b: number;
  k: number;
}

/**
 * Data resmi lengkap Lampiran II Peta Jabatan Dinas Kesehatan, Pengendalian Penduduk
 * dan Keluarga Berencana Kabupaten Kupang (+ UPTD Labkesda), termasuk Kelas Jabatan (KL),
 * Eksisting (B), dan Kebutuhan ABK (K) untuk setiap unit dan sub-unit.
 */
export const OFFICIAL_PETA_DINKES_ROWS: OfficialPetaRowSpec[] = [
  // === Pimpinan Dinas ===
  {
    key: 'dinkes-kadis',
    unitId: 'dk-induk',
    unitName: 'Dinas Kesehatan',
    cluster: 'DINKES',
    groupKind: 'structural',
    jabatan: 'Kepala Dinas Kesehatan',
    kelasJabatan: 14,
    b: 1,
    k: 1,
  },
  {
    key: 'dinkes-sekdin',
    unitId: 'dk-sekretaris',
    unitName: 'Sekretaris Dinas Kesehatan',
    cluster: 'DINKES',
    groupKind: 'structural',
    jabatan: 'Sekretaris Dinas Kesehatan',
    kelasJabatan: 12,
    b: 1,
    k: 1,
  },

  // === Kelompok Jabatan Fungsional di bawah Kepala Dinas (10) ===
  { key: 'jf-kd-1', unitId: 'dk-jf', unitName: 'JF di bawah Kadinkesp2KB', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Administrator Kesehatan Ahli Madya', kelasJabatan: 11, b: 2, k: 2 },
  { key: 'jf-kd-2', unitId: 'dk-jf', unitName: 'JF di bawah Kadinkesp2KB', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Epidemiolog Kesehatan Ahli Madya', kelasJabatan: 11, b: 1, k: 1 },
  { key: 'jf-kd-3', unitId: 'dk-jf', unitName: 'JF di bawah Kadinkesp2KB', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Entomolog Kesehatan Ahli Madya', kelasJabatan: 11, b: 0, k: 1 },
  { key: 'jf-kd-4', unitId: 'dk-jf', unitName: 'JF di bawah Kadinkesp2KB', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Promosi Ilmu Kesehatan dan Prilaku Ahli Madya', kelasJabatan: 11, b: 0, k: 1 },
  { key: 'jf-kd-5', unitId: 'dk-jf', unitName: 'JF di bawah Kadinkesp2KB', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Tenaga Sanitasi Lingkungan Ahli Madya', kelasJabatan: 11, b: 0, k: 1 },
  { key: 'jf-kd-6', unitId: 'dk-jf', unitName: 'JF di bawah Kadinkesp2KB', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Apoteker Ahli Madya', kelasJabatan: 11, b: 0, k: 1 },
  { key: 'jf-kd-7', unitId: 'dk-jf', unitName: 'JF di bawah Kadinkesp2KB', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Penata Kependudukan dan Keluarga Berencana Ahli Madya', kelasJabatan: 11, b: 0, k: 1 },
  { key: 'jf-kd-8', unitId: 'dk-jf', unitName: 'JF di bawah Kadinkesp2KB', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Analis Keuangan Pusat dan Daerah Ahli Madya', kelasJabatan: 11, b: 0, k: 1 },
  { key: 'jf-kd-9', unitId: 'dk-jf', unitName: 'JF di bawah Kadinkesp2KB', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Analis Kebijakan Ahli Madya', kelasJabatan: 12, b: 0, k: 1 },
  { key: 'jf-kd-10', unitId: 'dk-jf', unitName: 'JF di bawah Kadinkesp2KB', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Perencana Ahli Madya', kelasJabatan: 12, b: 0, k: 1 },

  // === Sekretariat: Kelompok Jabatan Fungsional (9) ===
  { key: 'sek-jf-1', unitId: 'dk-sek-pep', unitName: 'Sekretariat (Perencanaan, Evaluasi dan Pelaporan)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Arsiparis Terampil', kelasJabatan: 6, b: 0, k: 2 },
  { key: 'sek-jf-2', unitId: 'dk-sek-pep', unitName: 'Sekretariat (Perencanaan, Evaluasi dan Pelaporan)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Perencana Ahli Pertama', kelasJabatan: 8, b: 0, k: 2 },
  { key: 'sek-jf-3', unitId: 'dk-sek-pep', unitName: 'Sekretariat (Perencanaan, Evaluasi dan Pelaporan)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Perencana Ahli Muda', kelasJabatan: 10, b: 0, k: 2 },
  { key: 'sek-jf-4', unitId: 'dk-sek-pep', unitName: 'Sekretariat (Perencanaan, Evaluasi dan Pelaporan)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Administrator Kesehatan Ahli Pertama', kelasJabatan: 8, b: 6, k: 8 },
  { key: 'sek-jf-5', unitId: 'dk-sek-pep', unitName: 'Sekretariat (Perencanaan, Evaluasi dan Pelaporan)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Administrator Kesehatan Ahli Muda', kelasJabatan: 9, b: 2, k: 12 },
  { key: 'sek-jf-6', unitId: 'dk-sek-pep', unitName: 'Sekretariat (Perencanaan, Evaluasi dan Pelaporan)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Analis Keuangan Pusat dan Daerah Ahli Pertama', kelasJabatan: 8, b: 0, k: 1 },
  { key: 'sek-jf-7', unitId: 'dk-sek-pep', unitName: 'Sekretariat (Perencanaan, Evaluasi dan Pelaporan)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Analis Keuangan Pusat dan Daerah Ahli Muda', kelasJabatan: 9, b: 1, k: 1 },
  { key: 'sek-jf-8', unitId: 'dk-sek-pep', unitName: 'Sekretariat (Perencanaan, Evaluasi dan Pelaporan)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Tenaga Promosi Ilmu Kesehatan dan Prilaku Ahli Muda', kelasJabatan: 9, b: 1, k: 0 },
  { key: 'sek-jf-9', unitId: 'dk-sek-pep', unitName: 'Sekretariat (Perencanaan, Evaluasi dan Pelaporan)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Statistisi Ahli Pertama', kelasJabatan: 9, b: 1, k: 1 },

  // === Sekretariat: Jabatan Pelaksana (4) ===
  { key: 'sek-jp-1', unitId: 'dk-sek-pep', unitName: 'Sekretariat (Perencanaan, Evaluasi dan Pelaporan)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Penata Layanan Operasional', kelasJabatan: 7, b: 1, k: 1 },
  { key: 'sek-jp-2', unitId: 'dk-sek-pep', unitName: 'Sekretariat (Perencanaan, Evaluasi dan Pelaporan)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Penelaah Teknis Kebijakan', kelasJabatan: 7, b: 1, k: 5 },
  { key: 'sek-jp-3', unitId: 'dk-sek-pep', unitName: 'Sekretariat (Perencanaan, Evaluasi dan Pelaporan)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Pengadministrasi Perkantoran', kelasJabatan: 5, b: 1, k: 1 },
  { key: 'sek-jp-4', unitId: 'dk-sek-pep', unitName: 'Sekretariat (Perencanaan, Evaluasi dan Pelaporan)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Operator Layanan Operasional', kelasJabatan: 5, b: 2, k: 1 },

  // === Sub Bagian Keuangan (KL 9 + 4 Pelaksana) ===
  { key: 'keu-head', unitId: 'dk-sek-keu', unitName: 'Sekretariat (Keuangan)', cluster: 'DINKES', groupKind: 'structural', jabatan: 'Kepala Sub Bagian Keuangan', kelasJabatan: 9, b: 1, k: 1 },
  { key: 'keu-jp-1', unitId: 'dk-sek-keu', unitName: 'Sekretariat (Keuangan)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Penata Layanan Operasional', kelasJabatan: 7, b: 1, k: 2 },
  { key: 'keu-jp-2', unitId: 'dk-sek-keu', unitName: 'Sekretariat (Keuangan)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Pengelola Layanan Kesehatan', kelasJabatan: 6, b: 2, k: 2 },
  { key: 'keu-jp-3', unitId: 'dk-sek-keu', unitName: 'Sekretariat (Keuangan)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Pengadministrasi Perkantoran', kelasJabatan: 5, b: 3, k: 3 },
  { key: 'keu-jp-4', unitId: 'dk-sek-keu', unitName: 'Sekretariat (Keuangan)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Operator Layanan Operasional', kelasJabatan: 5, b: 1, k: 1 },

  // === Sub Bagian Umum dan Kepegawaian (KL 9 + 5 Pelaksana) ===
  { key: 'umpeg-head', unitId: 'dk-sek-umpeg', unitName: 'Sekretariat (Umum dan Kepegawaian)', cluster: 'DINKES', groupKind: 'structural', jabatan: 'Kepala Sub Bagian Umum dan Kepegawaian', kelasJabatan: 9, b: 1, k: 1 },
  { key: 'umpeg-jp-1', unitId: 'dk-sek-umpeg', unitName: 'Sekretariat (Umum dan Kepegawaian)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Penelaah Teknis Kebijakan', kelasJabatan: 7, b: 1, k: 2 },
  { key: 'umpeg-jp-2', unitId: 'dk-sek-umpeg', unitName: 'Sekretariat (Umum dan Kepegawaian)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Penata Layanan Operasional', kelasJabatan: 7, b: 3, k: 3 },
  { key: 'umpeg-jp-3', unitId: 'dk-sek-umpeg', unitName: 'Sekretariat (Umum dan Kepegawaian)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Pengolah Data dan Informasi', kelasJabatan: 6, b: 3, k: 5 },
  { key: 'umpeg-jp-4', unitId: 'dk-sek-umpeg', unitName: 'Sekretariat (Umum dan Kepegawaian)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Pengadministrasi Perkantoran', kelasJabatan: 5, b: 2, k: 4 },
  { key: 'umpeg-jp-5', unitId: 'dk-sek-umpeg', unitName: 'Sekretariat (Umum dan Kepegawaian)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Operator Layanan Operasional', kelasJabatan: 5, b: 3, k: 4 },

  // === Bidang Kesehatan Masyarakat (KL 11 + 7 JF + 3 Pelaksana) ===
  { key: 'kesmas-head', unitId: 'dk-kesmas', unitName: 'Bidang Kesehatan Masyarakat', cluster: 'DINKES', groupKind: 'structural', jabatan: 'Kepala Bidang Kesehatan Masyarakat', kelasJabatan: 11, b: 1, k: 1 },
  { key: 'kesmas-jf-1', unitId: 'dk-kesmas', unitName: 'Bidang Kesehatan Masyarakat', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Administrator Kesehatan Ahli Pertama', kelasJabatan: 8, b: 3, k: 4 },
  { key: 'kesmas-jf-2', unitId: 'dk-kesmas', unitName: 'Bidang Kesehatan Masyarakat', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Administrator Kesehatan Ahli Muda', kelasJabatan: 9, b: 1, k: 3 },
  { key: 'kesmas-jf-3', unitId: 'dk-kesmas', unitName: 'Bidang Kesehatan Masyarakat', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Asisten Apoteker Penyelia', kelasJabatan: 8, b: 1, k: 1 },
  { key: 'kesmas-jf-4', unitId: 'dk-kesmas', unitName: 'Bidang Kesehatan Masyarakat', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Epidemiolog Kesehatan Ahli Muda', kelasJabatan: 9, b: 1, k: 1 },
  { key: 'kesmas-jf-5', unitId: 'dk-kesmas', unitName: 'Bidang Kesehatan Masyarakat', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Nutrisionis Mahir', kelasJabatan: 7, b: 1, k: 0 },
  { key: 'kesmas-jf-6', unitId: 'dk-kesmas', unitName: 'Bidang Kesehatan Masyarakat', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Nutrisionis Ahli Pertama', kelasJabatan: 8, b: 1, k: 0 },
  { key: 'kesmas-jf-7', unitId: 'dk-kesmas', unitName: 'Bidang Kesehatan Masyarakat', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Perawat Mahir', kelasJabatan: 7, b: 1, k: 0 },
  { key: 'kesmas-jp-1', unitId: 'dk-kesmas', unitName: 'Bidang Kesehatan Masyarakat', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Penata Layanan Operasional', kelasJabatan: 7, b: 1, k: 2 },
  { key: 'kesmas-jp-2', unitId: 'dk-kesmas', unitName: 'Bidang Kesehatan Masyarakat', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Pengolah Data Informasi', kelasJabatan: 6, b: 4, k: 2 },
  { key: 'kesmas-jp-3', unitId: 'dk-kesmas', unitName: 'Bidang Kesehatan Masyarakat', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Operator Layanan Operasional', kelasJabatan: 5, b: 2, k: 1 },

  // === Bidang Pencegahan dan Pengendalian Penyakit (KL 11 + 13 JF + 4 Pelaksana) ===
  { key: 'p2p-head', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'structural', jabatan: 'Kepala Bidang Pencegahan dan Pengendalian Penyakit', kelasJabatan: 11, b: 1, k: 1 },
  { key: 'p2p-jf-1', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Administrator Kesehatan Ahli Pertama', kelasJabatan: 8, b: 1, k: 2 },
  { key: 'p2p-jf-2', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Administrator Kesehatan Ahli Muda', kelasJabatan: 9, b: 0, k: 3 },
  { key: 'p2p-jf-3', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Epidemiolog Kesehatan Ahli Pertama', kelasJabatan: 8, b: 0, k: 3 },
  { key: 'p2p-jf-4', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Epidemiolog Kesehatan Ahli Muda', kelasJabatan: 9, b: 0, k: 4 },
  { key: 'p2p-jf-5', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Entomolog Kesehatan Ahli Pertama', kelasJabatan: 8, b: 0, k: 3 },
  { key: 'p2p-jf-6', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Entomolog Kesehatan Ahli Muda', kelasJabatan: 9, b: 0, k: 2 },
  { key: 'p2p-jf-7', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Tenaga Sanitasi Lingkungan Terampil', kelasJabatan: 6, b: 0, k: 1 },
  { key: 'p2p-jf-8', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Tenaga Sanitasi Lingkungan Mahir', kelasJabatan: 7, b: 0, k: 1 },
  { key: 'p2p-jf-9', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Tenaga Sanitasi Lingkungan Penyelia', kelasJabatan: 8, b: 1, k: 1 },
  { key: 'p2p-jf-10', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Tenaga Sanitasi Lingkungan Ahli Pertama', kelasJabatan: 8, b: 4, k: 3 },
  { key: 'p2p-jf-11', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Tenaga Sanitasi Lingkungan Ahli Muda', kelasJabatan: 9, b: 0, k: 3 },
  { key: 'p2p-jf-12', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Bidan Terampil', kelasJabatan: 6, b: 1, k: 0 },
  { key: 'p2p-jf-13', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Perawat Ahli Pertama', kelasJabatan: 8, b: 2, k: 0 },
  { key: 'p2p-jp-1', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Penata Layanan Operasional', kelasJabatan: 7, b: 1, k: 1 },
  { key: 'p2p-jp-2', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Penelaah Teknis Kebijakan', kelasJabatan: 7, b: 1, k: 1 },
  { key: 'p2p-jp-3', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Pengolah Data Informasi', kelasJabatan: 6, b: 1, k: 4 },
  { key: 'p2p-jp-4', unitId: 'dk-p2p', unitName: 'Bidang Pencegahan dan Pengendalian Penyakit (P2P)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Operator Layanan Operasional', kelasJabatan: 5, b: 1, k: 1 },

  // === Bidang Pelayanan Kesehatan dan Sumber Daya Kesehatan (KL 11 + 11 JF + 4 Pelaksana) ===
  { key: 'yankes-head', unitId: 'dk-yankes', unitName: 'Bidang Pelayanan Kesehatan (Yankes)', cluster: 'DINKES', groupKind: 'structural', jabatan: 'Kepala Bidang Pelayanan Kesehatan dan Sumber Daya Kesehatan', kelasJabatan: 11, b: 1, k: 1 },
  { key: 'yankes-jf-1', unitId: 'dk-yankes', unitName: 'Bidang Pelayanan Kesehatan (Yankes)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Asisten Apoteker Terampil', kelasJabatan: 6, b: 1, k: 0 },
  { key: 'yankes-jf-2', unitId: 'dk-yankes', unitName: 'Bidang Pelayanan Kesehatan (Yankes)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Asisten Apoteker Mahir', kelasJabatan: 7, b: 2, k: 4 },
  { key: 'yankes-jf-3', unitId: 'dk-yankes', unitName: 'Bidang Pelayanan Kesehatan (Yankes)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Asisten Apoteker Penyelia', kelasJabatan: 8, b: 1, k: 1 },
  { key: 'yankes-jf-4', unitId: 'dk-yankes', unitName: 'Bidang Pelayanan Kesehatan (Yankes)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Apoteker Ahli Pertama', kelasJabatan: 8, b: 2, k: 3 },
  { key: 'yankes-jf-5', unitId: 'dk-yankes', unitName: 'Bidang Pelayanan Kesehatan (Yankes)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Apoteker Ahli Muda', kelasJabatan: 9, b: 0, k: 1 },
  { key: 'yankes-jf-6', unitId: 'dk-yankes', unitName: 'Bidang Pelayanan Kesehatan (Yankes)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Administrator Kesehatan Ahli Pertama', kelasJabatan: 8, b: 6, k: 6 },
  { key: 'yankes-jf-7', unitId: 'dk-yankes', unitName: 'Bidang Pelayanan Kesehatan (Yankes)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Administrator Kesehatan Ahli Muda', kelasJabatan: 9, b: 0, k: 6 },
  { key: 'yankes-jf-8', unitId: 'dk-yankes', unitName: 'Bidang Pelayanan Kesehatan (Yankes)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Teknisi Elektromedis Penyelia', kelasJabatan: 8, b: 0, k: 1 },
  { key: 'yankes-jf-9', unitId: 'dk-yankes', unitName: 'Bidang Pelayanan Kesehatan (Yankes)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Teknisi Elektromedis Ahli Pertama', kelasJabatan: 8, b: 0, k: 1 },
  { key: 'yankes-jf-10', unitId: 'dk-yankes', unitName: 'Bidang Pelayanan Kesehatan (Yankes)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Teknisi Elektromedis Ahli Muda', kelasJabatan: 9, b: 0, k: 1 },
  { key: 'yankes-jf-11', unitId: 'dk-yankes', unitName: 'Bidang Pelayanan Kesehatan (Yankes)', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Promosi Ilmu Kesehatan dan Prilaku Ahli Muda', kelasJabatan: 9, b: 2, k: 0 },
  { key: 'yankes-jp-1', unitId: 'dk-yankes', unitName: 'Bidang Pelayanan Kesehatan (Yankes)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Penelaah Teknis Kebijakan', kelasJabatan: 7, b: 1, k: 1 },
  { key: 'yankes-jp-2', unitId: 'dk-yankes', unitName: 'Bidang Pelayanan Kesehatan (Yankes)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Penata Layanan Operasional', kelasJabatan: 7, b: 2, k: 2 },
  { key: 'yankes-jp-3', unitId: 'dk-yankes', unitName: 'Bidang Pelayanan Kesehatan (Yankes)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Pengolah Data Informasi', kelasJabatan: 6, b: 2, k: 2 },
  { key: 'yankes-jp-4', unitId: 'dk-yankes', unitName: 'Bidang Pelayanan Kesehatan (Yankes)', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Operator Layanan Operasional', kelasJabatan: 5, b: 4, k: 4 },

  // === Bidang Pengendalian Penduduk, Penyuluhan dan Penggerakan (KL 11 + 4 JF + 3 Pelaksana) ===
  { key: 'dalduk-head', unitId: 'dk-dalduk', unitName: 'Bidang Pengendalian Penduduk, Penyuluhan dan Penggerakan', cluster: 'DINKES', groupKind: 'structural', jabatan: 'Kepala Bidang Pengendalian Penduduk, Penyuluhan dan Penggerakan', kelasJabatan: 11, b: 1, k: 1 },
  { key: 'dalduk-jf-1', unitId: 'dk-dalduk', unitName: 'Bidang Pengendalian Penduduk, Penyuluhan dan Penggerakan', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Penata Kependudukan dan Keluarga Berencana Ahli Pertama', kelasJabatan: 8, b: 0, k: 1 },
  { key: 'dalduk-jf-2', unitId: 'dk-dalduk', unitName: 'Bidang Pengendalian Penduduk, Penyuluhan dan Penggerakan', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Penata Kependudukan dan Keluarga Berencana Ahli Muda', kelasJabatan: 9, b: 1, k: 2 },
  { key: 'dalduk-jf-3', unitId: 'dk-dalduk', unitName: 'Bidang Pengendalian Penduduk, Penyuluhan dan Penggerakan', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Statistisi Ahli Pertama', kelasJabatan: 8, b: 0, k: 1 },
  { key: 'dalduk-jf-4', unitId: 'dk-dalduk', unitName: 'Bidang Pengendalian Penduduk, Penyuluhan dan Penggerakan', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Statistisi Ahli Muda', kelasJabatan: 9, b: 0, k: 1 },
  { key: 'dalduk-jp-1', unitId: 'dk-dalduk', unitName: 'Bidang Pengendalian Penduduk, Penyuluhan dan Penggerakan', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Pengelola Layanan Operasional', kelasJabatan: 6, b: 1, k: 1 },
  { key: 'dalduk-jp-2', unitId: 'dk-dalduk', unitName: 'Bidang Pengendalian Penduduk, Penyuluhan dan Penggerakan', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Operator Layanan Operasional', kelasJabatan: 5, b: 4, k: 4 },
  { key: 'dalduk-jp-3', unitId: 'dk-dalduk', unitName: 'Bidang Pengendalian Penduduk, Penyuluhan dan Penggerakan', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Pengadministrasi Perkantoran', kelasJabatan: 5, b: 1, k: 1 },

  // === Bidang KB, Ketahanan dan Kesejahteraan (KL 11 + 4 JF + 5 Pelaksana) ===
  { key: 'kb-head', unitId: 'dk-kb', unitName: 'Bidang KB, Ketahanan dan Kesejahteraan', cluster: 'DINKES', groupKind: 'structural', jabatan: 'Kepala Bidang Keluarga Berencana, Ketahanan dan Kesejahteraan', kelasJabatan: 11, b: 1, k: 1 },
  { key: 'kb-jf-1', unitId: 'dk-kb', unitName: 'Bidang KB, Ketahanan dan Kesejahteraan', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Analis Kebijakan Ahli Pertama', kelasJabatan: 8, b: 0, k: 2 },
  { key: 'kb-jf-2', unitId: 'dk-kb', unitName: 'Bidang KB, Ketahanan dan Kesejahteraan', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Analis Kebijakan Ahli Muda', kelasJabatan: 10, b: 0, k: 1 },
  { key: 'kb-jf-3', unitId: 'dk-kb', unitName: 'Bidang KB, Ketahanan dan Kesejahteraan', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Penata Kependudukan dan Keluarga Berencana Ahli Pertama', kelasJabatan: 8, b: 0, k: 1 },
  { key: 'kb-jf-4', unitId: 'dk-kb', unitName: 'Bidang KB, Ketahanan dan Kesejahteraan', cluster: 'DINKES', groupKind: 'jf', jabatan: 'JF Penata Kependudukan dan Keluarga Berencana Ahli Muda', kelasJabatan: 9, b: 0, k: 1 },
  { key: 'kb-jp-1', unitId: 'dk-kb', unitName: 'Bidang KB, Ketahanan dan Kesejahteraan', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Penelaah Teknis Kebijakan', kelasJabatan: 7, b: 1, k: 3 },
  { key: 'kb-jp-2', unitId: 'dk-kb', unitName: 'Bidang KB, Ketahanan dan Kesejahteraan', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Penata Layanan Operasional', kelasJabatan: 7, b: 8, k: 8 },
  { key: 'kb-jp-3', unitId: 'dk-kb', unitName: 'Bidang KB, Ketahanan dan Kesejahteraan', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Pengelola Layanan Operasional', kelasJabatan: 6, b: 1, k: 1 },
  { key: 'kb-jp-4', unitId: 'dk-kb', unitName: 'Bidang KB, Ketahanan dan Kesejahteraan', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Operator Layanan Operasional', kelasJabatan: 5, b: 3, k: 3 },
  { key: 'kb-jp-5', unitId: 'dk-kb', unitName: 'Bidang KB, Ketahanan dan Kesejahteraan', cluster: 'DINKES', groupKind: 'pelaksana', jabatan: 'Pengadministrasi Perkantoran', kelasJabatan: 5, b: 2, k: 2 },
];

export const OFFICIAL_PETA_LABKESDA_ROWS: OfficialPetaRowSpec[] = [
  { key: 'lab-head', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'structural', jabatan: 'Kepala UPTD Labkesda', kelasJabatan: 9, b: 1, k: 1 },
  { key: 'lab-tu', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'structural', jabatan: 'Kepala Sub Bagian Tata Usaha', kelasJabatan: 8, b: 1, k: 1 },
  // 17 Kelompok Jabatan Fungsional
  { key: 'lab-jf-1', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Dokter Patologi Anatomi Pertama', kelasJabatan: 9, b: 0, k: 1 },
  { key: 'lab-jf-2', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Dokter Ahli Pertama', kelasJabatan: 9, b: 0, k: 1 },
  { key: 'lab-jf-3', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Epidemiolog Kesehatan Ahli Pertama', kelasJabatan: 8, b: 0, k: 1 },
  { key: 'lab-jf-4', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Entomolog Kesehatan Ahli Pertama', kelasJabatan: 8, b: 0, k: 1 },
  { key: 'lab-jf-5', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Administrator Kesehatan Ahli Pertama', kelasJabatan: 8, b: 0, k: 1 },
  { key: 'lab-jf-6', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Administrator Kesehatan Ahli Muda', kelasJabatan: 9, b: 0, k: 1 },
  { key: 'lab-jf-7', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Tenaga Sanitarian Terampil', kelasJabatan: 6, b: 0, k: 1 },
  { key: 'lab-jf-8', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Tenaga Sanitarian Mahir', kelasJabatan: 7, b: 1, k: 1 },
  { key: 'lab-jf-9', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Tenaga Sanitarian Penyelia', kelasJabatan: 8, b: 0, k: 1 },
  { key: 'lab-jf-10', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Tenaga Sanitarian Ahli Pertama', kelasJabatan: 8, b: 0, k: 1 },
  { key: 'lab-jf-11', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Teknisi Elektromedis Penyelia', kelasJabatan: 8, b: 0, k: 2 },
  { key: 'lab-jf-12', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Teknisi Elektromedis Ahli Pertama', kelasJabatan: 8, b: 0, k: 1 },
  { key: 'lab-jf-13', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Teknisi Elektromedis Ahli Muda', kelasJabatan: 9, b: 0, k: 1 },
  { key: 'lab-jf-14', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Pranata Laboratorium Kesehatan Terampil', kelasJabatan: 6, b: 1, k: 1 },
  { key: 'lab-jf-15', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Pranata Laboratorium Kesehatan Mahir', kelasJabatan: 7, b: 0, k: 1 },
  { key: 'lab-jf-16', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Pranata Laboratorium Kesehatan Penyelia', kelasJabatan: 8, b: 1, k: 1 },
  { key: 'lab-jf-17', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'jf', jabatan: 'JF Pranata Laboratorium Kesehatan Ahli Pertama', kelasJabatan: 8, b: 0, k: 1 },
  // 2 Jabatan Pelaksana
  { key: 'lab-jp-1', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'pelaksana', jabatan: 'Penelaah Teknis Kebijakan', kelasJabatan: 7, b: 1, k: 1 },
  { key: 'lab-jp-2', unitId: 'uptd-labkesda', unitName: 'UPTD Labkesda Kabupaten Kupang', cluster: 'LABKESDA', groupKind: 'pelaksana', jabatan: 'Operator Layanan Operasional', kelasJabatan: 5, b: 4, k: 4 },
];

export const ALL_OFFICIAL_PETA_ROWS: OfficialPetaRowSpec[] = [
  ...OFFICIAL_PETA_DINKES_ROWS,
  ...OFFICIAL_PETA_LABKESDA_ROWS,
];

function normTitle(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^\s*(?:jabatan\s+fungsional|jf\.?)\s+/i, '')
    .replace(/\bprilaku\b/g, 'perilaku')
    .replace(/\s+/g, ' ')
    .trim();
}

export function officialSpecToComputedRow(spec: OfficialPetaRowSpec): ComputedAbkRow {
  const selisih = spec.b - spec.k;
  return {
    id: `official-${spec.key}`,
    unitId: spec.unitId,
    unitName: spec.unitName,
    cluster: spec.cluster,
    jabatan: spec.jabatan,
    kelasJabatan: spec.kelasJabatan,
    standarAbk: spec.k,
    kuotaKemenkes: 0,
    usulanFormasi: computeUsulanFormasi(selisih, 0),
    eksistingAktif: spec.b,
    jumlahTubel: 0,
    selisih,
    fillRate: spec.k > 0 ? Math.round((spec.b / spec.k) * 100) : 100,
    akanPensiun1Tahun: 0,
    statusAbk: selisih < 0 ? 'Kurang' : selisih > 0 ? 'Surplus' : 'Ideal',
    occupants: [],
    tubelOccupants: [],
  };
}

/**
 * Menggabungkan baris live dari abkPositions dengan baseline resmi Lampiran II
 * agar seluruh nama jabatan + Kelas Jabatan (KL) selalu tampil lengkap di bagan,
 * sementara perubahan live KL/B/K dari tabel atau impor Excel tetap menjadi prioritas utama.
 */
export function mergeLiveWithOfficialPetaRows(
  liveRows: ComputedAbkRow[],
  specs: OfficialPetaRowSpec[]
): ComputedAbkRow[] {
  const merged: ComputedAbkRow[] = [...liveRows];
  const existingKeys = new Set(
    liveRows.map((r) => `${r.unitId}|${normTitle(r.jabatan)}`)
  );
  const existingNameUnitKeys = new Set(
    liveRows.map((r) => `${r.unitName.toLowerCase()}|${normTitle(r.jabatan)}`)
  );

  for (const spec of specs) {
    const k1 = `${spec.unitId}|${normTitle(spec.jabatan)}`;
    const k2 = `${spec.unitName.toLowerCase()}|${normTitle(spec.jabatan)}`;
    if (existingKeys.has(k1) || existingNameUnitKeys.has(k2)) {
      continue;
    }
    merged.push(officialSpecToComputedRow(spec));
  }
  return merged;
}

export function officialSpecsToAbkPositions(specs: OfficialPetaRowSpec[]): AbkPosition[] {
  return specs.map((spec) => {
    const selisih = spec.b - spec.k;
    return {
      id: `official-${spec.key}`,
      unitId: spec.unitId,
      unitName: spec.unitName,
      cluster: spec.cluster,
      jabatan: spec.jabatan,
      kelasJabatan: spec.kelasJabatan,
      standarAbk: spec.k,
      kuotaKemenkes: 0,
      usulanFormasi: computeUsulanFormasi(selisih, 0),
    };
  });
}

/**
 * Menanamkan seluruh formasi resmi Lampiran II (Dinkes Induk & UPTD Labkesda) ke daftar
 * abkPositions (Tabel Rekap Formasi & Renbut + Bagan Visual) tanpa menghapus atau
 * menimpa perubahan pengguna maupun data 26 Puskesmas.
 */
export function ensureOfficialPetaPositions(existing: AbkPosition[]): AbkPosition[] {
  const corrected = existing.map((p) => {
    if (p.id === 'abk-dk-0' && p.kelasJabatan === 12) {
      return { ...p, jabatan: 'Kepala Dinas Kesehatan', kelasJabatan: 14 };
    }
    if (p.id === 'abk-lab-0' && p.kelasJabatan === 10) {
      return { ...p, kelasJabatan: 9 };
    }
    if (p.id === 'abk-dk-7' && p.kelasJabatan === 9 && /perencana/i.test(p.jabatan)) {
      return { ...p, kelasJabatan: 10 };
    }
    return p;
  });

  const keys = new Set(corrected.map((r) => `${r.unitId}|${normTitle(r.jabatan)}`));
  const nameUnitKeys = new Set(
    corrected.map((r) => `${r.unitName.toLowerCase()}|${normTitle(r.jabatan)}`)
  );
  const idSet = new Set(corrected.map((r) => r.id));

  const missingSpecs = ALL_OFFICIAL_PETA_ROWS.filter((spec) => {
    const k1 = `${spec.unitId}|${normTitle(spec.jabatan)}`;
    const k2 = `${spec.unitName.toLowerCase()}|${normTitle(spec.jabatan)}`;
    const id = `official-${spec.key}`;
    return !idSet.has(id) && !keys.has(k1) && !nameUnitKeys.has(k2);
  });

  const withDinkesLab =
    missingSpecs.length === 0
      ? corrected
      : [...corrected, ...officialSpecsToAbkPositions(missingSpecs)];
  return ensureOfficialPuskesmasPositions(withDinkesLab);
}
