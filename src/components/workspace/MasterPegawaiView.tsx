import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Download,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Paperclip,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { AbkPosition, AppSettings, ClusterType, Employee, EmployeeStatus, ServiceSubTab, UserRole, WorkspaceSection } from '../../types';
import { UNITS } from '../../data/units';
import { buildUnifiedJabatanOptions } from '../../data/jabatanCatalog';
import {
  OFFICIAL_ANJAB_DECREE_REF,
  findOfficialAnjabEntry,
} from '../../data/databaseAnjabAsli';
import { canAccessSection, canDeleteAllEmployees, canDeleteEmployees } from '../../utils/rbac';
import {
  calculateAgeYears,
  calculateDataCompleteness,
  findDuplicateEmployeeIds,
  formatCurrencyIdr,
  formatIndoDate,
  getBupDate,
  getEmployeeCluster,
  GOLONGAN_ORDER,
  isTubelActive,
  normalizeJabatan,
  PANGKAT_BY_GOLONGAN,
} from '../../utils/calculations';
import { getDefaultSalaryByGolongan, getSalaryMatrixEntry } from '../../data/salaryTables';
import {
  downloadExcelTemplate,
  exportDukExcel,
  exportEmployeesRoundTrip,
  importEmployeesFromExcel,
} from '../../utils/excel';
import { getDocumentBadgeSummary, isValidDriveUrl, normalizeDriveUrl } from '../../utils/driveEcosystem';
import { PrintDocType, PrintDocumentModal } from '../modals/PrintDocumentModal';
import { SupportingDocsModal } from '../modals/SupportingDocsModal';
import { SupportingDocsEditorSection } from './SupportingDocsEditorSection';

interface MasterPegawaiViewProps {
  employees: Employee[];
  abkPositions?: AbkPosition[];
  settings: AppSettings;
  cutOffDate: string;
  userRole: UserRole;
  assignedUnit?: string | null;
  initialSearch?: string;
  onAddEmployee: (emp: Employee) => void;
  onUpdateEmployee: (id: string, patch: Partial<Employee>, note?: string) => void;
  onDeleteEmployees: (ids: string[]) => void;
  onDeleteAllEmployees: () => void;
  onBulkSppt: (ids: string[], unitTujuan: string, tanggal: string) => void;
  onImportEmployees: (list: Employee[], sheetName: string) => void;
  onNavigate?: (section: WorkspaceSection, subTab?: ServiceSubTab, searchQuery?: string) => void;
  onToast: (msg: string) => void;
}

type SortKey = 'no' | 'nama' | 'golRuang' | 'jabatan' | 'tempatBertugas' | 'tmtCpns' | 'tmtKgbTerakhir';

const EMPTY_FORM = (): Partial<Employee> => ({
  nama: '',
  tanggalLahir: '1990-01-01',
  jenisKelamin: 'L',
  nip: '',
  nik: '',
  npwp: '',
  pangkat: 'Penata Muda',
  golRuang: 'III/a',
  jabatan: 'Perawat Mahir',
  pendidikan: 'D3',
  jurusan: 'Keperawatan',
  tmtCpns: '2020-03-01',
  tubelMulai: '',
  tubelSelesai: '',
  spptTanggal: '',
  spptAsal: '',
  tempatBertugas: 'Puskesmas Tarus',
  keterangan: '',
  statusKepegawaian: 'PNS',
  bupAge: 58,
  tmtKgbTerakhir: '2025-01-01',
  tmtPangkatTerakhir: '2023-04-01',
  strBerlakuSampai: '',
  kontrakBerakhir: '',
  gajiPokok: getDefaultSalaryByGolongan('III/a', 'PNS', 0),
  telepon: '',
});

export const MasterPegawaiView: React.FC<MasterPegawaiViewProps> = ({
  employees,
  abkPositions = [],
  settings,
  cutOffDate,
  userRole,
  assignedUnit = null,
  initialSearch = '',
  onAddEmployee,
  onUpdateEmployee,
  onDeleteEmployees,
  onDeleteAllEmployees,
  onBulkSppt,
  onImportEmployees,
  onNavigate,
  onToast,
}) => {
  const allowDelete = canDeleteEmployees(userRole);
  const allowDeleteAll = canDeleteAllEmployees(userRole);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [deleteAllConfirmText, setDeleteAllConfirmText] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState(initialSearch);
  const [filterCluster, setFilterCluster] = useState<'ALL' | ClusterType>('ALL');
  const [filterUnit, setFilterUnit] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | EmployeeStatus>('ALL');
  const [filterJabatan, setFilterJabatan] = useState('ALL');
  const [importError, setImportError] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState<number>(25);
  const [page, setPage] = useState(1);
  const [sortKey, setSortKey] = useState<SortKey>('no');
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Full row edit modal state
  const [editTarget, setEditTarget] = useState<Employee | null>(null);
  const [editForm, setEditForm] = useState<Partial<Employee>>({});

  // Modals
  const [profileEmpId, setProfileEmpId] = useState<string | null>(null);
  const [docsViewerEmpId, setDocsViewerEmpId] = useState<string | null>(null);
  const [printTarget, setPrintTarget] = useState<{ emp: Employee; doc: PrintDocType } | null>(null);
  const profileEmp = useMemo(
    () => (profileEmpId ? employees.find((e) => e.id === profileEmpId) || null : null),
    [employees, profileEmpId]
  );
  const docsViewerEmp = useMemo(
    () => (docsViewerEmpId ? employees.find((e) => e.id === docsViewerEmpId) || null : null),
    [employees, docsViewerEmpId]
  );
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState<Partial<Employee>>(() => ({
    ...EMPTY_FORM(),
    tempatBertugas: assignedUnit || 'Puskesmas Tarus',
  }));
  const [addSalaryTouched, setAddSalaryTouched] = useState(false);
  const [showBulkSpptModal, setShowBulkSpptModal] = useState(false);
  const [bulkUnit, setBulkUnit] = useState('Puskesmas Oepoli');
  const [bulkDate, setBulkDate] = useState(cutOffDate);

  const duplicateIds = useMemo(() => findDuplicateEmployeeIds(employees), [employees]);

  const internalStats = useMemo(() => {
    const asn = employees.filter((e) => e.statusKepegawaian !== 'Non-ASN').length;
    const nonAsn = employees.length - asn;
    const s1Plus = employees.filter((e) => /S1|S2|S3|D4|PROFESI|SPESIALIS/i.test(e.pendidikan)).length;
    const tubel = employees.filter((e) => isTubelActive(e, cutOffDate)).length;
    const sppt = employees.filter((e) => Boolean(e.spptAsal || e.spptTanggal)).length;
    const avgComplete =
      employees.length > 0
        ? Math.round(employees.reduce((s, e) => s + calculateDataCompleteness(e), 0) / employees.length)
        : 0;
    return { asn, nonAsn, s1Plus, tubel, sppt, avgComplete };
  }, [employees, cutOffDate]);

  const jabatanOptions = useMemo(
    () => buildUnifiedJabatanOptions(employees, abkPositions),
    [employees, abkPositions]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = employees.filter((e) => {
      if (filterCluster !== 'ALL' && getEmployeeCluster(e.tempatBertugas) !== filterCluster) return false;
      if (filterUnit !== 'ALL' && e.tempatBertugas !== filterUnit) return false;
      if (filterStatus !== 'ALL' && e.statusKepegawaian !== filterStatus) return false;
      if (filterJabatan !== 'ALL' && normalizeJabatan(e.jabatan) !== normalizeJabatan(filterJabatan)) return false;
      if (!q) return true;
      return (
        e.nama.toLowerCase().includes(q) ||
        e.nip.toLowerCase().includes(q) ||
        (e.nik || '').toLowerCase().includes(q) ||
        (e.npwp || '').toLowerCase().includes(q) ||
        e.jabatan.toLowerCase().includes(q) ||
        e.tempatBertugas.toLowerCase().includes(q) ||
        e.jurusan.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      const av = String(a[sortKey] ?? '');
      const bv = String(b[sortKey] ?? '');
      if (sortKey === 'no') return sortAsc ? a.no - b.no : b.no - a.no;
      return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
    });
    return list;
  }, [employees, search, filterCluster, filterUnit, filterStatus, filterJabatan, sortKey, sortAsc]);

  const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = useMemo(() => {
    if (pageSize === 0) return filtered;
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, pageSize, safePage]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const toggleSelectAll = () => {
    const visibleIds = visibleRows.map((r) => r.id);
    const allSelected = visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    else setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
  };

  const openEditModal = (emp: Employee) => {
    setEditTarget(emp);
    setEditForm({ ...emp });
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || !editForm.nama?.trim()) return;
    const rawFolder = normalizeDriveUrl(editForm.driveFolderUrl || '');
    if (rawFolder && !isValidDriveUrl(rawFolder)) {
      onToast('Tautan folder Google Drive harus memakai alamat resmi https://drive.google.com/...');
      return;
    }
    const docs = (editForm.dokumenPendukung || []).map((d) => ({
      ...d,
      driveWebViewLink:
        d.driveWebViewLink && isValidDriveUrl(d.driveWebViewLink)
          ? normalizeDriveUrl(d.driveWebViewLink)
          : undefined,
    }));

    const gol = (editForm.golRuang || '').trim() || '-';
    const patch: Partial<Employee> = {
      no: Math.max(1, Number(editForm.no) || editTarget.no),
      nama: editForm.nama.trim(),
      tanggalLahir: editForm.tanggalLahir || '',
      jenisKelamin: editForm.jenisKelamin === 'P' ? 'P' : 'L',
      nip: (editForm.nip || '').trim() || '-',
      nik: (editForm.nik || '').replace(/\s+/g, ''),
      npwp: (editForm.npwp || '').trim(),
      golRuang: gol,
      pangkat: (editForm.pangkat || '').trim() || PANGKAT_BY_GOLONGAN[gol] || '-',
      jabatan: (editForm.jabatan || '').trim() || '-',
      pendidikan: (editForm.pendidikan || '').trim() || '-',
      jurusan: (editForm.jurusan || '').trim() || '-',
      tmtCpns: editForm.tmtCpns || '',
      tubelMulai: editForm.tubelMulai || '',
      tubelSelesai: editForm.tubelSelesai || '',
      spptTanggal: editForm.spptTanggal || '',
      spptAsal: (editForm.spptAsal || '').trim(),
      tempatBertugas: assignedUnit || editForm.tempatBertugas || editTarget.tempatBertugas,
      keterangan: (editForm.keterangan || '').trim(),
      statusKepegawaian: editForm.statusKepegawaian || 'PNS',
      bupAge: Number(editForm.bupAge) === 60 ? 60 : 58,
      tmtKgbTerakhir: editForm.tmtKgbTerakhir || '',
      tmtPangkatTerakhir: editForm.tmtPangkatTerakhir || '',
      strBerlakuSampai: editForm.strBerlakuSampai || '',
      kontrakBerakhir: editForm.kontrakBerakhir || '',
      gajiPokok: Math.max(0, Number(editForm.gajiPokok) || 0),
      telepon: (editForm.telepon || '').trim(),
      driveFolderUrl: rawFolder,
      dokumenPendukung: docs,
    };
    onUpdateEmployee(
      editTarget.id,
      patch,
      `Pembaruan data pegawai${docs.length > 0 ? ` (${docs.length} berkas dukung)` : ''}`
    );
    setEditTarget(null);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const res = await importEmployeesFromExcel(file, employees.length + 1, cutOffDate);
      if (res.employees.length === 0) {
        setImportError(
          'Tidak ada baris pegawai valid ditemukan dalam berkas Excel. Pastikan terdapat kolom Nama Pegawai beserta baris data aktif.'
        );
        onToast('Tidak ada baris pegawai valid ditemukan dalam berkas Excel.');
      } else {
        onImportEmployees(res.employees, res.sheetName);
        onToast(
          `Berhasil mengimpor ${res.employees.length} pegawai dari sheet "${res.sheetName}" (${res.detectedFormat} · ${res.matchedFieldsCount} kolom dikenali, ${res.skipped} dilewati).`
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Gagal membaca berkas Excel (.xlsx/.xls/.csv). Pastikan file memuat tabel daftar pegawai dengan kolom Nama Pegawai.';
      setImportError(msg);
      onToast('Gagal membaca format berkas Excel. Periksa pesan detail.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addForm.nama?.trim()) return;
    const gol = addForm.golRuang || 'III/a';
    const newEmp: Employee = {
      id: `emp-${Date.now()}`,
      no: employees.length + 1,
      nama: addForm.nama.trim(),
      tanggalLahir: addForm.tanggalLahir || '1990-01-01',
      jenisKelamin: addForm.jenisKelamin || 'L',
      nip: addForm.nip?.trim() || '-',
      nik: (addForm.nik || '').replace(/\s+/g, ''),
      npwp: (addForm.npwp || '').trim(),
      pangkat: addForm.pangkat || PANGKAT_BY_GOLONGAN[gol] || 'Penata Muda',
      golRuang: gol,
      jabatan: addForm.jabatan || 'Pelaksana Kesehatan',
      pendidikan: addForm.pendidikan || 'S1',
      jurusan: addForm.jurusan || 'Kesehatan Masyarakat',
      tmtCpns: addForm.tmtCpns || cutOffDate,
      tubelMulai: addForm.tubelMulai || '',
      tubelSelesai: addForm.tubelSelesai || '',
      spptTanggal: addForm.spptTanggal || '',
      spptAsal: addForm.spptAsal || '',
      tempatBertugas: assignedUnit || addForm.tempatBertugas || 'Puskesmas Tarus',
      keterangan: addForm.keterangan || '',
      statusKepegawaian: addForm.statusKepegawaian || 'PNS',
      bupAge: addForm.bupAge || 58,
      tmtKgbTerakhir: addForm.tmtKgbTerakhir || addForm.tmtCpns || cutOffDate,
      tmtPangkatTerakhir: addForm.tmtPangkatTerakhir || addForm.tmtCpns || cutOffDate,
      strBerlakuSampai: addForm.strBerlakuSampai || '',
      kontrakBerakhir: addForm.kontrakBerakhir || '',
      gajiPokok:
        Number(addForm.gajiPokok) > 0
          ? Math.round(Number(addForm.gajiPokok))
          : getDefaultSalaryByGolongan(gol, addForm.statusKepegawaian || 'PNS', 0),
      telepon: addForm.telepon || '',
    };
    onAddEmployee(newEmp);
    setShowAddModal(false);
    setAddSalaryTouched(false);
    setAddForm({ ...EMPTY_FORM(), tempatBertugas: assignedUnit || 'Puskesmas Tarus' });
  };

  return (
    <div className="space-y-5">
      {/* Internal Stats Strip */}
      <section className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-slate-500">ASN / Non-ASN</p>
          <p className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
            {internalStats.asn} <span className="text-slate-400 font-normal">/</span> {internalStats.nonAsn}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-slate-500">Kualifikasi D4 / S1+</p>
          <p className="text-lg font-extrabold text-teal-800 tabular-nums mt-0.5">{internalStats.s1Plus}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-slate-500">Tugas Belajar Aktif</p>
          <p className="text-lg font-extrabold text-amber-700 tabular-nums mt-0.5">{internalStats.tubel}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-slate-500">Penugasan SPPT</p>
          <p className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">{internalStats.sppt}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 md:col-span-1">
          <p className="text-[11px] font-medium text-slate-500">Kelengkapan Data</p>
          <p className="text-lg font-extrabold text-teal-800 tabular-nums mt-0.5">{internalStats.avgComplete}%</p>
        </div>
      </section>

      {/* Action Toolbar */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Pegawai
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleImportFile}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-teal-700 text-teal-800 text-xs font-semibold hover:bg-teal-50"
            >
              <Upload className="w-3.5 h-3.5" />
              Impor Excel (Semua Format)
            </button>
            <button
              type="button"
              onClick={() => {
                exportEmployeesRoundTrip(filtered, undefined, cutOffDate);
                onToast(`Diekspor ${filtered.length} pegawai ke format Excel lengkap (.xlsx).`);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor Excel Lengkap
            </button>
            <button
              type="button"
              onClick={exportDukExcel.bind(null, employees)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Unduh DUK (.XLSX)
            </button>
            <button
              type="button"
              onClick={downloadExcelTemplate}
              className="text-xs font-medium text-teal-700 hover:underline px-2"
            >
              Unduh Template Excel
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {duplicateIds.length > 0 && allowDelete && (
              <button
                type="button"
                onClick={() => {
                  onDeleteEmployees(duplicateIds);
                  onToast(`Pembersih duplikat menghapus ${duplicateIds.length} entri ganda.`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold hover:bg-amber-100"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Bersihkan {duplicateIds.length} Duplikat
              </button>
            )}
            {allowDeleteAll && employees.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setDeleteAllConfirmText('');
                  setShowDeleteAllModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus Semua Data
              </button>
            )}
          </div>
        </div>

        {/* Adaptive Excel Import Error Banner */}
        {importError && (
          <div
            role="alert"
            className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900"
          >
            <div className="flex items-start gap-2.5 flex-1 min-w-[240px]">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Berkas Excel Tidak Dapat Dibaca</p>
                <p className="text-red-800 leading-relaxed">{importError}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={downloadExcelTemplate}
                className="px-3 py-1.5 rounded-md bg-white border border-red-300 text-red-800 font-semibold hover:bg-red-100"
              >
                Unduh Template Excel
              </button>
              <button
                type="button"
                onClick={() => setImportError(null)}
                aria-label="Tutup pesan kesalahan impor"
                className="p-1 rounded text-red-500 hover:text-red-800 hover:bg-red-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder="Cari nama, NIP, NIK, NPWP, jabatan, unit..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>
          {assignedUnit ? (
            <span className="inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-lg border border-teal-200 bg-teal-50 text-teal-900">
              {assignedUnit}
            </span>
          ) : (
            <>
              <select
                aria-label="Filter klaster"
                value={filterCluster}
                onChange={(e) => {
                  setFilterCluster(e.target.value as 'ALL' | ClusterType);
                  setFilterUnit('ALL');
                  setPage(1);
                }}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">Semua Klaster</option>
                <option value="DINKES">Dinkes Induk (9 Unit)</option>
                <option value="LABKESDA">UPTD Labkesda</option>
                <option value="PUSKESMAS">26 Puskesmas</option>
              </select>
              <select
                aria-label="Filter unit kerja"
                value={filterUnit}
                onChange={(e) => {
                  setFilterUnit(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white max-w-[220px]"
              >
                <option value="ALL">Semua Unit Kerja</option>
                {UNITS.filter((u) => filterCluster === 'ALL' || u.cluster === filterCluster).map((u) => (
                  <option key={u.id} value={u.name}>{u.shortName}</option>
                ))}
              </select>
            </>
          )}
          <select
            aria-label="Filter status kepegawaian"
            value={filterStatus}
            onChange={(e) => {
              setFilterStatus(e.target.value as 'ALL' | EmployeeStatus);
              setPage(1);
            }}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">Semua Status</option>
            <option value="PNS">PNS</option>
            <option value="CPNS">CPNS</option>
            <option value="PPPK">PPPK</option>
            <option value="Non-ASN">Non-ASN</option>
          </select>
          <select
            aria-label="Filter jabatan"
            value={filterJabatan}
            onChange={(e) => {
              setFilterJabatan(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white max-w-[230px]"
          >
            <option value="ALL">Semua Jabatan ({jabatanOptions.length})</option>
            {jabatanOptions.map((jab) => (
              <option key={jab} value={jab}>{jab}</option>
            ))}
          </select>
          <select
            aria-label="Baris per halaman"
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value={25}>25 baris</option>
            <option value={50}>50 baris</option>
            <option value={100}>100 baris</option>
            <option value={0}>Semua</option>
          </select>
        </div>

        {/* Bulk Action Bar */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-teal-50 border border-teal-200 text-xs">
            <span className="font-semibold text-teal-900">
              {selectedIds.length} pegawai dipilih
            </span>
            <div className="flex items-center gap-2">
              {!assignedUnit && (
                <button
                  type="button"
                  onClick={() => setShowBulkSpptModal(true)}
                  className="px-3 py-1 rounded-md bg-teal-700 text-white font-semibold hover:bg-teal-800"
                >
                  SPPT Massal
                </button>
              )}
              {allowDelete && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteEmployees(selectedIds);
                    setSelectedIds([]);
                  }}
                  className="px-3 py-1 rounded-md bg-red-600 text-white font-semibold hover:bg-red-700"
                >
                  Hapus Terpilih
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-slate-600 hover:text-slate-900 px-2"
              >
                Batal
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Complete Master Pegawai Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-left border-collapse text-xs min-w-[2350px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 whitespace-nowrap">
                <th rowSpan={2} className="py-2.5 px-3 w-10 align-middle">
                  <input
                    type="checkbox"
                    aria-label="Pilih semua baris tampil"
                    checked={visibleRows.length > 0 && visibleRows.every((r) => selectedIds.includes(r.id))}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th rowSpan={2} className="py-2.5 px-3 cursor-pointer align-middle" onClick={() => toggleSort('no')}>
                  <span className="inline-flex items-center gap-1">No <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th rowSpan={2} className="py-2.5 px-3 cursor-pointer align-middle" onClick={() => toggleSort('nama')}>
                  <span className="inline-flex items-center gap-1">Nama Pegawai <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th rowSpan={2} className="py-2.5 px-3 align-middle">Tanggal Lahir</th>
                <th rowSpan={2} className="py-2.5 px-3 align-middle">Umur (Th)</th>
                <th rowSpan={2} className="py-2.5 px-3 align-middle">JK</th>
                <th rowSpan={2} className="py-2.5 px-3 align-middle">NIP / Kode</th>
                <th rowSpan={2} className="py-2.5 px-3 align-middle">NIK</th>
                <th rowSpan={2} className="py-2.5 px-3 align-middle">NPWP</th>
                <th rowSpan={2} className="py-2.5 px-3 align-middle">Pangkat</th>
                <th rowSpan={2} className="py-2.5 px-3 cursor-pointer align-middle" onClick={() => toggleSort('golRuang')}>
                  <span className="inline-flex items-center gap-1">Gol.Ruang <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th rowSpan={2} className="py-2.5 px-3 cursor-pointer align-middle" onClick={() => toggleSort('jabatan')}>
                  <span className="inline-flex items-center gap-1">Jabatan <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th rowSpan={2} className="py-2.5 px-3 cursor-pointer align-middle" onClick={() => toggleSort('tmtKgbTerakhir')}>
                  <span className="inline-flex items-center gap-1">SK Gaji Berkala <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th rowSpan={2} className="py-2.5 px-3 align-middle">Pendidikan</th>
                <th rowSpan={2} className="py-2.5 px-3 align-middle">Jurusan</th>
                <th rowSpan={2} className="py-2.5 px-3 cursor-pointer align-middle" onClick={() => toggleSort('tmtCpns')}>
                  TMT CPNS/PPPK
                </th>
                <th colSpan={2} className="py-1.5 px-3 text-center border-l border-r border-slate-200 bg-slate-100/70">
                  Tugas Belajar
                </th>
                <th colSpan={2} className="py-1.5 px-3 text-center border-r border-slate-200 bg-slate-100/70">
                  SPPT
                </th>
                <th rowSpan={2} className="py-2.5 px-3 cursor-pointer align-middle" onClick={() => toggleSort('tempatBertugas')}>
                  Tempat Bertugas
                </th>
                <th rowSpan={2} className="py-2.5 px-3 align-middle">Keterangan</th>
                <th rowSpan={2} className="py-2.5 px-3 text-right sticky right-0 bg-slate-50 border-l border-slate-200 align-middle">
                  Aksi
                </th>
              </tr>
              <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] text-slate-600 whitespace-nowrap">
                <th className="py-1.5 px-3 border-l border-slate-200 font-semibold">Tanggal Mulai</th>
                <th className="py-1.5 px-3 border-r border-slate-200 font-semibold">Tanggal Selesai</th>
                <th className="py-1.5 px-3 font-semibold">Tanggal SPPT</th>
                <th className="py-1.5 px-3 border-r border-slate-200 font-semibold">Asal OPD/UPTD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleRows.map((emp, idx) => {
                const tubelActive = isTubelActive(emp, cutOffDate);
                const ageYears = calculateAgeYears(emp.tanggalLahir, cutOffDate);
                return (
                  <tr key={emp.id} className={`hover:bg-slate-50/90 ${tubelActive ? 'bg-amber-50/40' : ''}`}>
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        aria-label={`Pilih ${emp.nama}`}
                        checked={selectedIds.includes(emp.id)}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            prev.includes(emp.id) ? prev.filter((x) => x !== emp.id) : [...prev, emp.id]
                          )
                        }
                      />
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                      {(safePage - 1) * (pageSize || filtered.length) + idx + 1}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setProfileEmpId(emp.id)}
                        className="font-semibold text-teal-900 hover:underline text-left"
                      >
                        {emp.nama}
                      </button>
                      <span className="block text-[11px] text-slate-500">
                        {emp.statusKepegawaian}
                        {tubelActive ? ' · Tubel Aktif' : ''}
                        {(emp.dokumenPendukung?.length || 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => setDocsViewerEmpId(emp.id)}
                            className="ml-1.5 inline-flex items-center gap-0.5 text-teal-700 font-semibold hover:underline"
                          >
                            · {emp.dokumenPendukung?.length} Berkas
                          </button>
                        )}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {formatIndoDate(emp.tanggalLahir)}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {ageYears !== null ? `${ageYears} th` : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{emp.jenisKelamin}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {emp.nip}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {emp.nik || <span className="text-slate-400">-</span>}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {emp.npwp || <span className="text-slate-400">-</span>}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">{emp.pangkat}</td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">{emp.golRuang}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-800">{emp.jabatan}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {formatIndoDate(emp.tmtKgbTerakhir)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">{emp.pendidikan}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">{emp.jurusan}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {formatIndoDate(emp.tmtCpns)}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap border-l border-slate-100">
                      {emp.tubelMulai ? (
                        <span className={tubelActive ? 'text-amber-800 font-semibold' : 'text-slate-600'}>
                          {formatIndoDate(emp.tubelMulai)}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap border-r border-slate-100">
                      {emp.tubelSelesai ? (
                        <span className={tubelActive ? 'text-amber-800 font-semibold' : 'text-slate-600'}>
                          {formatIndoDate(emp.tubelSelesai)}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {emp.spptTanggal ? (
                        formatIndoDate(emp.spptTanggal)
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-700 border-r border-slate-100">
                      {emp.spptAsal || <span className="text-slate-400">-</span>}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-800">{emp.tempatBertugas}</td>
                    <td className="py-2.5 px-3 text-slate-600 max-w-[200px] truncate">{emp.keterangan || '-'}</td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap sticky right-0 bg-white border-l border-slate-100">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDocsViewerEmpId(emp.id)}
                          title={`Lihat berkas dukung & scan ${emp.nama}`}
                          className={`p-1.5 rounded ${
                            (emp.dokumenPendukung?.length || 0) > 0 || emp.driveFolderUrl
                              ? 'text-teal-700 hover:bg-teal-50'
                              : 'text-slate-400 hover:text-slate-800 hover:bg-slate-100'
                          }`}
                          aria-label={`Lihat berkas ${emp.nama}`}
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(emp)}
                          title={`Edit lengkap data ${emp.nama}`}
                          className="p-1.5 rounded text-slate-500 hover:text-teal-800 hover:bg-teal-50"
                          aria-label={`Edit data ${emp.nama}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintTarget({ emp, doc: 'biodata' })}
                          title={`Cetak biodata ${emp.nama}`}
                          className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                          aria-label={`Cetak biodata ${emp.nama}`}
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        {allowDelete && (
                          <button
                            type="button"
                            onClick={() => onDeleteEmployees([emp.id])}
                            title={`Hapus ${emp.nama}`}
                            className="p-1.5 rounded text-slate-400 hover:text-red-700 hover:bg-red-50"
                            aria-label={`Hapus ${emp.nama}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {visibleRows.length === 0 && (
                <tr>
                  <td colSpan={23} className="py-12 text-center text-slate-500">
                    Tidak ditemukan pegawai sesuai filter saat ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-600">
          <span className="tabular-nums">
            Menampilkan {visibleRows.length} dari {filtered.length} pegawai (Total basis data: {employees.length})
          </span>
          {pageSize > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white disabled:opacity-40"
              >
                Sebelumnya
              </button>
              <span className="font-mono tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Executive Profile Card Modal */}
      {profileEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4" role="dialog" aria-modal="true">
          <div className="bg-white max-w-2xl w-full rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-teal-900 text-white flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-extrabold">
                  <UserCheck className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold">{profileEmp.nama}</h3>
                  <p className="text-xs font-mono text-teal-100 tabular-nums">
                    NIP. {profileEmp.nip} · {profileEmp.statusKepegawaian}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileEmpId(null)}
                className="p-1.5 rounded-lg text-teal-100 hover:bg-white/10"
                aria-label="Tutup kartu profil"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <p className="text-slate-500">NIK / NPWP</p>
                  <p className="font-semibold font-mono text-slate-900 mt-0.5 tabular-nums">
                    {profileEmp.nik || '-'} / {profileEmp.npwp || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Tanggal Lahir / Umur</p>
                  <p className="font-semibold text-slate-900 mt-0.5 font-mono tabular-nums">
                    {formatIndoDate(profileEmp.tanggalLahir)}
                    {calculateAgeYears(profileEmp.tanggalLahir, cutOffDate) !== null
                      ? ` (${calculateAgeYears(profileEmp.tanggalLahir, cutOffDate)} th)`
                      : ''}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">SK Gaji Berkala Terakhir</p>
                  <p className="font-semibold text-slate-900 mt-0.5 font-mono tabular-nums">
                    {formatIndoDate(profileEmp.tmtKgbTerakhir)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Jabatan</p>
                  <p className="font-semibold text-slate-900 mt-0.5">{profileEmp.jabatan}</p>
                </div>
                <div>
                  <p className="text-slate-500">Pangkat / Golongan</p>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {profileEmp.pangkat} ({profileEmp.golRuang})
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Unit Penempatan</p>
                  <p className="font-semibold text-slate-900 mt-0.5">{profileEmp.tempatBertugas}</p>
                </div>
                <div>
                  <p className="text-slate-500">Pendidikan</p>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {profileEmp.pendidikan} · {profileEmp.jurusan}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Proyeksi Pensiun BUP</p>
                  <p className="font-semibold text-slate-900 mt-0.5 font-mono tabular-nums">
                    {formatIndoDate(getBupDate(profileEmp))} ({profileEmp.bupAge} thn)
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Gaji Pokok Terakhir</p>
                  <p className="font-semibold text-teal-800 mt-0.5 font-mono tabular-nums">
                    {formatCurrencyIdr(profileEmp.gajiPokok)}
                  </p>
                </div>
              </div>

              {/* Keterhubungan Peta Jabatan & Database Anjab-ABK Resmi */}
              {(() => {
                const matchedOfficial = findOfficialAnjabEntry(profileEmp.jabatan, profileEmp.tempatBertugas);
                const canOpenAbk = Boolean(onNavigate && canAccessSection(userRole, 'abk'));
                return (
                  <div className="rounded-xl border border-teal-200 bg-teal-50/60 px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 text-xs">
                    <div className="text-teal-950 min-w-0">
                      <span className="font-semibold">Peta Jabatan &amp; Anjab-ABK:</span>{' '}
                      {matchedOfficial ? (
                        <span>
                          Terhubung ({OFFICIAL_ANJAB_DECREE_REF} · KL {matchedOfficial.kelas_jabatan || '-'} · {matchedOfficial.tugas.length} uraian tugas · JAM 1.250)
                        </span>
                      ) : (
                        <span className="text-teal-800">
                          Terpetakan di unit {profileEmp.tempatBertugas} (Lembar Kerja 17 Butir siap dibuka).
                        </span>
                      )}
                    </div>
                    {canOpenAbk && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetJab = profileEmp.jabatan;
                          setProfileEmpId(null);
                          onNavigate?.('abk', undefined, targetJab);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800 shrink-0"
                      >
                        <FileSpreadsheet className="w-3 h-3" />
                        Buka di Peta Jabatan
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* Berkas Dukung, Hasil Scan & Google Drive Preview */}
              {(() => {
                const docSummary = getDocumentBadgeSummary(profileEmp);
                const hasFolder = Boolean(
                  profileEmp.driveFolderUrl && isValidDriveUrl(profileEmp.driveFolderUrl)
                );
                return (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-slate-800">
                        <FolderOpen className="w-4 h-4 text-teal-700" />
                        <span>
                          Arsip Berkas Dukung &amp; Validasi ({docSummary.total} Berkas)
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {hasFolder && (
                          <a
                            href={profileEmp.driveFolderUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Folder Drive
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const targetId = profileEmp.id;
                            setProfileEmpId(null);
                            setDocsViewerEmpId(targetId);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-teal-700 text-teal-800 font-semibold hover:bg-teal-50"
                        >
                          <Paperclip className="w-3 h-3" />
                          Lihat Berkas &amp; Scan
                        </button>
                      </div>
                    </div>
                    {docSummary.total > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {(profileEmp.dokumenPendukung || []).slice(0, 4).map((d) => (
                          <div
                            key={d.id}
                            className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                          >
                            {d.previewThumbDataUrl && (
                              <img
                                src={d.previewThumbDataUrl}
                                alt={d.namaBerkas}
                                className="w-6 h-6 rounded object-cover"
                              />
                            )}
                            <span className="font-medium text-slate-800 max-w-[140px] truncate">
                              {d.kategoriDokumen}
                            </span>
                            {d.scanResult && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  d.scanResult.statusKecocokan === 'Cocok'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : d.scanResult.statusKecocokan === 'Tidak Sesuai'
                                      ? 'bg-red-100 text-red-800'
                                      : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {d.scanResult.statusKecocokan}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-500">
                        Belum ada berkas SK KGB, Izin Belajar, atau Cuti yang diunggah. Klik Edit Data Lengkap untuk menambahkan berkas.
                      </p>
                    )}
                  </div>
                );
              })()}

              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-700 mb-2">Generator Cetak Dokumen Resmi (A4)</p>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ['biodata', 'Biodata Pegawai'],
                        ['sppt', 'Surat SPPT'],
                        ['spmt', 'Surat SPMT'],
                        ['nota_kgb', 'Nota KGB'],
                      ] as [PrintDocType, string][]
                    ).map(([doc, label]) => (
                      <button
                        key={doc}
                        type="button"
                        onClick={() => setPrintTarget({ emp: profileEmp, doc })}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-teal-700 text-teal-800 text-xs font-semibold hover:bg-teal-50"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const target = profileEmp;
                    setProfileEmpId(null);
                    openEditModal(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 self-end"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Data Lengkap
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full Structured Row Edit Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-employee-title"
        >
          <form
            onSubmit={handleEditSubmit}
            className="bg-white max-w-4xl w-full rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] my-auto"
          >
            {/* Sticky Modal Header */}
            <div className="px-6 py-4 bg-teal-900 text-white flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 id="edit-employee-title" className="text-sm sm:text-base font-bold truncate">
                    Edit Data Pegawai · {editForm.nama || editTarget.nama}
                  </h3>
                  <p className="text-[11px] text-teal-100 font-mono truncate">
                    NIP. {editForm.nip || editTarget.nip} · Kelengkapan Data:{' '}
                    <span className="text-amber-300 font-bold">
                      {calculateDataCompleteness({ ...editTarget, ...editForm } as Employee)}%
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-1.5 rounded-lg text-teal-100 hover:bg-white/10 hover:text-white shrink-0"
                aria-label="Tutup kotak pengeditan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Structured Sections matching Table Columns */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-6 text-xs">
              {/* Bagian 1: Identitas & Status */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <h4 className="font-bold text-teal-900 uppercase tracking-wide text-[11px]">
                    1. Identitas &amp; Status Kepegawaian (Kolom 1–5)
                  </h4>
                  <span className="text-[11px] text-slate-500">Wajib diisi lengkap</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">1. No. Urut</label>
                    <input
                      type="number"
                      min={1}
                      value={editForm.no ?? ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, no: Number(e.target.value) }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">2. Nama Pegawai *</label>
                    <input
                      required
                      type="text"
                      value={editForm.nama || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, nama: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-medium"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Status Kepegawaian</label>
                    <select
                      value={editForm.statusKepegawaian || 'PNS'}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, statusKepegawaian: e.target.value as EmployeeStatus }))
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="PNS">PNS</option>
                      <option value="CPNS">CPNS</option>
                      <option value="PPPK">PPPK</option>
                      <option value="Non-ASN">Non-ASN</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">3. Tanggal Lahir</label>
                    <input
                      type="date"
                      value={editForm.tanggalLahir || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, tanggalLahir: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                    <p className="text-[10px] text-teal-800 font-medium mt-0.5 tabular-nums">
                      Umur: {calculateAgeYears(editForm.tanggalLahir || '', cutOffDate) ?? '-'} Tahun
                    </p>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">4. Jenis Kelamin</label>
                    <select
                      value={editForm.jenisKelamin || 'L'}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, jenisKelamin: e.target.value as 'L' | 'P' }))
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="L">L (Laki-laki)</option>
                      <option value="P">P (Perempuan)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">5. NIP / NIPPPK / Kode</label>
                    <input
                      type="text"
                      value={editForm.nip || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, nip: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">No. Telepon / HP</label>
                    <input
                      type="text"
                      placeholder="08..."
                      value={editForm.telepon || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, telepon: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">NIK (16 Digit)</label>
                    <input
                      type="text"
                      maxLength={32}
                      placeholder="5301..."
                      value={editForm.nik || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, nik: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">NPWP</label>
                    <input
                      type="text"
                      maxLength={40}
                      placeholder="Nomor NPWP"
                      value={editForm.npwp || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, npwp: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Bagian 2: Kepangkatan, Jabatan & Pendidikan */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <h4 className="font-bold text-teal-900 uppercase tracking-wide text-[11px]">
                    2. Kepangkatan, Jabatan &amp; Pendidikan (Kolom 6–11)
                  </h4>
                  <span className="text-[11px] text-slate-500">Terhubung otomatis ke ABK &amp; DUK</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">7. Gol. Ruang</label>
                    <input
                      type="text"
                      list="golongan-catalog-list"
                      value={editForm.golRuang || ''}
                      onChange={(e) => {
                        const nextGol = e.target.value;
                        const mappedPangkat = PANGKAT_BY_GOLONGAN[nextGol.trim()];
                        setEditForm((f) => ({
                          ...f,
                          golRuang: nextGol,
                          ...(mappedPangkat ? { pangkat: mappedPangkat } : {}),
                        }));
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">6. Pangkat</label>
                    <input
                      type="text"
                      value={editForm.pangkat || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, pangkat: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">11. TMT CPNS / PPPK</label>
                    <input
                      type="date"
                      value={editForm.tmtCpns || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, tmtCpns: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-1">
                    <label className="block font-semibold text-slate-700 mb-1">8. Jabatan</label>
                    <input
                      type="text"
                      list="jabatan-catalog-list"
                      placeholder="Pilih dari katalog atau ketik..."
                      value={editForm.jabatan || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, jabatan: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                    {(() => {
                      const official = findOfficialAnjabEntry(
                        editForm.jabatan || '',
                        editForm.tempatBertugas || editTarget.tempatBertugas
                      );
                      if (!official) return null;
                      return (
                        <p className="mt-1 text-[11px] text-teal-800">
                          Terhubung {OFFICIAL_ANJAB_DECREE_REF} · KL {official.kelas_jabatan || '-'} · {official.tugas.length} tugas · JAM 1.250
                        </p>
                      );
                    })()}
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">9. Pendidikan</label>
                    <input
                      type="text"
                      placeholder="Contoh: D3 / S1 / S1 Profesi"
                      value={editForm.pendidikan || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, pendidikan: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">10. Jurusan</label>
                    <input
                      type="text"
                      value={editForm.jurusan || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, jurusan: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Bagian 3: Penempatan, Tugas Belajar, SPPT & Keterangan */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <h4 className="font-bold text-teal-900 uppercase tracking-wide text-[11px]">
                    3. Penugasan, Tugas Belajar, SPPT &amp; Keterangan (Kolom 12–16)
                  </h4>
                  <span className="text-[11px] text-slate-500">Memengaruhi hitungan ABK riil</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">15. Tempat Bertugas</label>
                    {assignedUnit ? (
                      <input
                        type="text"
                        readOnly
                        value={assignedUnit}
                        className="w-full px-3 py-2 border border-teal-200 rounded-lg bg-teal-50 text-teal-900 font-semibold"
                      />
                    ) : (
                      <select
                        aria-label="Tempat Bertugas"
                        value={editForm.tempatBertugas || editTarget.tempatBertugas}
                        onChange={(e) => setEditForm((f) => ({ ...f, tempatBertugas: e.target.value }))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        {(editForm.tempatBertugas || editTarget.tempatBertugas) &&
                          !UNITS.some((u) => u.name === (editForm.tempatBertugas || editTarget.tempatBertugas)) && (
                            <option value={editForm.tempatBertugas || editTarget.tempatBertugas}>
                              {editForm.tempatBertugas || editTarget.tempatBertugas} (Unit Impor)
                            </option>
                          )}
                        {UNITS.map((u) => (
                          <option key={u.id} value={u.name}>{u.name}</option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-slate-700">12a. Tugas Belajar Mulai</label>
                      {(editForm.tubelMulai || editForm.tubelSelesai) && (
                        <button
                          type="button"
                          onClick={() => setEditForm((f) => ({ ...f, tubelMulai: '', tubelSelesai: '' }))}
                          className="text-[10px] font-semibold text-red-600 hover:underline"
                        >
                          Kosongkan Tubel
                        </button>
                      )}
                    </div>
                    <input
                      type="date"
                      value={editForm.tubelMulai || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, tubelMulai: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">12b. Tugas Belajar Selesai</label>
                    <input
                      type="date"
                      value={editForm.tubelSelesai || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, tubelSelesai: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-slate-700">13. Tanggal SPPT</label>
                      {(editForm.spptTanggal || editForm.spptAsal) && (
                        <button
                          type="button"
                          onClick={() => setEditForm((f) => ({ ...f, spptTanggal: '', spptAsal: '' }))}
                          className="text-[10px] font-semibold text-red-600 hover:underline"
                        >
                          Kosongkan SPPT
                        </button>
                      )}
                    </div>
                    <input
                      type="date"
                      value={editForm.spptTanggal || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, spptTanggal: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">14. SPPT Asal OPD/UPTD / Puskesmas</label>
                    <input
                      type="text"
                      list="unit-catalog-list"
                      placeholder="Kosongkan jika bukan penugasan SPPT"
                      value={editForm.spptAsal || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, spptAsal: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block font-semibold text-slate-700 mb-1">16. Keterangan</label>
                    <textarea
                      rows={2}
                      placeholder="Catatan resmi kepegawaian..."
                      value={editForm.keterangan || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, keterangan: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Bagian 4: Data Operasional KGB, STR, Kontrak & BUP */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <h4 className="font-bold text-teal-900 uppercase tracking-wide text-[11px]">
                    4. Data Operasional KGB, KP, STR, Kontrak &amp; Pensiun (Terhubung ke Radar &amp; Keuangan)
                  </h4>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Usia Batas Pensiun (BUP)</label>
                    <select
                      value={editForm.bupAge || 58}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, bupAge: Number(e.target.value) === 60 ? 60 : 58 }))
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value={58}>58 Tahun (Pelaksana / JF Terampil–Muda)</option>
                      <option value={60}>60 Tahun (Struktural / Madya / Dokter)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Gaji Pokok Terakhir (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={editForm.gajiPokok ?? 0}
                      onChange={(e) => setEditForm((f) => ({ ...f, gajiPokok: Number(e.target.value) }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono tabular-nums"
                    />
                    <p className="text-[10px] text-teal-800 font-medium mt-0.5 tabular-nums">
                      {formatCurrencyIdr(Number(editForm.gajiPokok) || 0)}
                    </p>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">SK Gaji Berkala (TMT KGB Terakhir)</label>
                    <input
                      type="date"
                      value={editForm.tmtKgbTerakhir || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, tmtKgbTerakhir: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">TMT Pangkat Terakhir</label>
                    <input
                      type="date"
                      value={editForm.tmtPangkatTerakhir || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, tmtPangkatTerakhir: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">STR Berlaku Sampai (Nakes)</label>
                    <input
                      type="date"
                      value={editForm.strBerlakuSampai || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, strBerlakuSampai: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Kontrak PPPK Berakhir</label>
                    <input
                      type="date"
                      value={editForm.kontrakBerakhir || ''}
                      onChange={(e) => setEditForm((f) => ({ ...f, kontrakBerakhir: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Bagian 5: Berkas Dukung, Tautan Google Drive & Mesin Scan Validator */}
              <SupportingDocsEditorSection
                employee={editTarget}
                formState={editForm}
                onChangeForm={setEditForm}
                onToast={onToast}
              />
            </div>

            {/* Sticky Modal Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <p className="text-[11px] text-slate-500">
                Perubahan otomatis tersimpan ke Master Pegawai, ABK &amp; Radar Peringatan Dini.
              </p>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 transition-colors"
                >
                  Simpan Perubahan
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Add Employee Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 overflow-y-auto" role="dialog" aria-modal="true">
          <form
            onSubmit={handleAddSubmit}
            className="bg-white max-w-2xl w-full rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Tambah Data Pegawai Baru</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="p-1 text-slate-400 hover:text-slate-700" aria-label="Tutup">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nama Pegawai *</label>
                <input
                  required
                  type="text"
                  value={addForm.nama || ''}
                  onChange={(e) => setAddForm((f) => ({ ...f, nama: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">NIP / NIPPPK</label>
                <input
                  type="text"
                  value={addForm.nip || ''}
                  onChange={(e) => setAddForm((f) => ({ ...f, nip: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">NIK (16 Digit)</label>
                <input
                  type="text"
                  maxLength={32}
                  placeholder="5301..."
                  value={addForm.nik || ''}
                  onChange={(e) => setAddForm((f) => ({ ...f, nik: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">NPWP</label>
                <input
                  type="text"
                  maxLength={40}
                  placeholder="Nomor NPWP"
                  value={addForm.npwp || ''}
                  onChange={(e) => setAddForm((f) => ({ ...f, npwp: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tanggal Lahir</label>
                <input
                  type="date"
                  value={addForm.tanggalLahir || ''}
                  onChange={(e) => setAddForm((f) => ({ ...f, tanggalLahir: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
                <p className="text-[10px] text-teal-800 mt-0.5 tabular-nums">
                  Umur: {calculateAgeYears(addForm.tanggalLahir || '', cutOffDate) ?? '-'} Tahun
                </p>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Jenis Kelamin</label>
                <select
                  value={addForm.jenisKelamin || 'L'}
                  onChange={(e) => setAddForm((f) => ({ ...f, jenisKelamin: e.target.value as 'L' | 'P' }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Status Kepegawaian</label>
                <select
                  value={addForm.statusKepegawaian || 'PNS'}
                  onChange={(e) => {
                    const nextStatus = e.target.value as EmployeeStatus;
                    setAddForm((f) => {
                      const nextGol =
                        nextStatus === 'PPPK' && (!f.golRuang || f.golRuang.includes('/'))
                          ? 'IX'
                          : nextStatus === 'PNS' && f.golRuang && !f.golRuang.includes('/')
                            ? 'III/a'
                            : f.golRuang || (nextStatus === 'PPPK' ? 'IX' : 'III/a');
                      return {
                        ...f,
                        statusKepegawaian: nextStatus,
                        golRuang: nextGol,
                        pangkat: PANGKAT_BY_GOLONGAN[nextGol] || f.pangkat,
                        gajiPokok: addSalaryTouched
                          ? f.gajiPokok
                          : getDefaultSalaryByGolongan(nextGol, nextStatus, 0),
                      };
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="PNS">PNS</option>
                  <option value="CPNS">CPNS</option>
                  <option value="PPPK">PPPK</option>
                  <option value="Non-ASN">Non-ASN</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Gol. Ruang</label>
                <input
                  type="text"
                  list="golongan-catalog-list"
                  value={addForm.golRuang || ''}
                  onChange={(e) => {
                    const nextGol = e.target.value;
                    setAddForm((f) => ({
                      ...f,
                      golRuang: nextGol,
                      pangkat: PANGKAT_BY_GOLONGAN[nextGol.trim()] || f.pangkat,
                      gajiPokok: addSalaryTouched
                        ? f.gajiPokok
                        : getDefaultSalaryByGolongan(nextGol, f.statusKepegawaian || 'PNS', 0),
                    }));
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Gaji Pokok Terakhir (Rp)</label>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={addForm.gajiPokok ?? 0}
                  onChange={(e) => {
                    setAddSalaryTouched(true);
                    setAddForm((f) => ({ ...f, gajiPokok: Number(e.target.value) }));
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                />
                <p className="text-[10px] text-teal-800 font-medium mt-0.5 tabular-nums">
                  {formatCurrencyIdr(Number(addForm.gajiPokok) || 0)}
                  {(() => {
                    const mat = getSalaryMatrixEntry(addForm.golRuang || '', addForm.statusKepegawaian);
                    return mat ? ` · Acuan ${mat.regulation}` : '';
                  })()}
                </p>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Jabatan</label>
                <input
                  type="text"
                  list="jabatan-catalog-list"
                  placeholder="Pilih dari katalog atau ketik..."
                  value={addForm.jabatan || ''}
                  onChange={(e) => setAddForm((f) => ({ ...f, jabatan: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
                {(() => {
                  const official = findOfficialAnjabEntry(addForm.jabatan || '', addForm.tempatBertugas);
                  if (!official) return null;
                  return (
                    <p className="mt-1 text-[11px] text-teal-800">
                      Terhubung {OFFICIAL_ANJAB_DECREE_REF} · KL {official.kelas_jabatan || '-'} · {official.tugas.length} tugas · JAM 1.250
                    </p>
                  );
                })()}
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">SK Gaji Berkala Terakhir</label>
                <input
                  type="date"
                  value={addForm.tmtKgbTerakhir || ''}
                  onChange={(e) => setAddForm((f) => ({ ...f, tmtKgbTerakhir: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tempat Bertugas</label>
                {assignedUnit ? (
                  <input
                    type="text"
                    readOnly
                    value={assignedUnit}
                    className="w-full px-3 py-2 border border-teal-200 rounded-lg bg-teal-50 text-teal-900 font-semibold"
                  />
                ) : (
                  <select
                    value={addForm.tempatBertugas || 'Puskesmas Tarus'}
                    onChange={(e) => setAddForm((f) => ({ ...f, tempatBertugas: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {UNITS.map((u) => (
                      <option key={u.id} value={u.name}>{u.name}</option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">TMT CPNS / PPPK</label>
                <input
                  type="date"
                  value={addForm.tmtCpns || ''}
                  onChange={(e) => setAddForm((f) => ({ ...f, tmtCpns: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Pendidikan</label>
                <input
                  type="text"
                  value={addForm.pendidikan || ''}
                  onChange={(e) => setAddForm((f) => ({ ...f, pendidikan: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Jurusan</label>
                <input
                  type="text"
                  value={addForm.jurusan || ''}
                  onChange={(e) => setAddForm((f) => ({ ...f, jurusan: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Mulai Tugas Belajar (Opsional)</label>
                <input
                  type="date"
                  value={addForm.tubelMulai || ''}
                  onChange={(e) => setAddForm((f) => ({ ...f, tubelMulai: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Selesai Tugas Belajar</label>
                <input
                  type="date"
                  value={addForm.tubelSelesai || ''}
                  onChange={(e) => setAddForm((f) => ({ ...f, tubelSelesai: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tanggal SPPT (Opsional)</label>
                <input
                  type="date"
                  value={addForm.spptTanggal || ''}
                  onChange={(e) => setAddForm((f) => ({ ...f, spptTanggal: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">SPPT Asal OPD/UPTD</label>
                <input
                  type="text"
                  list="unit-catalog-list"
                  placeholder="Kosongkan jika bukan SPPT"
                  value={addForm.spptAsal || ''}
                  onChange={(e) => setAddForm((f) => ({ ...f, spptAsal: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 text-xs font-medium text-slate-600">
                Batal
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800">
                Simpan Pegawai
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk SPPT Modal */}
      {showBulkSpptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4" role="dialog" aria-modal="true">
          <div className="bg-white max-w-md w-full rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              Terbitkan SPPT Massal ({selectedIds.length} pegawai)
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Unit Tujuan Baru</label>
                <select
                  value={bulkUnit}
                  onChange={(e) => setBulkUnit(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {UNITS.map((u) => (
                    <option key={u.id} value={u.name}>{u.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tanggal SPPT</label>
                <input
                  type="date"
                  value={bulkDate}
                  onChange={(e) => setBulkDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowBulkSpptModal(false)} className="px-3 py-2 text-xs text-slate-600">
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onBulkSppt(selectedIds, bulkUnit, bulkDate);
                  setSelectedIds([]);
                  setShowBulkSpptModal(false);
                }}
                className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
              >
                Terapkan SPPT Massal
              </button>
            </div>
          </div>
        </div>
      )}

      {showDeleteAllModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-all-title"
        >
          <div className="bg-white max-w-md w-full rounded-2xl border border-red-200 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-red-50 border-b border-red-200 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <h3 id="delete-all-title" className="text-sm font-bold text-red-900">
                    Hapus Semua Data Master Pegawai
                  </h3>
                  <p className="text-[11px] text-red-700 mt-0.5">
                    Tindakan permanen · Khusus Super Admin
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteAllModal(false)}
                className="p-1 rounded text-red-400 hover:text-red-700"
                aria-label="Tutup dialog hapus semua"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs text-slate-700">
              <p className="leading-relaxed">
                Anda akan menghapus seluruh <strong className="text-red-700 tabular-nums">{employees.length}</strong> data
                pegawai dari Dinas Kesehatan Induk, UPTD Labkesda, hingga seluruh Puskesmas dan Pustu.
                Perhitungan ABK, radar peringatan dini, dan daftar KGB akan menjadi kosong sampai Anda mengimpor data baru.
              </p>
              <button
                type="button"
                onClick={() => {
                  exportEmployeesRoundTrip(employees);
                  onToast('Cadangan Excel 16 kolom berhasil diunduh.');
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-teal-700 text-teal-800 font-semibold hover:bg-teal-50"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh Backup Excel 16 Kolom Dulu
              </button>
              <div>
                <label htmlFor="confirm-delete-all" className="block font-semibold text-slate-800 mb-1.5">
                  Ketik <span className="font-mono text-red-700">HAPUS SEMUA</span> untuk konfirmasi:
                </label>
                <input
                  id="confirm-delete-all"
                  type="text"
                  autoComplete="off"
                  placeholder="HAPUS SEMUA"
                  value={deleteAllConfirmText}
                  onChange={(e) => setDeleteAllConfirmText(e.target.value)}
                  className="w-full px-3 py-2 border border-red-300 rounded-lg font-mono text-xs focus:outline-none focus:ring-2 focus:ring-red-600/20 focus:border-red-600"
                />
              </div>
            </div>
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteAllModal(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-200/70"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleteAllConfirmText.trim().toUpperCase() !== 'HAPUS SEMUA'}
                onClick={() => {
                  onDeleteAllEmployees();
                  setSelectedIds([]);
                  setDeleteAllConfirmText('');
                  setShowDeleteAllModal(false);
                }}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Kosongkan Seluruh Data
              </button>
            </div>
          </div>
        </div>
      )}

      <datalist id="jabatan-catalog-list">
        {jabatanOptions.map((jab) => (
          <option key={jab} value={jab} />
        ))}
      </datalist>

      <datalist id="golongan-catalog-list">
        {GOLONGAN_ORDER.map((gol) => (
          <option key={gol} value={gol}>
            {PANGKAT_BY_GOLONGAN[gol] ? `${gol} (${PANGKAT_BY_GOLONGAN[gol]})` : gol}
          </option>
        ))}
      </datalist>

      <datalist id="unit-catalog-list">
        {UNITS.map((u) => (
          <option key={u.id} value={u.name} />
        ))}
      </datalist>

      {printTarget && (
        <PrintDocumentModal
          employee={printTarget.emp}
          docType={printTarget.doc}
          settings={settings}
          onClose={() => setPrintTarget(null)}
        />
      )}

      {docsViewerEmp && (
        <SupportingDocsModal
          employee={docsViewerEmp}
          onClose={() => setDocsViewerEmpId(null)}
          onOpenEdit={(emp) => openEditModal(emp)}
        />
      )}
    </div>
  );
};
