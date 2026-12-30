import { Employee } from '../types';
import { calculateDataCompleteness, daysBetweenIso, parseIsoDate } from './calculations';

export type AnomalySeverity = 'Tinggi' | 'Sedang' | 'Rendah';

export type AnomalyCode =
  | 'DUPLIKAT_NIP'
  | 'FORMAT_NIP'
  | 'UNIT_TIDAK_RESMI'
  | 'TANGGAL_TIDAK_WAJAR'
  | 'STR_KOSONG_NAKES'
  | 'KONTRAK_PPPK_KOSONG'
  | 'DATA_BELUM_LENGKAP';

export interface DataAnomaly {
  id: string;
  employeeId: string;
  nama: string;
  nip: string;
  unit: string;
  code: AnomalyCode;
  label: string;
  severity: AnomalySeverity;
  detail: string;
}

export interface DataAuditSummary {
  totalEmployees: number;
  healthScore: number; // 0-100
  cleanEmployees: number;
  affectedEmployees: number;
  countsBySeverity: Record<AnomalySeverity, number>;
  countsByCode: Record<AnomalyCode, number>;
  anomalies: DataAnomaly[];
}

const NAKES_KEYWORDS = [
  'dokter',
  'perawat',
  'bidan',
  'apoteker',
  'tenaga teknis kefarmasian',
  'nutrisionis',
  'sanitasi',
  'sanitarian',
  'epidemiolog',
  'pranata laboratorium kesehatan',
  'analis kesehatan',
  'terapis gigi',
  'perekam medis',
  'elektromedis',
  'radiografer',
  'fisioterapis',
  'entomolog',
  'penyuluh kesehatan',
  'tenaga promosi kesehatan',
  'administrator kesehatan',
];

export function isLikelyNakesRole(jabatan: string): boolean {
  const lower = (jabatan || '').trim().toLowerCase();
  if (
    lower.startsWith('kepala dinas') ||
    lower.startsWith('kepala bidang') ||
    lower.startsWith('sekretaris') ||
    lower.startsWith('kepala sub') ||
    lower.startsWith('kepala seksi') ||
    lower.startsWith('kasubag')
  ) {
    return false;
  }
  return NAKES_KEYWORDS.some((kw) => lower.includes(kw));
}

export function auditEmployeeData(
  employees: Employee[],
  officialUnitNames: readonly string[],
  cutOffDate: string
): DataAuditSummary {
  const countsBySeverity: Record<AnomalySeverity, number> = {
    Tinggi: 0,
    Sedang: 0,
    Rendah: 0,
  };
  const countsByCode: Record<AnomalyCode, number> = {
    DUPLIKAT_NIP: 0,
    FORMAT_NIP: 0,
    UNIT_TIDAK_RESMI: 0,
    TANGGAL_TIDAK_WAJAR: 0,
    STR_KOSONG_NAKES: 0,
    KONTRAK_PPPK_KOSONG: 0,
    DATA_BELUM_LENGKAP: 0,
  };

  if (employees.length === 0) {
    return {
      totalEmployees: 0,
      healthScore: 100,
      cleanEmployees: 0,
      affectedEmployees: 0,
      countsBySeverity,
      countsByCode,
      anomalies: [],
    };
  }

  const officialSet = new Set(officialUnitNames.map((n) => n.trim().toLowerCase()));
  const nipCounts = new Map<string, number>();

  for (const emp of employees) {
    const cleanNip = (emp.nip || '').replace(/\s+/g, '');
    if (cleanNip && cleanNip !== '-') {
      nipCounts.set(cleanNip, (nipCounts.get(cleanNip) || 0) + 1);
    }
  }

  const anomalies: DataAnomaly[] = [];
  const affectedIds = new Set<string>();
  const cutOffYear = parseIsoDate(cutOffDate)?.getUTCFullYear() ?? new Date().getUTCFullYear();

  const pushAnomaly = (
    emp: Employee,
    code: AnomalyCode,
    label: string,
    severity: AnomalySeverity,
    detail: string
  ) => {
    anomalies.push({
      id: `${code}-${emp.id}`,
      employeeId: emp.id,
      nama: emp.nama,
      nip: emp.nip || '-',
      unit: emp.tempatBertugas || '-',
      code,
      label,
      severity,
      detail,
    });
    countsBySeverity[severity]++;
    countsByCode[code]++;
    affectedIds.add(emp.id);
  };

  for (const emp of employees) {
    const cleanNip = (emp.nip || '').replace(/\s+/g, '');

    // 1. Duplicate NIP
    if (cleanNip && cleanNip !== '-' && (nipCounts.get(cleanNip) || 0) > 1) {
      pushAnomaly(
        emp,
        'DUPLIKAT_NIP',
        'NIP / Kode Ganda',
        'Tinggi',
        `NIP ${cleanNip} terdeteksi ${nipCounts.get(cleanNip)} kali dalam pangkalan data.`
      );
    }

    // 2. ASN NIP format check (18 numeric digits)
    if (emp.statusKepegawaian !== 'Non-ASN') {
      if (!/^\d{18}$/.test(cleanNip)) {
        pushAnomaly(
          emp,
          'FORMAT_NIP',
          'Format NIP Tidak Standar',
          'Tinggi',
          `Pegawai ${emp.statusKepegawaian} wajib menggunakan 18 digit angka NIP/NIPPPK (tercatat: "${emp.nip || '-'}").`
        );
      }
    }

    // 3. Official 36-unit validation
    const unitKey = (emp.tempatBertugas || '').trim().toLowerCase();
    if (!unitKey || !officialSet.has(unitKey)) {
      pushAnomaly(
        emp,
        'UNIT_TIDAK_RESMI',
        'Unit Kerja Di Luar 36 Unit Resmi',
        'Tinggi',
        `Unit "${emp.tempatBertugas || '(kosong)'}" tidak cocok dengan daftar 36 unit resmi sehingga berisiko tidak terhitung di ABK.`
      );
    }

    // 4. Date consistency (birth date, age bounds, TMT >= birth + 17y)
    const dob = parseIsoDate(emp.tanggalLahir);
    if (!dob) {
      pushAnomaly(
        emp,
        'TANGGAL_TIDAK_WAJAR',
        'Tanggal Lahir Tidak Valid',
        'Sedang',
        'Tanggal lahir kosong atau format tidak terbaca sehingga proyeksi BUP tidak dapat dihitung.'
      );
    } else {
      const age = cutOffYear - dob.getUTCFullYear();
      if (age < 17 || age > 65) {
        pushAnomaly(
          emp,
          'TANGGAL_TIDAK_WAJAR',
          'Usia Di Luar Batas Wajar',
          'Sedang',
          `Usia pegawai terhadap Cut-Off adalah ${age} tahun (${emp.tanggalLahir}). Harap verifikasi ulang.`
        );
      }
      if (emp.tmtCpns) {
        const diffDays = daysBetweenIso(emp.tanggalLahir, emp.tmtCpns);
        if (diffDays < 365 * 17) {
          pushAnomaly(
            emp,
            'TANGGAL_TIDAK_WAJAR',
            'TMT Pengangkatan Tidak Konsisten',
            'Sedang',
            `TMT (${emp.tmtCpns}) terlalu dekat atau lebih awal dari tanggal lahir (${emp.tanggalLahir}).`
          );
        }
      }
    }

    // 5. Missing STR for likely Nakes
    if (isLikelyNakesRole(emp.jabatan) && (!emp.strBerlakuSampai || !emp.strBerlakuSampai.trim())) {
      pushAnomaly(
        emp,
        'STR_KOSONG_NAKES',
        'STR Tenaga Kesehatan Kosong',
        'Sedang',
        `Jabatan "${emp.jabatan}" terdeteksi rumpun kesehatan namun tanggal berlaku STR belum tercatat.`
      );
    }

    // 6. Missing contract end date for PPPK
    if (emp.statusKepegawaian === 'PPPK' && (!emp.kontrakBerakhir || !emp.kontrakBerakhir.trim())) {
      pushAnomaly(
        emp,
        'KONTRAK_PPPK_KOSONG',
        'Akhir Kontrak PPPK Kosong',
        'Sedang',
        'Pegawai PPPK belum memiliki tanggal berakhir kontrak sehingga tidak masuk Radar Peringatan Dini.'
      );
    }

    // 7. Data completeness check
    const completeness = calculateDataCompleteness(emp);
    if (completeness < 100) {
      pushAnomaly(
        emp,
        'DATA_BELUM_LENGKAP',
        'Atribut Profil Belum Lengkap',
        'Rendah',
        `Kelengkapan 11 atribut pokok saat ini ${completeness}%. Lengkapi kolom kosong di Master Pegawai.`
      );
    }
  }

  // Sort Tinggi -> Sedang -> Rendah
  const weight: Record<AnomalySeverity, number> = { Tinggi: 0, Sedang: 1, Rendah: 2 };
  anomalies.sort((a, b) => weight[a.severity] - weight[b.severity] || a.nama.localeCompare(b.nama, 'id'));

  // Weighted health score: start from 100, penalize severity scaled by total employees
  const penalty =
    (countsBySeverity.Tinggi * 12 + countsBySeverity.Sedang * 4 + countsBySeverity.Rendah * 1) /
    Math.max(1, employees.length);
  const healthScore = Math.max(0, Math.min(100, Math.round((100 - penalty) * 10) / 10));

  return {
    totalEmployees: employees.length,
    healthScore,
    cleanEmployees: employees.length - affectedIds.size,
    affectedEmployees: affectedIds.size,
    countsBySeverity,
    countsByCode,
    anomalies,
  };
}
