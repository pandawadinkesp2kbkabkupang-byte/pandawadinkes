import React, { useMemo, useState } from 'react';
import {
  Award,
  CalendarClock,
  CheckCircle2,
  Download,
  FileText,
  Paperclip,
  Plus,
  Printer,
  Repeat,
  Search,
  X,
} from 'lucide-react';
import {
  AbkPosition,
  AppSettings,
  CutiRecord,
  DocumentCategory,
  Employee,
  KpLog,
  MutasiRecord,
  ServiceSubTab,
  WorkspaceSection,
} from '../../types';
import { UNITS } from '../../data/units';
import { buildUnifiedJabatanOptions } from '../../data/jabatanCatalog';
import {
  calculateRemainingAnnualLeave,
  countWorkingDays,
  daysBetweenIso,
  formatIndoDate,
  getBupDate,
  getNextGolongan,
  getNextKpDate,
  PANGKAT_BY_GOLONGAN,
  sortDuk,
} from '../../utils/calculations';
import { getDocumentBadgeSummary } from '../../utils/driveEcosystem';
import { exportDukExcel } from '../../utils/excel';
import { VerifiedDocBadges } from '../common/VerifiedDocBadges';
import { PrintDocumentModal } from '../modals/PrintDocumentModal';
import { SupportingDocsModal } from '../modals/SupportingDocsModal';

interface LayananAsnViewProps {
  employees: Employee[];
  abkPositions?: AbkPosition[];
  cutiRecords: CutiRecord[];
  mutasiRecords: MutasiRecord[];
  kpLogs: KpLog[];
  settings: AppSettings;
  cutOffDate: string;
  assignedUnit?: string | null;
  initialSearch?: string;
  canOpenPegawai?: boolean;
  onNavigate?: (section: WorkspaceSection, subTab?: ServiceSubTab, searchQuery?: string) => void;
  activeSubTab: ServiceSubTab;
  onChangeSubTab: (tab: ServiceSubTab) => void;
  onPromoteEmployee: (empId: string, nomorSk: string, tmtSk: string) => void;
  onAddCuti: (rec: CutiRecord) => void;
  onAdvanceCutiStatus: (id: string, nextStatus: CutiRecord['status']) => void;
  onAddMutasi: (rec: MutasiRecord) => void;
  onPublishMutasiSk: (id: string) => void;
}

export const LayananAsnView: React.FC<LayananAsnViewProps> = ({
  employees,
  abkPositions = [],
  cutiRecords,
  mutasiRecords,
  kpLogs,
  settings,
  cutOffDate,
  assignedUnit = null,
  initialSearch = '',
  canOpenPegawai = false,
  onNavigate,
  activeSubTab,
  onChangeSubTab,
  onPromoteEmployee,
  onAddCuti,
  onAdvanceCutiStatus,
  onAddMutasi,
  onPublishMutasiSk,
}) => {
  const cutOffYear = Number(cutOffDate.slice(0, 4)) || new Date().getFullYear();
  const nextYear = cutOffYear + 1;
  const [search, setSearch] = useState(initialSearch);
  const [bupRangeYears, setBupRangeYears] = useState<number>(initialSearch ? 0 : 3); // 1, 3, 5, 0 (All)
  const [showCutiForm, setShowCutiForm] = useState(false);
  const [showMutasiForm, setShowMutasiForm] = useState(false);
  const [printSpptEmp, setPrintSpptEmp] = useState<{ emp: Employee; tujuan: string; nomor: string; tmt: string } | null>(null);
  const [docsInspectMeta, setDocsInspectMeta] = useState<{
    empId: string;
    focusCategory?: DocumentCategory;
    title: string;
  } | null>(null);

  // Cuti form state
  const [cutiEmpId, setCutiEmpId] = useState(employees[0]?.id || '');
  const [cutiJenis, setCutiJenis] = useState<CutiRecord['jenisCuti']>('Tahunan');
  const [cutiStart, setCutiStart] = useState(`${nextYear}-01-11`);
  const [cutiEnd, setCutiEnd] = useState(`${nextYear}-01-14`);
  const [cutiAlasan, setCutiAlasan] = useState('');

  // Mutasi form state
  const [mutEmpId, setMutEmpId] = useState(employees[0]?.id || '');
  const [mutJenis, setMutJenis] = useState<MutasiRecord['jenis']>('SPPT');
  const [mutTujuan, setMutTujuan] = useState('Puskesmas Oepoli');
  const [mutJabatanBaru, setMutJabatanBaru] = useState('');
  const [mutNoSk, setMutNoSk] = useState(`800.1.3.1/${String(mutasiRecords.length + 501).padStart(3, '0')}/DINKESP2KB/${nextYear}`);
  const [mutTmt, setMutTmt] = useState(`${nextYear}-02-01`);
  const [mutCatatan, setMutCatatan] = useState('');

  const effectiveCutiEmpId = employees.some((e) => e.id === cutiEmpId)
    ? cutiEmpId
    : employees[0]?.id || '';
  const effectiveMutEmpId = employees.some((e) => e.id === mutEmpId)
    ? mutEmpId
    : employees[0]?.id || '';

  const empById = useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees]
  );
  const jabatanOptions = useMemo(
    () => buildUnifiedJabatanOptions(employees, abkPositions),
    [employees, abkPositions]
  );
  const docsInspectEmp = useMemo(
    () => (docsInspectMeta ? empById.get(docsInspectMeta.empId) || null : null),
    [docsInspectMeta, empById]
  );
  const normalizedQuery = search.trim().toLowerCase();
  const workingDaysPreview = countWorkingDays(cutiStart, cutiEnd);
  const remainingLeavePreview = calculateRemainingAnnualLeave(effectiveCutiEmpId, cutiRecords, cutOffYear);

  // KP Candidates (PNS/CPNS within 1 year of next 4-year cycle)
  const kpCandidates = useMemo(() => {
    return employees
      .filter((e) => (e.statusKepegawaian === 'PNS' || e.statusKepegawaian === 'CPNS') && getNextGolongan(e.golRuang))
      .filter((e) => {
        if (!normalizedQuery) return true;
        return (
          e.nama.toLowerCase().includes(normalizedQuery) ||
          e.nip.toLowerCase().includes(normalizedQuery) ||
          e.tempatBertugas.toLowerCase().includes(normalizedQuery) ||
          e.jabatan.toLowerCase().includes(normalizedQuery)
        );
      })
      .map((e) => {
        const nextDate = getNextKpDate(e);
        const sisaHari = daysBetweenIso(cutOffDate, nextDate);
        return { emp: e, nextDate, nextGol: getNextGolongan(e.golRuang)!, sisaHari };
      })
      .filter((x) => x.sisaHari <= 365)
      .sort((a, b) => a.sisaHari - b.sisaHari);
  }, [employees, cutOffDate, normalizedQuery]);

  const filteredCutiRecords = useMemo(() => {
    if (!normalizedQuery) return cutiRecords;
    return cutiRecords.filter((rec) => {
      const emp = empById.get(rec.employeeId);
      const nama = (emp?.nama || rec.namaPegawai).toLowerCase();
      const nip = (emp?.nip || rec.nip).toLowerCase();
      const unit = (emp?.tempatBertugas || rec.unit).toLowerCase();
      return (
        nama.includes(normalizedQuery) ||
        nip.includes(normalizedQuery) ||
        unit.includes(normalizedQuery) ||
        rec.jenisCuti.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [cutiRecords, empById, normalizedQuery]);

  const filteredMutasiRecords = useMemo(() => {
    if (!normalizedQuery) return mutasiRecords;
    return mutasiRecords.filter((m) => {
      const emp = empById.get(m.employeeId);
      const nama = (emp?.nama || m.namaPegawai).toLowerCase();
      const nip = (emp?.nip || m.nip).toLowerCase();
      return (
        nama.includes(normalizedQuery) ||
        nip.includes(normalizedQuery) ||
        m.unitAsal.toLowerCase().includes(normalizedQuery) ||
        m.unitTujuan.toLowerCase().includes(normalizedQuery) ||
        m.jenis.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [mutasiRecords, empById, normalizedQuery]);

  // Pensiun BUP list
  const bupList = useMemo(() => {
    return employees
      .filter((e) => e.statusKepegawaian !== 'Non-ASN')
      .filter((e) => {
        if (!normalizedQuery) return true;
        return (
          e.nama.toLowerCase().includes(normalizedQuery) ||
          e.nip.toLowerCase().includes(normalizedQuery) ||
          e.tempatBertugas.toLowerCase().includes(normalizedQuery) ||
          e.jabatan.toLowerCase().includes(normalizedQuery)
        );
      })
      .map((e) => {
        const bupDate = getBupDate(e);
        const sisaHari = daysBetweenIso(cutOffDate, bupDate);
        return { emp: e, bupDate, sisaHari };
      })
      .filter((x) => bupRangeYears === 0 || x.sisaHari <= bupRangeYears * 365)
      .sort((a, b) => a.sisaHari - b.sisaHari);
  }, [employees, cutOffDate, bupRangeYears, normalizedQuery]);

  const dukList = useMemo(() => {
    const sorted = sortDuk(employees.filter((e) => e.statusKepegawaian !== 'Non-ASN'));
    if (!normalizedQuery) return sorted;
    return sorted.filter(
      (e) =>
        e.nama.toLowerCase().includes(normalizedQuery) ||
        e.nip.toLowerCase().includes(normalizedQuery) ||
        e.tempatBertugas.toLowerCase().includes(normalizedQuery) ||
        e.jabatan.toLowerCase().includes(normalizedQuery)
    );
  }, [employees, normalizedQuery]);

  const handleCutiSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === effectiveCutiEmpId);
    if (!emp || workingDaysPreview <= 0) return;
    onAddCuti({
      id: `cuti-${Date.now()}`,
      employeeId: emp.id,
      namaPegawai: emp.nama,
      nip: emp.nip,
      unit: emp.tempatBertugas,
      jenisCuti: cutiJenis,
      tanggalMulai: cutiStart,
      tanggalSelesai: cutiEnd,
      jumlahHariKerja: workingDaysPreview,
      alasan: cutiAlasan.trim() || 'Keperluan pribadi',
      status: 'Menunggu Atasan',
      tanggalPengajuan: cutOffDate,
    });
    setShowCutiForm(false);
    setCutiAlasan('');
  };

  const handleMutasiSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === effectiveMutEmpId);
    if (!emp) return;
    onAddMutasi({
      id: `mut-${Date.now()}`,
      employeeId: emp.id,
      namaPegawai: emp.nama,
      nip: emp.nip,
      jenis: mutJenis,
      unitAsal: emp.tempatBertugas,
      unitTujuan: mutTujuan,
      jabatanBaru: mutJabatanBaru.trim() || emp.jabatan,
      nomorSk: mutNoSk.trim() || `800/DRAF/${nextYear}`,
      tmtSk: mutTmt,
      status: 'Menunggu Persetujuan',
      catatan: mutCatatan.trim(),
    });
    setShowMutasiForm(false);
    setMutCatatan('');
    setMutJabatanBaru('');
  };

  const subTabs: { id: ServiceSubTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'kp', label: 'Kenaikan Pangkat (KP)', icon: Award },
    { id: 'cuti', label: 'Cuti & Izin', icon: CalendarClock },
    { id: 'mutasi', label: 'Mutasi, SPPT & Plt/Plh', icon: Repeat },
    { id: 'pensiun', label: 'Proyeksi Pensiun BUP', icon: CheckCircle2 },
    { id: 'duk', label: 'Pratinjau DUK', icon: FileText },
  ];

  return (
    <div className="space-y-5">
      {/* Sub-module Segmented Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit max-w-full">
          {subTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder="Cari nama, NIP, unit..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white w-52 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>
          {assignedUnit && (
            <span className="inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-lg border border-teal-200 bg-teal-50 text-teal-900">
              {assignedUnit}
            </span>
          )}
        </div>
      </div>

      {/* TAB 1: KENAIKAN PANGKAT */}
      {activeSubTab === 'kp' && (
        <div className="space-y-5">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">
                Pelacak Kenaikan Pangkat Reguler 4 Tahunan ({kpCandidates.length} Kandidat)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Menekan tombol &ldquo;Majukan / Terbitkan SK&rdquo; otomatis memperbarui golongan, pangkat, dan TMT di Master Pegawai.
              </p>
            </div>
            <div className="overflow-x-auto table-scroll">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-4 font-semibold">Pegawai &amp; NIP</th>
                    <th className="py-3 px-4 font-semibold">Unit Kerja</th>
                    <th className="py-3 px-4 font-semibold">Golongan Saat Ini</th>
                    <th className="py-3 px-4 font-semibold">Proyeksi Baru</th>
                    <th className="py-3 px-4 font-semibold">Jadwal KP</th>
                    <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {kpCandidates.map(({ emp, nextDate, nextGol, sisaHari }) => (
                    <tr key={emp.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 min-w-[220px]">
                        <p className="font-semibold text-slate-900">{emp.nama}</p>
                        <p className="font-mono text-[11px] text-slate-500 tabular-nums">{emp.nip}</p>
                        <VerifiedDocBadges
                          employee={emp}
                          maxItems={2}
                          onClickCategory={(kategori) =>
                            setDocsInspectMeta({
                              empId: emp.id,
                              focusCategory: kategori,
                              title: `Verifikasi Berkas ${kategori} · ${emp.nama}`,
                            })
                          }
                        />
                      </td>
                      <td className="py-3 px-4 text-slate-700">{emp.tempatBertugas}</td>
                      <td className="py-3 px-4 font-mono">
                        {emp.golRuang} <span className="text-slate-500 font-sans">({emp.pangkat})</span>
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-teal-800">
                        {nextGol}{' '}
                        <span className="text-slate-600 font-sans font-normal">
                          ({PANGKAT_BY_GOLONGAN[nextGol] || nextGol})
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                        {formatIndoDate(nextDate)}
                        <span className={`block text-[11px] ${sisaHari < 0 ? 'text-red-700 font-semibold' : 'text-slate-500'}`}>
                          {sisaHari < 0 ? `Lewat ${Math.abs(sisaHari)} hari` : `${sisaHari} hari lagi`}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        {(() => {
                          const docCount = getDocumentBadgeSummary(emp).total;
                          return docCount > 0 || emp.driveFolderUrl ? (
                            <button
                              type="button"
                              onClick={() =>
                                setDocsInspectMeta({
                                  empId: emp.id,
                                  focusCategory: 'SK Pangkat',
                                  title: `Verifikasi Berkas KP · ${emp.nama}`,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-teal-700 text-teal-800 text-xs font-semibold hover:bg-teal-50"
                            >
                              <Paperclip className="w-3 h-3" />
                              Berkas ({docCount})
                            </button>
                          ) : null;
                        })()}
                        {canOpenPegawai && onNavigate && (
                          <button
                            type="button"
                            onClick={() => onNavigate('pegawai', undefined, emp.nama)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs hover:bg-slate-100"
                          >
                            Master
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onPromoteEmployee(
                              emp.id,
                              `823/${String(kpLogs.length + 101).padStart(3, '0')}/BKD-KPG/${cutOffYear}`,
                              nextDate || cutOffDate
                            )
                          }
                          className="px-3.5 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
                        >
                          Majukan / Terbitkan SK
                        </button>
                      </td>
                    </tr>
                  ))}
                  {kpCandidates.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        Belum ada kandidat KP jatuh tempo dalam 12 bulan ke depan dari tanggal Cut-Off.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h4 className="text-xs font-bold text-slate-800">Riwayat Penerbitan SK Kenaikan Pangkat ({kpLogs.length})</h4>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {kpLogs.map((log) => {
                const emp = empById.get(log.employeeId);
                return (
                <div key={log.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{emp?.nama || log.namaPegawai}</p>
                    <p className="text-slate-500 font-mono text-[11px]">
                      {log.nomorSk} · {log.golLama} → {log.golBaru} ({log.pangkatBaru})
                    </p>
                  </div>
                  <span className="text-teal-800 font-semibold">
                    {log.status} · TMT {formatIndoDate(log.tmtSk)}
                  </span>
                </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: CUTI & IZIN */}
      {activeSubTab === 'cuti' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Pencatat Cuti &amp; Izin (Kuota 12 Hari Kerja / Tahun)</h3>
              <p className="text-xs text-slate-500">Persetujuan berjenjang: Atasan Langsung → Kasubag Umum &amp; Kepegawaian → Disetujui</p>
            </div>
            <button
              type="button"
              onClick={() => setShowCutiForm(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Ajukan Cuti
            </button>
          </div>

          <div className="overflow-x-auto table-scroll">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold">Pegawai</th>
                  <th className="py-3 px-4 font-semibold">Jenis &amp; Alasan</th>
                  <th className="py-3 px-4 font-semibold">Periode</th>
                  <th className="py-3 px-4 font-semibold text-center">Hari Kerja</th>
                  <th className="py-3 px-4 font-semibold text-center">Sisa Tahunan</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Persetujuan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCutiRecords.map((rec) => {
                  const rem = calculateRemainingAnnualLeave(rec.employeeId, cutiRecords, cutOffYear);
                  const emp = empById.get(rec.employeeId);
                  const docCount = getDocumentBadgeSummary(emp).total;
                  const displayUnit =
                    rec.status === 'Disetujui' || rec.status === 'Ditolak'
                      ? rec.unit
                      : emp?.tempatBertugas || rec.unit;
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{emp?.nama || rec.namaPegawai}</p>
                        <p className="text-[11px] text-slate-500">{displayUnit}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{rec.jenisCuti}</p>
                        <p className="text-[11px] text-slate-500">{rec.alasan}</p>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                        {formatIndoDate(rec.tanggalMulai)} s.d. {formatIndoDate(rec.tanggalSelesai)}
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-bold tabular-nums">{rec.jumlahHariKerja}</td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums text-teal-800">{rem} hr</td>
                      <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">{rec.status}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        {emp && (docCount > 0 || emp.driveFolderUrl) && (
                          <button
                            type="button"
                            onClick={() =>
                              setDocsInspectMeta({
                                empId: emp.id,
                                focusCategory: 'Surat Cuti',
                                title: `Verifikasi Berkas Cuti · ${emp.nama}`,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-teal-700 text-teal-800 font-semibold hover:bg-teal-50"
                          >
                            <Paperclip className="w-3 h-3" />
                            Berkas ({docCount})
                          </button>
                        )}
                        {rec.status === 'Menunggu Atasan' && (
                          <button
                            type="button"
                            onClick={() => onAdvanceCutiStatus(rec.id, 'Menunggu Kasubag')}
                            className="px-2.5 py-1 rounded bg-teal-700 text-white font-semibold hover:bg-teal-800"
                          >
                            Verifikasi Atasan
                          </button>
                        )}
                        {rec.status === 'Menunggu Kasubag' && (
                          <button
                            type="button"
                            onClick={() => onAdvanceCutiStatus(rec.id, 'Disetujui')}
                            className="px-2.5 py-1 rounded bg-teal-700 text-white font-semibold hover:bg-teal-800"
                          >
                            Setujui Kasubag
                          </button>
                        )}
                        {(rec.status === 'Menunggu Atasan' || rec.status === 'Menunggu Kasubag') && (
                          <button
                            type="button"
                            onClick={() => onAdvanceCutiStatus(rec.id, 'Ditolak')}
                            className="px-2.5 py-1 rounded border border-red-300 text-red-700 font-medium hover:bg-red-50"
                          >
                            Tolak
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: MUTASI, SPPT & PLT/PLH */}
      {activeSubTab === 'mutasi' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Log Mutasi, Rotasi Nakes, SPPT &amp; Plt/Plh</h3>
              <p className="text-xs text-slate-500">Menerbitkan SK otomatis menyinkronkan unit penempatan pegawai di Master Data.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowMutasiForm(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Catat Mutasi / SPPT / Plt
            </button>
          </div>
          <div className="overflow-x-auto table-scroll">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold">Pegawai &amp; Jenis</th>
                  <th className="py-3 px-4 font-semibold">Asal → Tujuan</th>
                  <th className="py-3 px-4 font-semibold">No. SK &amp; TMT</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMutasiRecords.map((m) => {
                  const emp = empById.get(m.employeeId);
                  const displayAsal = m.status === 'SK Diterbitkan' ? m.unitAsal : emp?.tempatBertugas || m.unitAsal;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{emp?.nama || m.namaPegawai}</p>
                        <p className="text-[11px] text-teal-800 font-medium">{m.jenis} · {m.jabatanBaru}</p>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {displayAsal} → <strong>{m.unitTujuan}</strong>
                        <span className="block text-[11px] text-slate-500">{m.catatan}</span>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                        {m.nomorSk}
                        <span className="block text-[11px] text-slate-500">TMT {formatIndoDate(m.tmtSk)}</span>
                      </td>
                      <td className={`py-3 px-4 font-semibold whitespace-nowrap ${m.status === 'SK Diterbitkan' ? 'text-teal-800' : 'text-amber-700'}`}>
                        {m.status}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        {emp && (getDocumentBadgeSummary(emp).total > 0 || emp.driveFolderUrl) && (
                          <button
                            type="button"
                            onClick={() =>
                              setDocsInspectMeta({
                                empId: emp.id,
                                title: `Verifikasi Berkas Pegawai · ${emp.nama}`,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-teal-700 text-teal-800 font-semibold hover:bg-teal-50"
                          >
                            <Paperclip className="w-3 h-3" />
                            Berkas ({getDocumentBadgeSummary(emp).total})
                          </button>
                        )}
                        {m.status !== 'SK Diterbitkan' && (
                          <button
                            type="button"
                            onClick={() => onPublishMutasiSk(m.id)}
                            className="px-3 py-1.5 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800"
                          >
                            Terbitkan SK &amp; Sinkron
                          </button>
                        )}
                        {emp && (
                          <button
                            type="button"
                            onClick={() => setPrintSpptEmp({ emp, tujuan: m.unitTujuan, nomor: m.nomorSk, tmt: m.tmtSk })}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Cetak
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 4: PROYEKSI PENSIUN BUP */}
      {activeSubTab === 'pensiun' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Proyeksi Pensiun BUP (58/60 Tahun) · {bupList.length} Pegawai
              </h3>
              <p className="text-xs text-slate-500">Dihitung dari tanggal Cut-Off {formatIndoDate(cutOffDate)}</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {[
                { label: '1 Tahun', val: 1 },
                { label: '3 Tahun', val: 3 },
                { label: '5 Tahun', val: 5 },
                { label: 'Semua', val: 0 },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setBupRangeYears(opt.val)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                    bupRangeYears === opt.val ? 'bg-white text-teal-800 shadow-sm font-semibold' : 'text-slate-600'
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
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold">Pegawai &amp; NIP</th>
                  <th className="py-3 px-4 font-semibold">Jabatan &amp; Unit</th>
                  <th className="py-3 px-4 font-semibold">Tgl Lahir</th>
                  <th className="py-3 px-4 font-semibold text-center">Usia BUP</th>
                  <th className="py-3 px-4 font-semibold">TMT Pensiun</th>
                  <th className="py-3 px-4 font-semibold text-right">Hitung Mundur</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bupList.map(({ emp, bupDate, sisaHari }) => (
                  <tr key={emp.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{emp.nama}</p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">{emp.nip}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-slate-900">{emp.jabatan}</p>
                      <p className="text-[11px] text-slate-500">{emp.tempatBertugas}</p>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-700">{formatIndoDate(emp.tanggalLahir)}</td>
                    <td className="py-3 px-4 text-center font-mono tabular-nums">{emp.bupAge} thn</td>
                    <td className="py-3 px-4 font-mono font-bold tabular-nums text-slate-900">{formatIndoDate(bupDate)}</td>
                    <td className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${sisaHari <= 365 ? 'text-red-700' : 'text-slate-700'}`}>
                      {sisaHari < 0 ? `Lewat ${Math.abs(sisaHari)} hr` : `${Math.round(sisaHari / 30.4)} bln (${sisaHari} hr)`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 5: PRATINJAU DUK */}
      {activeSubTab === 'duk' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Daftar Urut Kepangkatan (DUK) Resmi ({dukList.length} ASN)</h3>
              <p className="text-xs text-slate-500">Diurutkan otomatis berdasarkan Gol. Ruang, TMT Pangkat, TMT CPNS, dan Usia.</p>
            </div>
            <button
              type="button"
              onClick={() => exportDukExcel(employees)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh DUK (.XLSX)
            </button>
          </div>
          <div className="overflow-x-auto table-scroll">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold w-12">Urut</th>
                  <th className="py-3 px-4 font-semibold">Nama &amp; NIP</th>
                  <th className="py-3 px-4 font-semibold">Pangkat / Gol</th>
                  <th className="py-3 px-4 font-semibold">TMT Pangkat</th>
                  <th className="py-3 px-4 font-semibold">Jabatan</th>
                  <th className="py-3 px-4 font-semibold">Unit Kerja</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dukList.slice(0, 50).map((e, i) => (
                  <tr key={e.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 font-mono font-bold tabular-nums text-teal-800">{i + 1}</td>
                    <td className="py-2.5 px-4">
                      <p className="font-semibold text-slate-900">{e.nama}</p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">{e.nip}</p>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="font-mono font-semibold text-slate-900">{e.golRuang}</span> · {e.pangkat}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">
                      {formatIndoDate(e.tmtPangkatTerakhir || e.tmtCpns)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800">{e.jabatan}</td>
                    <td className="py-2.5 px-4 text-slate-600">{e.tempatBertugas}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Modal Ajukan Cuti */}
      {showCutiForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleCutiSubmit} className="bg-white max-w-md w-full rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Ajukan Cuti / Izin Pegawai</h3>
              <button type="button" onClick={() => setShowCutiForm(false)} className="text-slate-400 hover:text-slate-700" aria-label="Tutup">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Pilih Pegawai</label>
              <select value={effectiveCutiEmpId} onChange={(e) => setCutiEmpId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.nama} ({e.tempatBertugas})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Jenis Cuti</label>
              <select value={cutiJenis} onChange={(e) => setCutiJenis(e.target.value as CutiRecord['jenisCuti'])} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="Tahunan">Cuti Tahunan</option>
                <option value="Sakit">Cuti Sakit</option>
                <option value="Melahirkan">Cuti Melahirkan</option>
                <option value="Alasan Penting">Cuti Alasan Penting</option>
                <option value="Besar">Cuti Besar</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tanggal Mulai</label>
                <input type="date" value={cutiStart} onChange={(e) => setCutiStart(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tanggal Selesai</label>
                <input type="date" value={cutiEnd} onChange={(e) => setCutiEnd(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
            </div>
            <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-teal-900">
              Durasi otomatis: <strong className="tabular-nums">{workingDaysPreview} hari kerja</strong> (Sabtu/Minggu tidak dihitung).
              Sisa cuti tahunan {cutOffYear}: <strong className="tabular-nums">{remainingLeavePreview} hari</strong>.
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Alasan</label>
              <input type="text" value={cutiAlasan} onChange={(e) => setCutiAlasan(e.target.value)} placeholder="Keterangan pengajuan cuti" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCutiForm(false)} className="px-3 py-2 text-slate-600">Batal</button>
              <button type="submit" disabled={workingDaysPreview <= 0} className="px-4 py-2 rounded-lg bg-teal-700 text-white font-semibold disabled:opacity-40">
                Simpan Pengajuan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Mutasi/SPPT/Plt */}
      {showMutasiForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleMutasiSubmit} className="bg-white max-w-md w-full rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-3.5 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Catat Mutasi / SPPT / Plt-Plh</h3>
              <button type="button" onClick={() => setShowMutasiForm(false)} className="text-slate-400 hover:text-slate-700" aria-label="Tutup">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Pegawai</label>
              <select value={effectiveMutEmpId} onChange={(e) => setMutEmpId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.nama} — {e.tempatBertugas}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Jenis Penugasan</label>
              <select value={mutJenis} onChange={(e) => setMutJenis(e.target.value as MutasiRecord['jenis'])} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="SPPT">SPPT</option>
                <option value="Mutasi">Mutasi</option>
                <option value="Rotasi Nakes">Rotasi Nakes</option>
                <option value="Plt Kepala Puskesmas">Plt Kepala Puskesmas</option>
                <option value="Plh Kepala Puskesmas">Plh Kepala Puskesmas</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Unit Tujuan</label>
              <select value={mutTujuan} onChange={(e) => setMutTujuan(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                {UNITS.map((u) => (
                  <option key={u.id} value={u.name}>{u.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nomor SK</label>
                <input type="text" value={mutNoSk} onChange={(e) => setMutNoSk(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">TMT SK</label>
                <input type="date" value={mutTmt} onChange={(e) => setMutTmt(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Jabatan Baru (Opsional)</label>
              <input
                type="text"
                list="layanan-jabatan-catalog-list"
                value={mutJabatanBaru}
                onChange={(e) => setMutJabatanBaru(e.target.value)}
                placeholder="Pilih dari katalog resmi atau kosongkan jika tetap"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
              <datalist id="layanan-jabatan-catalog-list">
                {jabatanOptions.map((jab) => (
                  <option key={jab} value={jab} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Catatan</label>
              <input type="text" value={mutCatatan} onChange={(e) => setMutCatatan(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowMutasiForm(false)} className="px-3 py-2 text-slate-600">Batal</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-teal-700 text-white font-semibold">Simpan Draf</button>
            </div>
          </form>
        </div>
      )}

      {printSpptEmp && (
        <PrintDocumentModal
          employee={printSpptEmp.emp}
          docType="sppt"
          settings={settings}
          extraMeta={{
            unitTujuan: printSpptEmp.tujuan,
            nomorSurat: printSpptEmp.nomor,
            tmt: printSpptEmp.tmt,
          }}
          onClose={() => setPrintSpptEmp(null)}
        />
      )}

      {docsInspectEmp && docsInspectMeta && (
        <SupportingDocsModal
          employee={docsInspectEmp}
          focusCategory={docsInspectMeta.focusCategory}
          title={docsInspectMeta.title}
          onClose={() => setDocsInspectMeta(null)}
        />
      )}
    </div>
  );
};
