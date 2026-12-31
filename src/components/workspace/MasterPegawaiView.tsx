import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Check,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { AppSettings, ClusterType, Employee, EmployeeStatus, UserRole } from '../../types';
import { UNITS } from '../../data/units';
import { JABATAN_CATALOG } from '../../data/jabatanCatalog';
import { canDeleteAllEmployees, canDeleteEmployees } from '../../utils/rbac';
import {
  calculateDataCompleteness,
  findDuplicateEmployeeIds,
  formatCurrencyIdr,
  formatIndoDate,
  getBupDate,
  getEmployeeCluster,
  isTubelActive,
  PANGKAT_BY_GOLONGAN,
} from '../../utils/calculations';
import {
  downloadExcelTemplate,
  exportDukExcel,
  exportEmployeesRoundTrip,
  importEmployeesFromExcel,
} from '../../utils/excel';
import { PrintDocType, PrintDocumentModal } from '../modals/PrintDocumentModal';

interface MasterPegawaiViewProps {
  employees: Employee[];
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
  onToast: (msg: string) => void;
}

type SortKey = 'no' | 'nama' | 'golRuang' | 'jabatan' | 'tempatBertugas' | 'tmtCpns';

const EMPTY_FORM = (): Partial<Employee> => ({
  nama: '',
  tanggalLahir: '1990-01-01',
  jenisKelamin: 'L',
  nip: '',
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
  gajiPokok: 2903600,
  telepon: '',
});

export const MasterPegawaiView: React.FC<MasterPegawaiViewProps> = ({
  employees,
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

  // Inline quick edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [inlineDraft, setInlineDraft] = useState<Partial<Employee>>({});

  // Modals
  const [profileEmp, setProfileEmp] = useState<Employee | null>(null);
  const [printTarget, setPrintTarget] = useState<{ emp: Employee; doc: PrintDocType } | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState<Partial<Employee>>(() => ({
    ...EMPTY_FORM(),
    tempatBertugas: assignedUnit || 'Puskesmas Tarus',
  }));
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

  const jabatanOptions = useMemo(() => {
    const merged = new Set<string>(JABATAN_CATALOG);
    employees.forEach((e) => {
      if (e.jabatan?.trim()) merged.add(e.jabatan.trim());
    });
    return Array.from(merged).sort((a, b) => a.localeCompare(b));
  }, [employees]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = employees.filter((e) => {
      if (filterCluster !== 'ALL' && getEmployeeCluster(e.tempatBertugas) !== filterCluster) return false;
      if (filterUnit !== 'ALL' && e.tempatBertugas !== filterUnit) return false;
      if (filterStatus !== 'ALL' && e.statusKepegawaian !== filterStatus) return false;
      if (filterJabatan !== 'ALL' && e.jabatan.trim().toLowerCase() !== filterJabatan.toLowerCase()) return false;
      if (!q) return true;
      return (
        e.nama.toLowerCase().includes(q) ||
        e.nip.toLowerCase().includes(q) ||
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

  const startInlineEdit = (emp: Employee) => {
    setEditingId(emp.id);
    setInlineDraft({
      jabatan: emp.jabatan,
      golRuang: emp.golRuang,
      tubelMulai: emp.tubelMulai,
      tubelSelesai: emp.tubelSelesai,
      tempatBertugas: emp.tempatBertugas,
    });
  };

  const saveInlineEdit = (id: string) => {
    const gol = inlineDraft.golRuang || '-';
    onUpdateEmployee(
      id,
      {
        ...inlineDraft,
        ...(assignedUnit ? { tempatBertugas: assignedUnit } : {}),
        pangkat: PANGKAT_BY_GOLONGAN[gol] || undefined,
      },
      'Edit cepat inline Master Pegawai'
    );
    setEditingId(null);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const res = await importEmployeesFromExcel(file, employees.length + 1);
      if (res.employees.length === 0) {
        setImportError('Tidak ada baris pegawai valid ditemukan dalam berkas Excel. Pastikan data dimulai di baris ke-2 di bawah header standar 16 kolom.');
        onToast('Tidak ada baris pegawai valid ditemukan dalam berkas Excel.');
      } else {
        onImportEmployees(res.employees, res.sheetName);
        onToast(`Berhasil mengimpor ${res.employees.length} pegawai dari sheet "${res.sheetName}" (${res.skipped} dilewati).`);
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Gagal membaca berkas Excel. Pastikan format .xlsx/.xls/.csv sesuai Template 16 Kolom resmi.';
      setImportError(msg);
      onToast('Impor ditolak: format kolom tidak sesuai template resmi.');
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
      tmtKgbTerakhir: addForm.tmtKgbTerakhir || cutOffDate,
      tmtPangkatTerakhir: addForm.tmtPangkatTerakhir || cutOffDate,
      strBerlakuSampai: addForm.strBerlakuSampai || '',
      kontrakBerakhir: addForm.kontrakBerakhir || '',
      gajiPokok: Number(addForm.gajiPokok) || 2903600,
      telepon: addForm.telepon || '',
    };
    onAddEmployee(newEmp);
    setShowAddModal(false);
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
              Impor Excel (16 Kolom)
            </button>
            <button
              type="button"
              onClick={() => {
                exportEmployeesRoundTrip(filtered);
                onToast(`Diekspor ${filtered.length} pegawai ke format 16 kolom standar (.xlsx).`);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor 16 Kolom
            </button>
            <button
              type="button"
              onClick={() => exportDukExcel(employees)}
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
              Unduh Template 16 Kolom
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

        {/* Strict Excel Import Error Banner */}
        {importError && (
          <div
            role="alert"
            className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900"
          >
            <div className="flex items-start gap-2.5 flex-1 min-w-[240px]">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Validasi Impor Excel Ditolak</p>
                <p className="text-red-800 leading-relaxed">{importError}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={downloadExcelTemplate}
                className="px-3 py-1.5 rounded-md bg-white border border-red-300 text-red-800 font-semibold hover:bg-red-100"
              >
                Unduh Template 16 Kolom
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
              placeholder="Cari nama, NIP, jabatan, jurusan, unit..."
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

      {/* 16 Standard Columns Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto table-scroll">
          <table className="w-full text-left border-collapse text-xs min-w-[1750px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 whitespace-nowrap">
                <th className="py-3 px-3 w-10">
                  <input
                    type="checkbox"
                    aria-label="Pilih semua baris tampil"
                    checked={visibleRows.length > 0 && visibleRows.every((r) => selectedIds.includes(r.id))}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th className="py-3 px-3 cursor-pointer" onClick={() => toggleSort('no')}>
                  <span className="inline-flex items-center gap-1">No <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="py-3 px-3 cursor-pointer" onClick={() => toggleSort('nama')}>
                  <span className="inline-flex items-center gap-1">Nama Pegawai <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="py-3 px-3">Tanggal Lahir</th>
                <th className="py-3 px-3">JK</th>
                <th className="py-3 px-3">NIP / Kode</th>
                <th className="py-3 px-3">Pangkat</th>
                <th className="py-3 px-3 cursor-pointer" onClick={() => toggleSort('golRuang')}>
                  <span className="inline-flex items-center gap-1">Gol.Ruang <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="py-3 px-3 cursor-pointer" onClick={() => toggleSort('jabatan')}>
                  <span className="inline-flex items-center gap-1">Jabatan <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="py-3 px-3">Pendidikan</th>
                <th className="py-3 px-3">Jurusan</th>
                <th className="py-3 px-3 cursor-pointer" onClick={() => toggleSort('tmtCpns')}>
                  TMT CPNS/PPPK
                </th>
                <th className="py-3 px-3">Tugas Belajar (Mulai &amp; Selesai)</th>
                <th className="py-3 px-3">SPPT (Tgl &amp; Asal)</th>
                <th className="py-3 px-3 cursor-pointer" onClick={() => toggleSort('tempatBertugas')}>
                  Tempat Bertugas
                </th>
                <th className="py-3 px-3">Keterangan</th>
                <th className="py-3 px-3 text-right sticky right-0 bg-slate-50 border-l border-slate-200">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleRows.map((emp, idx) => {
                const isEditing = editingId === emp.id;
                const tubelActive = isTubelActive(emp, cutOffDate);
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
                        onClick={() => setProfileEmp(emp)}
                        className="font-semibold text-teal-900 hover:underline text-left"
                      >
                        {emp.nama}
                      </button>
                      <span className="block text-[11px] text-slate-500">
                        {emp.statusKepegawaian}
                        {tubelActive ? ' · Tubel Aktif' : ''}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {formatIndoDate(emp.tanggalLahir)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{emp.jenisKelamin}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {emp.nip}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">{emp.pangkat}</td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                      {isEditing ? (
                        <input
                          type="text"
                          value={inlineDraft.golRuang || ''}
                          onChange={(e) => setInlineDraft((d) => ({ ...d, golRuang: e.target.value }))}
                          className="w-16 px-1.5 py-0.5 border border-teal-600 rounded text-xs font-mono"
                        />
                      ) : (
                        emp.golRuang
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-800">
                      {isEditing ? (
                        <input
                          type="text"
                          list="jabatan-catalog-list"
                          value={inlineDraft.jabatan || ''}
                          onChange={(e) => setInlineDraft((d) => ({ ...d, jabatan: e.target.value }))}
                          className="w-48 px-1.5 py-0.5 border border-teal-600 rounded text-xs"
                        />
                      ) : (
                        emp.jabatan
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">{emp.pendidikan}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">{emp.jurusan}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700">
                      {formatIndoDate(emp.tmtCpns)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {isEditing ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="date"
                            aria-label="Mulai Tubel"
                            value={inlineDraft.tubelMulai || ''}
                            onChange={(e) => setInlineDraft((d) => ({ ...d, tubelMulai: e.target.value }))}
                            className="px-1 py-0.5 border border-teal-600 rounded text-[11px]"
                          />
                          <input
                            type="date"
                            aria-label="Selesai Tubel"
                            value={inlineDraft.tubelSelesai || ''}
                            onChange={(e) => setInlineDraft((d) => ({ ...d, tubelSelesai: e.target.value }))}
                            className="px-1 py-0.5 border border-teal-600 rounded text-[11px]"
                          />
                        </div>
                      ) : emp.tubelMulai ? (
                        <span className={tubelActive ? 'text-amber-800 font-semibold' : 'text-slate-600'}>
                          {formatIndoDate(emp.tubelMulai)} s.d. {formatIndoDate(emp.tubelSelesai)}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                      {emp.spptTanggal || emp.spptAsal ? (
                        <span>
                          {formatIndoDate(emp.spptTanggal)} · {emp.spptAsal || '-'}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-800">
                      {isEditing ? (
                        assignedUnit ? (
                          <span className="text-xs font-semibold text-teal-800">{assignedUnit}</span>
                        ) : (
                          <select
                            aria-label="Unit penempatan"
                            value={inlineDraft.tempatBertugas || emp.tempatBertugas}
                            onChange={(e) => setInlineDraft((d) => ({ ...d, tempatBertugas: e.target.value }))}
                            className="px-1.5 py-0.5 border border-teal-600 rounded text-xs"
                          >
                            {UNITS.map((u) => (
                              <option key={u.id} value={u.name}>{u.name}</option>
                            ))}
                          </select>
                        )
                      ) : (
                        emp.tempatBertugas
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 max-w-[200px] truncate">{emp.keterangan || '-'}</td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap sticky right-0 bg-white border-l border-slate-100">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => saveInlineEdit(emp.id)}
                            className="p-1.5 rounded bg-teal-700 text-white hover:bg-teal-800"
                            aria-label={`Simpan perubahan ${emp.nama}`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="p-1.5 rounded border border-slate-300 text-slate-600 hover:bg-slate-100"
                            aria-label="Batal edit inline"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startInlineEdit(emp)}
                            className="p-1.5 rounded text-slate-500 hover:text-teal-800 hover:bg-teal-50"
                            aria-label={`Edit cepat ${emp.nama}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPrintTarget({ emp, doc: 'biodata' })}
                            className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                            aria-label={`Cetak biodata ${emp.nama}`}
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {allowDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteEmployees([emp.id])}
                              className="p-1.5 rounded text-slate-400 hover:text-red-700 hover:bg-red-50"
                              aria-label={`Hapus ${emp.nama}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {visibleRows.length === 0 && (
                <tr>
                  <td colSpan={17} className="py-12 text-center text-slate-500">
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
                onClick={() => setProfileEmp(null)}
                className="p-1.5 rounded-lg text-teal-100 hover:bg-white/10"
                aria-label="Tutup kartu profil"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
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

              <div className="pt-4 border-t border-slate-200">
                <p className="text-xs font-semibold text-slate-700 mb-2.5">Generator Cetak Dokumen Resmi (A4)</p>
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
            </div>
          </div>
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
              <h3 className="text-sm font-bold text-slate-900">Tambah Data Pegawai Baru (16 Kolom)</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="p-1 text-slate-400 hover:text-slate-700" aria-label="Tutup">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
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
                <label className="block font-medium text-slate-700 mb-1">Tanggal Lahir</label>
                <input
                  type="date"
                  value={addForm.tanggalLahir || ''}
                  onChange={(e) => setAddForm((f) => ({ ...f, tanggalLahir: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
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
                  onChange={(e) => setAddForm((f) => ({ ...f, statusKepegawaian: e.target.value as EmployeeStatus }))}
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
                  value={addForm.golRuang || ''}
                  onChange={(e) => setAddForm((f) => ({ ...f, golRuang: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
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

      {printTarget && (
        <PrintDocumentModal
          employee={printTarget.emp}
          docType={printTarget.doc}
          settings={settings}
          onClose={() => setPrintTarget(null)}
        />
      )}
    </div>
  );
};
