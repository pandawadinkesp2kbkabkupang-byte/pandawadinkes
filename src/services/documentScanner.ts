import { DocumentCategory, DocumentScanResult, Employee } from '../types';
import { reconcileScanResultWithEmployee } from '../utils/driveEcosystem';

export interface ScanDocumentPayload {
  fileBase64: string;
  mimeType: string;
  fileName: string;
  kategoriHint: DocumentCategory;
  employee: Employee;
}

export async function scanDocumentWithAI(
  payload: ScanDocumentPayload
): Promise<DocumentScanResult> {
  const response = await fetch('/api/scan-document', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'PANDAWA',
    },
    body: JSON.stringify({
      fileBase64: payload.fileBase64,
      mimeType: payload.mimeType,
      fileName: payload.fileName,
      kategoriHint: payload.kategoriHint,
      employeeContext: {
        nama: payload.employee.nama,
        nip: payload.employee.nip,
        tanggalLahir: payload.employee.tanggalLahir,
        jenisKelamin: payload.employee.jenisKelamin,
        golRuang: payload.employee.golRuang,
        pangkat: payload.employee.pangkat,
        jabatan: payload.employee.jabatan,
        pendidikan: payload.employee.pendidikan,
        jurusan: payload.employee.jurusan,
        tempatBertugas: payload.employee.tempatBertugas,
        statusKepegawaian: payload.employee.statusKepegawaian,
        tmtCpns: payload.employee.tmtCpns,
        tmtKgbTerakhir: payload.employee.tmtKgbTerakhir,
        tmtPangkatTerakhir: payload.employee.tmtPangkatTerakhir,
        gajiPokok: payload.employee.gajiPokok,
        strBerlakuSampai: payload.employee.strBerlakuSampai,
        kontrakBerakhir: payload.employee.kontrakBerakhir,
        tubelMulai: payload.employee.tubelMulai,
        tubelSelesai: payload.employee.tubelSelesai,
      },
    }),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<DocumentScanResult> & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(
      data.error || `Gagal memindai berkas (status ${response.status}).`
    );
  }

  const raw: DocumentScanResult = {
    jenisDokumen: String(data.jenisDokumen || 'Dokumen Kepegawaian'),
    kategoriTerdeteksi: (data.kategoriTerdeteksi || payload.kategoriHint || 'Lainnya') as DocumentCategory,
    nomorSurat: String(data.nomorSurat || '-'),
    tanggalSurat: String(data.tanggalSurat || ''),
    tmtBerlaku: String(data.tmtBerlaku || ''),
    periodeBerakhir: String(data.periodeBerakhir || ''),
    namaTertera: String(data.namaTertera || '-'),
    nipTertera: String(data.nipTertera || '-'),
    tanggalLahirTertera: String(data.tanggalLahirTertera || ''),
    jenisKelaminTertera:
      data.jenisKelaminTertera === 'L' || data.jenisKelaminTertera === 'P'
        ? data.jenisKelaminTertera
        : '',
    statusKepegawaianTertera:
      data.statusKepegawaianTertera === 'PNS' ||
      data.statusKepegawaianTertera === 'CPNS' ||
      data.statusKepegawaianTertera === 'PPPK' ||
      data.statusKepegawaianTertera === 'Non-ASN'
        ? data.statusKepegawaianTertera
        : '',
    golonganTertera: String(data.golonganTertera || ''),
    pangkatTertera: String(data.pangkatTertera || ''),
    jabatanTertera: String(data.jabatanTertera || ''),
    unitKerjaTertera: String(data.unitKerjaTertera || ''),
    pendidikanTertera: String(data.pendidikanTertera || ''),
    jurusanTertera: String(data.jurusanTertera || ''),
    mkgTertera: String(data.mkgTertera || ''),
    pejabatPenandatangan: String(data.pejabatPenandatangan || ''),
    gajiLamaTertera: Number(data.gajiLamaTertera) || 0,
    gajiBaruTertera: Number(data.gajiBaruTertera) || 0,
    menuTerkait: Array.isArray(data.menuTerkait)
      ? data.menuTerkait.map((x) => String(x)).slice(0, 6)
      : [],
    ringkasanValidator: String(data.ringkasanValidator || 'Dokumen berhasil dipindai.'),
    statusKecocokan: (data.statusKecocokan || 'Perlu Verifikasi') as DocumentScanResult['statusKecocokan'],
    catatanKecocokan: String(data.catatanKecocokan || ''),
    poinValidasi: Array.isArray(data.poinValidasi)
      ? data.poinValidasi.map((x) => String(x)).slice(0, 8)
      : [],
    saranPembaruan: data.saranPembaruan,
    scannedAt: String(data.scannedAt || new Date().toISOString()),
  };

  return reconcileScanResultWithEmployee(payload.employee, raw, payload.fileName);
}
