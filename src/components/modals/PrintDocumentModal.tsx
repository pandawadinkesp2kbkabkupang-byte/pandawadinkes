import React from 'react';
import { Printer, X } from 'lucide-react';
import { AppSettings, Employee } from '../../types';
import {
  calculateAgeYears,
  calculateKgbSalary,
  formatCurrencyIdr,
  formatIndoDate,
  getBupDate,
  getNextKgbDate,
} from '../../utils/calculations';
import { KupangCrestLogo } from '../common/BrandLogos';

export type PrintDocType = 'biodata' | 'sppt' | 'spmt' | 'nota_kgb';

interface PrintDocumentModalProps {
  employee: Employee;
  docType: PrintDocType;
  settings: AppSettings;
  extraMeta?: {
    unitTujuan?: string;
    nomorSurat?: string;
    tmt?: string;
    gajiBaru?: number;
  };
  onClose: () => void;
}

const DOC_TITLES: Record<PrintDocType, string> = {
  biodata: 'BIODATA KEPEGAWAIAN RESMI',
  sppt: 'SURAT PERINTAH PENUGASAN TUGAS (SPPT)',
  spmt: 'SURAT PERNYATAAN MELAKSANAKAN TUGAS (SPMT)',
  nota_kgb: 'NOTA PENGANTAR KENAIKAN GAJI BERKALA (KGB)',
};

export const PrintDocumentModal: React.FC<PrintDocumentModalProps> = ({
  employee,
  docType,
  settings,
  extraMeta,
  onClose,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const nextKgb = extraMeta?.tmt ?? getNextKgbDate(employee) ?? today;
  const newSalary =
    extraMeta?.gajiBaru ??
    calculateKgbSalary(employee.golRuang, employee.gajiPokok, {
      statusKepegawaian: employee.statusKepegawaian,
      tmtCpns: employee.tmtCpns,
      tmtKgbTerakhir: employee.tmtKgbTerakhir,
      nextTmtKgb: nextKgb,
    });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto">
        {/* Non-print toolbar */}
        <div className="no-print flex items-center justify-between px-6 py-3.5 bg-slate-50 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Pratinjau Dokumen Resmi</h3>
            <p className="text-xs text-slate-500">{DOC_TITLES[docType]} · Siap Cetak A4</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak / Simpan PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
              aria-label="Tutup pratinjau cetak"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Sheet */}
        <div className="print-surface p-8 sm:p-10 text-slate-900 text-sm leading-relaxed">
          {/* Kop Surat Resmi */}
          <div className="flex items-center gap-4 pb-4 border-b-4 border-double border-slate-900">
            <KupangCrestLogo className="w-16 h-16 shrink-0" />
            <div className="flex-1 text-center">
              <p className="text-xs font-semibold tracking-wider">PEMERINTAH KABUPATEN KUPANG</p>
              <p className="text-base font-extrabold leading-tight mt-0.5 uppercase">
                {settings.namaInstansi}
              </p>
              <p className="text-[11px] text-slate-600 mt-1">{settings.alamatInstansi}</p>
            </div>
            <div className="w-12 shrink-0 hidden sm:block" />
          </div>

          <div className="text-center my-6">
            <h4 className="text-base font-bold underline underline-offset-4">
              {DOC_TITLES[docType]}
            </h4>
            <p className="text-xs font-mono mt-1 text-slate-700">
              Nomor: {extraMeta?.nomorSurat || `800/PANDAWA-${docType.toUpperCase()}/2026`}
            </p>
          </div>

          {/* Document body */}
          {docType === 'biodata' && (
            <div className="space-y-4">
              <table className="w-full text-sm border-collapse">
                <tbody>
                  {[
                    ['Nama Lengkap', employee.nama],
                    ['NIP / NIPPPK', employee.nip],
                    ['NIK', employee.nik || '-'],
                    ['NPWP', employee.npwp || '-'],
                    [
                      'Tanggal Lahir / Umur',
                      `${formatIndoDate(employee.tanggalLahir)}${
                        calculateAgeYears(employee.tanggalLahir) !== null
                          ? ` (${calculateAgeYears(employee.tanggalLahir)} Tahun)`
                          : ''
                      }`,
                    ],
                    ['Jenis Kelamin', employee.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'],
                    ['Status Kepegawaian', employee.statusKepegawaian],
                    ['Pangkat / Gol. Ruang', `${employee.pangkat} (${employee.golRuang})`],
                    ['Jabatan', employee.jabatan],
                    ['SK Gaji Berkala Terakhir', formatIndoDate(employee.tmtKgbTerakhir)],
                    ['Pendidikan / Jurusan', `${employee.pendidikan} — ${employee.jurusan}`],
                    ['TMT CPNS / PPPK', formatIndoDate(employee.tmtCpns)],
                    ['Tempat Bertugas', employee.tempatBertugas],
                    ['Tugas Belajar', employee.tubelMulai ? `${formatIndoDate(employee.tubelMulai)} s.d. ${formatIndoDate(employee.tubelSelesai)}` : '-'],
                    ['SPPT (Asal & Tanggal)', employee.spptAsal ? `${employee.spptAsal} (${formatIndoDate(employee.spptTanggal)})` : '-'],
                    ['Proyeksi Pensiun BUP', `${formatIndoDate(getBupDate(employee))} (Usia ${employee.bupAge} tahun)`],
                    ['Keterangan', employee.keterangan || '-'],
                  ].map(([label, val]) => (
                    <tr key={label} className="border-b border-slate-200">
                      <td className="py-2 pr-4 font-medium text-slate-600 w-52">{label}</td>
                      <td className="py-2 px-2 w-4">:</td>
                      <td className="py-2 font-semibold text-slate-900">{val}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {docType === 'sppt' && (
            <div className="space-y-4">
              <p>
                Yang bertanda tangan di bawah ini, Kepala {settings.namaInstansi}, dengan ini menugaskan kepada:
              </p>
              <table className="w-full text-sm ml-4">
                <tbody>
                  <tr><td className="py-1 w-44">Nama</td><td className="w-4">:</td><td className="font-bold">{employee.nama}</td></tr>
                  <tr><td className="py-1">NIP</td><td>:</td><td className="font-mono">{employee.nip}</td></tr>
                  <tr><td className="py-1">Pangkat / Gol. Ruang</td><td>:</td><td>{employee.pangkat} ({employee.golRuang})</td></tr>
                  <tr><td className="py-1">Jabatan</td><td>:</td><td>{employee.jabatan}</td></tr>
                  <tr><td className="py-1">Unit Asal</td><td>:</td><td>{employee.spptAsal || employee.tempatBertugas}</td></tr>
                </tbody>
              </table>
              <p>
                Terhitung mulai tanggal <strong>{formatIndoDate(extraMeta?.tmt || employee.spptTanggal || today)}</strong>,
                ditugaskan sementara (SPPT) untuk memperkuat pelayanan kesehatan pada unit kerja{' '}
                <strong>{extraMeta?.unitTujuan || employee.tempatBertugas}</strong> hingga terbitnya penetapan lebih lanjut.
              </p>
              <p>
                Demikian surat perintah penugasan tugas ini diterbitkan untuk dilaksanakan dengan penuh tanggung jawab.
              </p>
            </div>
          )}

          {docType === 'spmt' && (
            <div className="space-y-4">
              <p>Yang bertanda tangan di bawah ini menerangkan bahwa pegawai:</p>
              <table className="w-full text-sm ml-4">
                <tbody>
                  <tr><td className="py-1 w-44">Nama</td><td className="w-4">:</td><td className="font-bold">{employee.nama}</td></tr>
                  <tr><td className="py-1">NIP</td><td>:</td><td className="font-mono">{employee.nip}</td></tr>
                  <tr><td className="py-1">Pangkat / Gol. Ruang</td><td>:</td><td>{employee.pangkat} ({employee.golRuang})</td></tr>
                  <tr><td className="py-1">Jabatan</td><td>:</td><td>{employee.jabatan}</td></tr>
                  <tr><td className="py-1">Unit Penempatan</td><td>:</td><td className="font-semibold">{employee.tempatBertugas}</td></tr>
                </tbody>
              </table>
              <p>
                Berdasarkan Surat Keputusan pengangkatan/mutasi terakhir, yang bersangkutan telah secara nyata melaksanakan tugas
                terhitung mulai tanggal <strong>{formatIndoDate(extraMeta?.tmt || employee.tmtCpns)}</strong> pada{' '}
                <strong>{employee.tempatBertugas}</strong>, Kabupaten Kupang.
              </p>
            </div>
          )}

          {docType === 'nota_kgb' && (
            <div className="space-y-4">
              <p>
                Kepada Yth. Bendahara Gaji / Sub Bagian Keuangan<br />
                {settings.namaInstansi}
              </p>
              <p>
                Dengan hormat, bersama ini disampaikan usulan penyesuaian Kenaikan Gaji Berkala (KGB) periode 2 tahunan atas nama:
              </p>
              <table className="w-full text-sm border border-slate-300 border-collapse">
                <tbody>
                  <tr className="border-b border-slate-300">
                    <td className="p-2.5 bg-slate-50 font-medium w-48">Nama / NIP</td>
                    <td className="p-2.5"><strong>{employee.nama}</strong> · <span className="font-mono">{employee.nip}</span></td>
                  </tr>
                  <tr className="border-b border-slate-300">
                    <td className="p-2.5 bg-slate-50 font-medium">Pangkat / Golongan</td>
                    <td className="p-2.5">{employee.pangkat} ({employee.golRuang})</td>
                  </tr>
                  <tr className="border-b border-slate-300">
                    <td className="p-2.5 bg-slate-50 font-medium">Unit Kerja</td>
                    <td className="p-2.5">{employee.tempatBertugas}</td>
                  </tr>
                  <tr className="border-b border-slate-300">
                    <td className="p-2.5 bg-slate-50 font-medium">Gaji Pokok Lama</td>
                    <td className="p-2.5 font-mono tabular-nums">{formatCurrencyIdr(employee.gajiPokok)}</td>
                  </tr>
                  <tr className="border-b border-slate-300">
                    <td className="p-2.5 bg-slate-50 font-medium">Gaji Pokok Baru</td>
                    <td className="p-2.5 font-mono font-bold text-teal-800 tabular-nums">{formatCurrencyIdr(newSalary)}</td>
                  </tr>
                  <tr>
                    <td className="p-2.5 bg-slate-50 font-medium">TMT KGB Baru</td>
                    <td className="p-2.5 font-semibold">{formatIndoDate(nextKgb)}</td>
                  </tr>
                </tbody>
              </table>
              <p>
                Mohon dapat diproses pembaruan daftar pembayaran gaji sesuai ketentuan perundang-undangan yang berlaku.
              </p>
            </div>
          )}

          {/* Official Signature Block */}
          <div className="mt-12 grid grid-cols-2 gap-8 text-xs">
            <div>
              {docType === 'nota_kgb' && (
                <>
                  <p className="text-slate-600">Diterima Sub Bagian Keuangan,</p>
                  <p className="font-semibold mt-1">Bendahara Gaji</p>
                  <div className="h-16" />
                  <p className="font-bold underline">{settings.namaBendahara}</p>
                  <p className="font-mono text-slate-600">NIP. {settings.nipBendahara}</p>
                </>
              )}
            </div>
            <div className="text-left">
              <p className="text-slate-600">Oelamasi, {formatIndoDate(today)}</p>
              <p className="font-semibold mt-1">
                {docType === 'nota_kgb' ? 'Kasubag Umum dan Kepegawaian' : 'Kepala Dinas Kesehatan, P2KB'}
              </p>
              <div className="h-16" />
              <p className="font-bold underline">
                {docType === 'nota_kgb' ? settings.namaKasubag : settings.namaKadis}
              </p>
              <p className="font-mono text-slate-600">
                NIP. {docType === 'nota_kgb' ? settings.nipKasubag : settings.nipKadis}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
