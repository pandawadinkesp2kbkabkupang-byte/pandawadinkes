import React, { useMemo, useState } from 'react';
import { CheckCircle2, Printer, Send, Wallet } from 'lucide-react';
import { AppSettings, Employee, KgbSyncRecord } from '../../types';
import {
  calculateKgbSalary,
  daysBetweenIso,
  formatCurrencyIdr,
  formatIndoDate,
  getNextKgbDate,
} from '../../utils/calculations';
import { PrintDocumentModal } from '../modals/PrintDocumentModal';

interface KeuanganViewProps {
  employees: Employee[];
  kgbRecords: KgbSyncRecord[];
  settings: AppSettings;
  cutOffDate: string;
  onSyncKgbStatus: (emp: Employee, nextTmt: string, newSalary: number, status: KgbSyncRecord['status']) => void;
}

export const KeuanganView: React.FC<KeuanganViewProps> = ({
  employees,
  kgbRecords,
  settings,
  cutOffDate,
  onSyncKgbStatus,
}) => {
  const [filterDays, setFilterDays] = useState<number>(180);
  const [printTarget, setPrintTarget] = useState<{ emp: Employee; tmt: string; newSalary: number; nomor: string } | null>(null);

  const candidates = useMemo(() => {
    return employees
      .filter((e) => e.statusKepegawaian !== 'Non-ASN')
      .map((emp) => {
        const nextTmt = getNextKgbDate(emp);
        const sisaHari = daysBetweenIso(cutOffDate, nextTmt);
        const newSalary = calculateKgbSalary(emp.golRuang, emp.gajiPokok);
        const delta = newSalary - emp.gajiPokok;
        const synced = kgbRecords.find((r) => r.employeeId === emp.id && r.tmtKgbBaru === nextTmt);
        return { emp, nextTmt, sisaHari, newSalary, delta, synced };
      })
      .filter((x) => x.nextTmt && (filterDays === 0 || x.sisaHari <= filterDays))
      .sort((a, b) => a.sisaHari - b.sisaHari);
  }, [employees, kgbRecords, cutOffDate, filterDays]);

  const totalBudgetImpact = useMemo(
    () => candidates.reduce((sum, c) => sum + c.delta, 0),
    [candidates]
  );

  return (
    <div className="space-y-5">
      {/* Finance Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">ASN Siap Penyesuaian KGB</span>
            <Wallet className="w-4 h-4 text-teal-700" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-2">{candidates.length}</p>
          <p className="text-xs text-slate-500 mt-1">Cut-Off {formatIndoDate(cutOffDate)}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Estimasi Kenaikan Belanja Gaji / Bln</p>
          <p className="text-2xl font-extrabold text-amber-700 font-mono tabular-nums mt-2">
            {formatCurrencyIdr(totalBudgetImpact)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Total selisih gaji baru dikurangi lama</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Nota KGB Diproses / Selesai</p>
          <p className="text-2xl font-extrabold text-teal-800 tabular-nums mt-2">{kgbRecords.length}</p>
          <p className="text-xs text-slate-500 mt-1">Terhubung langsung dengan Master Pegawai</p>
        </div>
      </section>

      {/* Main Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Rekonsiliasi KGB &amp; Nota Pengantar Keuangan</h3>
            <p className="text-xs text-slate-500">Perbandingan gaji pokok lama vs baru serta cetak nota resmi untuk bendahara gaji.</p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {[
              { label: '90 Hari', val: 90 },
              { label: '180 Hari', val: 180 },
              { label: '1 Tahun', val: 365 },
              { label: 'Semua', val: 0 },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => setFilterDays(opt.val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                  filterDays === opt.val ? 'bg-white text-teal-800 shadow-sm font-semibold' : 'text-slate-600'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 whitespace-nowrap">
                <th className="py-3 px-4 font-semibold">Pegawai &amp; Golongan</th>
                <th className="py-3 px-4 font-semibold">Unit Kerja</th>
                <th className="py-3 px-4 font-semibold">TMT KGB Baru</th>
                <th className="py-3 px-4 font-semibold text-right">Gaji Lama</th>
                <th className="py-3 px-4 font-semibold text-right">Gaji Baru</th>
                <th className="py-3 px-4 font-semibold text-right">Selisih</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {candidates.map(({ emp, nextTmt, sisaHari, newSalary, delta, synced }) => {
                const statusLabel = synced?.status || 'Siap Usul';
                const nomorNota = synced?.nomorNota || `822.3/${emp.no.toString().padStart(3, '0')}/UMPEG-DINKES/2026`;
                return (
                  <tr key={emp.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{emp.nama}</p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {emp.nip} · Gol. {emp.golRuang}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-[180px] truncate">{emp.tempatBertugas}</td>
                    <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                      {formatIndoDate(nextTmt)}
                      <span className={`block text-[11px] ${sisaHari < 0 ? 'text-red-700 font-semibold' : 'text-slate-500'}`}>
                        {sisaHari < 0 ? `Lewat ${Math.abs(sisaHari)} hr` : `${sisaHari} hr lagi`}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatCurrencyIdr(emp.gajiPokok)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-teal-800 whitespace-nowrap">
                      {formatCurrencyIdr(newSalary)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 whitespace-nowrap">
                      +{formatCurrencyIdr(delta)}
                    </td>
                    <td className="py-3 px-4 font-semibold whitespace-nowrap text-slate-800">{statusLabel}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      {!synced && (
                        <button
                          type="button"
                          onClick={() => onSyncKgbStatus(emp, nextTmt, newSalary, 'Diajukan Keuangan')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800"
                        >
                          <Send className="w-3 h-3" />
                          Ajukan
                        </button>
                      )}
                      {synced?.status === 'Diajukan Keuangan' && (
                        <button
                          type="button"
                          onClick={() => onSyncKgbStatus(emp, nextTmt, newSalary, 'Selesai Disesuaikan')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          Sahkan Gaji
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPrintTarget({ emp, tmt: nextTmt, newSalary, nomor: nomorNota })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Nota KGB
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {printTarget && (
        <PrintDocumentModal
          employee={printTarget.emp}
          docType="nota_kgb"
          settings={settings}
          extraMeta={{
            tmt: printTarget.tmt,
            gajiBaru: printTarget.newSalary,
            nomorSurat: printTarget.nomor,
          }}
          onClose={() => setPrintTarget(null)}
        />
      )}
    </div>
  );
};
