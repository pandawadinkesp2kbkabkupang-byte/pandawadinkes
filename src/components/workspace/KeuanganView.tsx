import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, Paperclip, Printer, RotateCcw, Search, Send, Wallet } from 'lucide-react';
import { AppSettings, Employee, KgbSyncRecord, ServiceSubTab, WorkspaceSection } from '../../types';
import { calculateOfficialKgbDetail } from '../../data/salaryTables';
import {
  daysBetweenIso,
  formatCurrencyIdr,
  formatIndoDate,
  getEmployeeCluster,
  getNextKgbDate,
} from '../../utils/calculations';
import { getDocumentBadgeSummary } from '../../utils/driveEcosystem';
import { exportStyledExcelTable } from '../../utils/kopSurat';
import { VerifiedDocBadges } from '../common/VerifiedDocBadges';
import { PrintDocumentModal } from '../modals/PrintDocumentModal';
import { SupportingDocsModal } from '../modals/SupportingDocsModal';

interface KeuanganViewProps {
  employees: Employee[];
  kgbRecords: KgbSyncRecord[];
  settings: AppSettings;
  cutOffDate: string;
  assignedUnit?: string | null;
  initialSearch?: string;
  canOpenPegawai?: boolean;
  onNavigate?: (section: WorkspaceSection, subTab?: ServiceSubTab, searchQuery?: string) => void;
  onSyncKgbStatus: (emp: Employee, nextTmt: string, newSalary: number, status: KgbSyncRecord['status']) => void;
}

export const KeuanganView: React.FC<KeuanganViewProps> = ({
  employees,
  kgbRecords,
  settings,
  cutOffDate,
  assignedUnit = null,
  initialSearch = '',
  canOpenPegawai = false,
  onNavigate,
  onSyncKgbStatus,
}) => {
  const [filterDays, setFilterDays] = useState<number>(initialSearch ? 0 : 180);
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Siap Usul' | KgbSyncRecord['status']>('ALL');
  const [clusterFilter, setClusterFilter] = useState<'ALL' | 'DINKES' | 'UPTD'>('ALL');
  const [printTarget, setPrintTarget] = useState<{ emp: Employee; tmt: string; newSalary: number; nomor: string } | null>(null);
  const [docsInspectEmpId, setDocsInspectEmpId] = useState<string | null>(null);
  const [editedSalaries, setEditedSalaries] = useState<Record<string, number>>({});

  const docsInspectEmp = useMemo(
    () => (docsInspectEmpId ? employees.find((e) => e.id === docsInspectEmpId) || null : null),
    [employees, docsInspectEmpId]
  );
  const cutOffYear = cutOffDate.slice(0, 4) || String(new Date().getFullYear());

  const candidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees
      .filter((e) => e.statusKepegawaian !== 'Non-ASN')
      .filter((e) => {
        if (clusterFilter === 'DINKES') return getEmployeeCluster(e.tempatBertugas) === 'DINKES';
        if (clusterFilter === 'UPTD') return getEmployeeCluster(e.tempatBertugas) !== 'DINKES';
        return true;
      })
      .filter((e) => {
        if (!q) return true;
        return (
          e.nama.toLowerCase().includes(q) ||
          e.nip.toLowerCase().includes(q) ||
          e.jabatan.toLowerCase().includes(q) ||
          e.tempatBertugas.toLowerCase().includes(q)
        );
      })
      .map((emp) => {
        const nextTmt = getNextKgbDate(emp);
        const sisaHari = daysBetweenIso(cutOffDate, nextTmt);
        const kgbDetail = calculateOfficialKgbDetail({
          golRuang: emp.golRuang,
          currentSalary: emp.gajiPokok,
          statusKepegawaian: emp.statusKepegawaian,
          tmtCpns: emp.tmtCpns,
          tmtKgbTerakhir: emp.tmtKgbTerakhir,
          nextTmtKgb: nextTmt,
        });
        const synced = kgbRecords.find((r) => r.employeeId === emp.id && r.tmtKgbBaru === nextTmt);
        const rowKey = `${emp.id}|${nextTmt}`;
        const defaultSuggested =
          synced && synced.gajiBaru > 0 ? synced.gajiBaru : kgbDetail.gajiBaru;
        const hasManualOverride = Object.prototype.hasOwnProperty.call(editedSalaries, rowKey);
        const newSalary = hasManualOverride
          ? Math.max(0, Math.round(Number(editedSalaries[rowKey]) || 0))
          : defaultSuggested;
        const delta = newSalary - emp.gajiPokok;
        return {
          emp,
          rowKey,
          nextTmt,
          sisaHari,
          kgbDetail,
          officialSalary: kgbDetail.gajiBaru,
          hasManualOverride,
          newSalary,
          delta,
          synced,
        };
      })
      .filter((x) => {
        if (!x.nextTmt) return false;
        if (filterDays !== 0 && x.sisaHari > filterDays) return false;
        if (statusFilter !== 'ALL') {
          const curStatus = x.synced?.status || 'Siap Usul';
          if (curStatus !== statusFilter) return false;
        }
        return true;
      })
      .sort((a, b) => a.sisaHari - b.sisaHari);
  }, [employees, kgbRecords, cutOffDate, filterDays, statusFilter, search, clusterFilter, editedSalaries]);

  const totalBudgetImpact = useMemo(
    () => candidates.reduce((sum, c) => sum + c.delta, 0),
    [candidates]
  );

  const handleExportKgbCsv = () => {
    void exportStyledExcelTable({
      filename: `Rekonsiliasi_KGB_Keuangan_${cutOffDate}.xlsx`,
      sheetName: 'Rekonsiliasi KGB',
      docTitle: 'REKONSILIASI KENAIKAN GAJI BERKALA (KGB) KEUANGAN',
      docSubtitle: `Acuan PP 5/2024 & Perpres 11/2024 · Cut-off: ${cutOffDate} · Total: ${candidates.length} pegawai`,
      headers: ['Nama Pegawai', 'NIP', 'Jabatan', 'Golongan', 'Unit Kerja', 'TMT KGB Baru', 'MKG (Thn)', 'Acuan Regulasi', 'Sisa Hari', 'Gaji Lama', 'Gaji Baru', 'Selisih', 'Status'],
      colWidths: [28, 22, 26, 12, 28, 15, 11, 18, 11, 15, 15, 14, 16],
      rows: candidates.map(({ emp, nextTmt, kgbDetail, sisaHari, newSalary, delta, synced }) => [
        emp.nama,
        emp.nip,
        emp.jabatan,
        emp.golRuang,
        emp.tempatBertugas,
        nextTmt,
        kgbDetail.mkgBaru ?? kgbDetail.mkgTabel,
        kgbDetail.regulation,
        sisaHari,
        emp.gajiPokok,
        newSalary,
        delta,
        synced?.status || 'Siap Usul',
      ]),
    });
  };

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
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Rekonsiliasi KGB &amp; Nota Pengantar Keuangan</h3>
            <p className="text-xs text-slate-500">
              Gaji baru otomatis mengacu tabel resmi PP 5/2024 (PNS) &amp; Perpres 11/2024 (PPPK) sesuai MKG, dan dapat diubah manual sebelum cetak atau pengesahan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, NIP, unit..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-48 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
            {assignedUnit ? (
              <span className="inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-lg border border-teal-200 bg-teal-50 text-teal-900">
                {assignedUnit}
              </span>
            ) : (
              <select
                aria-label="Filter klaster keuangan"
                value={clusterFilter}
                onChange={(e) => setClusterFilter(e.target.value as 'ALL' | 'DINKES' | 'UPTD')}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
              >
                <option value="ALL">Semua Unit</option>
                <option value="DINKES">Dinkes Induk</option>
                <option value="UPTD">Labkesda &amp; Puskesmas</option>
              </select>
            )}
            <select
              aria-label="Filter status KGB"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'Siap Usul' | KgbSyncRecord['status'])}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
            >
              <option value="ALL">Semua Status</option>
              <option value="Siap Usul">Siap Usul</option>
              <option value="Diajukan Keuangan">Diajukan Keuangan</option>
              <option value="Selesai Disesuaikan">Selesai Disesuaikan</option>
            </select>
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
                  className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                    filterDays === opt.val ? 'bg-white text-teal-800 shadow-sm font-semibold' : 'text-slate-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleExportKgbCsv}
              disabled={candidates.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-700 text-teal-800 text-xs font-semibold hover:bg-teal-50 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor (.XLSX)
            </button>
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
              {candidates.map(({ emp, rowKey, nextTmt, sisaHari, kgbDetail, officialSalary, hasManualOverride, newSalary, delta, synced }) => {
                const statusLabel = synced?.status || 'Siap Usul';
                const nomorNota = synced?.nomorNota || `822.3/${emp.no.toString().padStart(3, '0')}/UMPEG-DINKES/${cutOffYear}`;
                return (
                  <tr key={emp.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 min-w-[220px]">
                      <p className="font-semibold text-slate-900">{emp.nama}</p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {emp.nip} · Gol. {emp.golRuang}
                      </p>
                      <p className="text-[11px] text-slate-600 truncate max-w-[230px]">{emp.jabatan}</p>
                      <VerifiedDocBadges
                        employee={emp}
                        maxItems={2}
                        onClickCategory={() => setDocsInspectEmpId(emp.id)}
                      />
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
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <input
                          type="number"
                          min={0}
                          step={100}
                          aria-label={`Gaji baru ${emp.nama}`}
                          value={newSalary}
                          onChange={(e) => {
                            const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                            setEditedSalaries((prev) => ({ ...prev, [rowKey]: val }));
                          }}
                          className={`w-32 px-2 py-1 text-right font-mono font-bold tabular-nums rounded-md border text-xs focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 ${
                            hasManualOverride
                              ? 'border-amber-400 bg-amber-50/70 text-amber-900'
                              : 'border-slate-300 bg-white text-teal-800'
                          }`}
                        />
                        {hasManualOverride && newSalary !== officialSalary && (
                          <button
                            type="button"
                            title={`Kembalikan ke tabel resmi (${formatCurrencyIdr(officialSalary)})`}
                            aria-label={`Reset gaji baru ${emp.nama}`}
                            onClick={() =>
                              setEditedSalaries((prev) => {
                                const copy = { ...prev };
                                delete copy[rowKey];
                                return copy;
                              })
                            }
                            className="p-1 rounded text-slate-400 hover:text-teal-800 hover:bg-teal-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                        MKG {kgbDetail.mkgBaru ?? kgbDetail.mkgTabel} thn · {kgbDetail.regulation}
                        {hasManualOverride ? ' · Manual' : ''}
                      </p>
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                        delta < 0 ? 'text-red-700 font-semibold' : 'text-amber-700'
                      }`}
                    >
                      {delta >= 0 ? '+' : ''}
                      {formatCurrencyIdr(delta)}
                    </td>
                    <td className="py-3 px-4 font-semibold whitespace-nowrap text-slate-800">{statusLabel}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      {(() => {
                        const docSum = getDocumentBadgeSummary(emp);
                        return docSum.total > 0 || emp.driveFolderUrl ? (
                          <button
                            type="button"
                            onClick={() => setDocsInspectEmpId(emp.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-teal-700 text-teal-800 font-semibold hover:bg-teal-50"
                          >
                            <Paperclip className="w-3 h-3" />
                            Berkas ({docSum.total})
                          </button>
                        ) : null;
                      })()}
                      {canOpenPegawai && onNavigate && (
                        <button
                          type="button"
                          onClick={() => onNavigate('pegawai', undefined, emp.nama)}
                          className="inline-flex items-center px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100"
                        >
                          Master
                        </button>
                      )}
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

      {docsInspectEmp && (
        <SupportingDocsModal
          employee={docsInspectEmp}
          focusCategory="SK KGB"
          title={`Verifikasi Berkas SK KGB · ${docsInspectEmp.nama}`}
          onClose={() => setDocsInspectEmpId(null)}
        />
      )}
    </div>
  );
};
