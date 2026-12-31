import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  FileCheck2,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  ScanSearch,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DocumentCategory,
  DocumentScanResult,
  Employee,
  SupportingDocument,
} from '../../types';
import { formatCurrencyIdr, formatIndoDate } from '../../utils/calculations';
import {
  compressImageThumbnail,
  deleteLocalDocPreview,
  fileToDataUrl,
  getLocalDocPreview,
  saveLocalDocPreview,
} from '../../utils/documentPreviewStore';
import {
  buildDriveFolderSpec,
  calculateDocumentDuration,
  getImpactedPandawaMenus,
  isValidDriveUrl,
  mapScanToEmployeePatch,
  normalizeDriveUrl,
  reconcileScanResultWithEmployee,
} from '../../utils/driveEcosystem';
import { scanDocumentWithAI } from '../../services/documentScanner';

const CATEGORIES: DocumentCategory[] = [
  'SK CPNS/PPPK',
  'SK KGB',
  'SK Pangkat',
  'SK Mutasi/SPPT',
  'Izin/Tugas Belajar',
  'Surat Cuti',
  'STR/SIP',
  'Lainnya',
];

const PATCH_FIELD_LABELS: Partial<Record<keyof Employee, string>> = {
  tanggalLahir: 'Tanggal Lahir',
  jenisKelamin: 'Jenis Kelamin',
  statusKepegawaian: 'Status Kepegawaian',
  tmtCpns: 'TMT CPNS/PPPK',
  tmtKgbTerakhir: 'TMT KGB Terakhir',
  tmtPangkatTerakhir: 'TMT Pangkat Terakhir',
  golRuang: 'Golongan/Ruang',
  pangkat: 'Pangkat',
  jabatan: 'Jabatan',
  tempatBertugas: 'Unit Kerja',
  pendidikan: 'Pendidikan',
  jurusan: 'Jurusan',
  gajiPokok: 'Gaji Pokok',
  tubelMulai: 'Tubel Mulai',
  tubelSelesai: 'Tubel Selesai',
  strBerlakuSampai: 'STR Berlaku s.d.',
  kontrakBerakhir: 'Kontrak Berakhir',
  spptTanggal: 'Tanggal SPPT',
  spptAsal: 'Unit Asal SPPT',
  keterangan: 'Keterangan',
};

const MAX_DOCS_PER_EMPLOYEE = 12;
const MAX_FILE_BYTES = 15 * 1024 * 1024;

interface SupportingDocsEditorSectionProps {
  employee: Employee;
  formState: Partial<Employee>;
  onChangeForm: (updater: (prev: Partial<Employee>) => Partial<Employee>) => void;
  onToast: (msg: string) => void;
}

export const SupportingDocsEditorSection: React.FC<SupportingDocsEditorSectionProps> = ({
  employee,
  formState,
  onChangeForm,
  onToast,
}) => {
  const filePickerRef = useRef<HTMLInputElement | null>(null);
  const [defaultCategory, setDefaultCategory] = useState<DocumentCategory>('SK KGB');
  const [selectedDocId, setSelectedDocId] = useState<string>(
    () => (formState.dokumenPendukung || [])[0]?.id || ''
  );
  const [scanningDocIds, setScanningDocIds] = useState<Record<string, boolean>>({});
  const [scanErrors, setScanErrors] = useState<Record<string, string>>({});
  const [autoScanOnUpload, setAutoScanOnUpload] = useState(true);
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualDraft, setManualDraft] = useState({
    nomorSurat: '',
    golRuang: '',
    jabatan: '',
    unitKerja: '',
    tmtBerlaku: '',
    periodeBerakhir: '',
    gajiLama: '',
    gajiBaru: '',
  });
  const [confirmMismatchApply, setConfirmMismatchApply] = useState(false);
  const [copiedPath, setCopiedPath] = useState(false);
  const [activeFullPreview, setActiveFullPreview] = useState<string | null>(null);

  const docs = formState.dokumenPendukung || [];
  const activeDoc = docs.find((d) => d.id === selectedDocId) || docs[0] || null;
  const folderUrl = formState.driveFolderUrl || '';
  const folderUrlValid = isValidDriveUrl(folderUrl);
  const folderSpec = buildDriveFolderSpec({
    nama: formState.nama || employee.nama,
    nip: formState.nip || employee.nip,
    tempatBertugas: formState.tempatBertugas || employee.tempatBertugas,
  });

  useEffect(() => {
    setConfirmMismatchApply(false);
    let cancelled = false;
    if (!activeDoc) {
      setActiveFullPreview(null);
      return;
    }
    void getLocalDocPreview(activeDoc.id).then((url) => {
      if (!cancelled) {
        setActiveFullPreview(url || activeDoc.previewThumbDataUrl || null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeDoc]);

  const updateDocsList = (nextDocs: SupportingDocument[]) => {
    onChangeForm((prev) => ({
      ...prev,
      dokumenPendukung: nextDocs.slice(0, MAX_DOCS_PER_EMPLOYEE),
    }));
  };

  const runScanForDoc = async (docItem: SupportingDocument, rawDataUrl?: string) => {
    setScanningDocIds((prev) => ({ ...prev, [docItem.id]: true }));
    setScanErrors((prev) => {
      const copy = { ...prev };
      delete copy[docItem.id];
      return copy;
    });

    try {
      const baseDataUrl = rawDataUrl || (await getLocalDocPreview(docItem.id));
      if (!baseDataUrl) {
        throw new Error(
          'Berkas asli tidak ditemukan di memori peramban ini. Unggah ulang berkas untuk memindai isi dokumen.'
        );
      }

      const mergedEmployee: Employee = {
        ...employee,
        ...formState,
      } as Employee;

      const scanResult: DocumentScanResult = await scanDocumentWithAI({
        fileBase64: baseDataUrl,
        mimeType: docItem.mimeType,
        fileName: docItem.namaBerkas,
        kategoriHint: docItem.kategoriDokumen,
        employee: mergedEmployee,
      });

      onChangeForm((prev) => ({
        ...prev,
        dokumenPendukung: (prev.dokumenPendukung || []).map((d) =>
          d.id === docItem.id
            ? {
                ...d,
                kategoriDokumen: scanResult.kategoriTerdeteksi || d.kategoriDokumen,
                scanResult,
              }
            : d
        ),
      }));
      onToast(`Pemindaian "${docItem.namaBerkas}" selesai (${scanResult.statusKecocokan}).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memindai dokumen.';
      setScanErrors((prev) => ({ ...prev, [docItem.id]: msg }));
      onToast(msg);
    } finally {
      setScanningDocIds((prev) => {
        const next = { ...prev };
        delete next[docItem.id];
        return next;
      });
    }
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = MAX_DOCS_PER_EMPLOYEE - docs.length;
    if (remainingSlots <= 0) {
      onToast(`Maksimal ${MAX_DOCS_PER_EMPLOYEE} berkas bukti dukung per pegawai.`);
      return;
    }

    const chosen = files.slice(0, remainingSlots);
    const added: Array<{ doc: SupportingDocument; dataUrl: string }> = [];

    for (const file of chosen) {
      const validMime =
        file.type === 'application/pdf' ||
        file.type === 'image/jpeg' ||
        file.type === 'image/png' ||
        file.type === 'image/webp' ||
        file.type === 'image/gif';
      if (!validMime) {
        onToast(`Berkas "${file.name}" dilewati: gunakan format foto (JPG/PNG/WEBP) atau PDF.`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        onToast(`Berkas "${file.name}" melebihi batas 15 MB.`);
        continue;
      }

      const dataUrl = await fileToDataUrl(file);
      const docId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await saveLocalDocPreview(docId, dataUrl);
      const thumb = await compressImageThumbnail(dataUrl);

      added.push({
        doc: {
          id: docId,
          namaBerkas: file.name,
          mimeType: file.type,
          ukuranByte: file.size,
          kategoriDokumen: defaultCategory,
          tanggalUnggah: new Date().toISOString().slice(0, 10),
          ...(thumb ? { previewThumbDataUrl: thumb } : {}),
        },
        dataUrl,
      });
    }

    if (added.length === 0) return;

    const nextList = [...docs, ...added.map((a) => a.doc)];
    updateDocsList(nextList);
    setSelectedDocId(added[0].doc.id);

    if (autoScanOnUpload) {
      // Automatically run AI validator scan sequentially for newly added documents
      for (const item of added) {
        await runScanForDoc(item.doc, item.dataUrl);
      }
    } else {
      onToast(
        `${added.length} berkas dilampirkan tanpa scan AI. Gunakan "Input Manual SK" atau klik "Pindai Otomatis" kapan saja.`
      );
    }
  };

  const handleRemoveDoc = async (docId: string) => {
    await deleteLocalDocPreview(docId);
    const nextList = docs.filter((d) => d.id !== docId);
    updateDocsList(nextList);
    if (selectedDocId === docId) {
      setSelectedDocId(nextList[0]?.id || '');
    }
  };

  const handleApplyScanToForm = (scan: DocumentScanResult) => {
    const merged: Employee = { ...employee, ...formState } as Employee;
    if (scan.statusKecocokan === 'Tidak Sesuai' && !confirmMismatchApply) {
      onToast('Centang konfirmasi terlebih dahulu karena identitas pada berkas berbeda dengan pegawai aktif.');
      return;
    }
    const patch = mapScanToEmployeePatch(merged, scan);
    const keys = Object.keys(patch) as Array<keyof Employee>;
    if (keys.length === 0) {
      onToast('Tidak ada kolom tanggal/jabatan/gaji baru untuk diterapkan dari hasil scan ini.');
      return;
    }
    onChangeForm((prev) => ({ ...prev, ...patch }));
    const labels = keys.map((k) => PATCH_FIELD_LABELS[k] || String(k));
    onToast(`Diterapkan ke formulir (${labels.length} kolom): ${labels.join(', ')}.`);
  };

  const openManualEntry = (docItem: SupportingDocument) => {
    const existing = docItem.scanResult;
    setManualDraft({
      nomorSurat: existing?.nomorSurat && existing.nomorSurat !== '-' ? existing.nomorSurat : '',
      golRuang: existing?.golonganTertera || formState.golRuang || employee.golRuang || '',
      jabatan: existing?.jabatanTertera || formState.jabatan || employee.jabatan || '',
      unitKerja: existing?.unitKerjaTertera || formState.tempatBertugas || employee.tempatBertugas || '',
      tmtBerlaku: existing?.tmtBerlaku || formState.tmtKgbTerakhir || employee.tmtKgbTerakhir || '',
      periodeBerakhir: existing?.periodeBerakhir || '',
      gajiLama: String(existing?.gajiLamaTertera || formState.gajiPokok || employee.gajiPokok || ''),
      gajiBaru: String(existing?.gajiBaruTertera || ''),
    });
    setShowManualForm(true);
  };

  const handleSaveManualEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDoc) return;
    const gajiLamaNum = Math.max(0, Math.round(Number(manualDraft.gajiLama) || 0));
    const gajiBaruNum = Math.max(0, Math.round(Number(manualDraft.gajiBaru) || 0));
    const golClean = manualDraft.golRuang.trim();
    const jabClean = manualDraft.jabatan.trim();
    const unitClean = manualDraft.unitKerja.trim();
    const tmtClean = manualDraft.tmtBerlaku.trim();
    const endClean = manualDraft.periodeBerakhir.trim();
    const nomorClean = manualDraft.nomorSurat.trim();
    const cat = activeDoc.kategoriDokumen;
    const mergedEmployee: Employee = { ...employee, ...formState } as Employee;

    const rawManual: DocumentScanResult = {
      jenisDokumen: `Input Manual · ${cat}`,
      kategoriTerdeteksi: cat,
      nomorSurat: nomorClean || '-',
      tanggalSurat: '',
      tmtBerlaku: tmtClean,
      periodeBerakhir: endClean,
      namaTertera: mergedEmployee.nama,
      nipTertera: mergedEmployee.nip,
      golonganTertera: golClean,
      jabatanTertera: jabClean,
      unitKerjaTertera: unitClean,
      gajiLamaTertera: gajiLamaNum,
      gajiBaruTertera: gajiBaruNum,
      ringkasanValidator: 'Data SK diinput manual oleh operator dan dilampirkan bersama berkas asli.',
      statusKecocokan: 'Perlu Verifikasi',
      catatanKecocokan: 'Hasil input manual (tanpa pemindaian AI). Periksa kesesuaian dengan lampiran.',
      poinValidasi: [
        nomorClean ? `Nomor SK: ${nomorClean}` : 'Nomor SK belum diisi',
        golClean ? `Golongan: ${golClean}` : 'Golongan belum diisi',
        jabClean ? `Jabatan: ${jabClean}` : '',
        unitClean ? `Unit Kerja: ${unitClean}` : '',
        tmtClean ? `TMT Berlaku: ${formatIndoDate(tmtClean)}` : 'TMT belum diisi',
        endClean ? `Berlaku s.d.: ${formatIndoDate(endClean)}` : '',
      ].filter(Boolean),
      saranPembaruan: {
        ...(cat === 'SK CPNS/PPPK' ? { tmtCpns: tmtClean } : {}),
        ...(cat === 'SK KGB' ? { tmtKgbTerakhir: tmtClean } : {}),
        ...(cat === 'SK Pangkat' ? { tmtPangkatTerakhir: tmtClean } : {}),
        ...(cat === 'SK Mutasi/SPPT' ? { spptTanggal: tmtClean } : {}),
        ...(cat === 'Izin/Tugas Belajar' ? { tubelMulai: tmtClean, ...(endClean ? { tubelSelesai: endClean } : {}) } : {}),
        ...(cat === 'STR/SIP' && endClean ? { strBerlakuSampai: endClean } : {}),
        ...(cat === 'SK CPNS/PPPK' && endClean ? { kontrakBerakhir: endClean } : {}),
        ...(gajiBaruNum > 0 ? { gajiPokok: gajiBaruNum } : {}),
        ...(golClean ? { golRuang: golClean } : {}),
        ...(jabClean ? { jabatan: jabClean } : {}),
        ...(unitClean ? { tempatBertugas: unitClean } : {}),
      },
      scannedAt: new Date().toISOString(),
    };
    const manualResult = reconcileScanResultWithEmployee(mergedEmployee, rawManual, activeDoc.namaBerkas);
    updateDocsList(
      docs.map((d) =>
        d.id === activeDoc.id
          ? { ...d, kategoriDokumen: manualResult.kategoriTerdeteksi || d.kategoriDokumen, scanResult: manualResult }
          : d
      )
    );
    setScanErrors((prev) => {
      const copy = { ...prev };
      delete copy[activeDoc.id];
      return copy;
    });
    setShowManualForm(false);
    onToast(`Data manual untuk "${activeDoc.namaBerkas}" tersimpan. Klik "Terapkan ke Data Pegawai" bila ingin menyalin ke formulir.`);
  };

  return (
    <div className="rounded-xl border border-teal-200 bg-teal-50/30 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-200 pb-2.5">
        <div>
          <h4 className="font-bold text-teal-900 uppercase tracking-wide text-[11px] flex items-center gap-1.5">
            <ScanSearch className="w-4 h-4 text-teal-700" />
            5. Berkas Dukung, Tautan Google Drive &amp; Mesin Scan Validator Otomatis (Opsional)
          </h4>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Unggah satu atau beberapa foto/PDF SK KGB, Izin Belajar, Surat Cuti, atau SK Pangkat. Mesin scan membaca isi berkas dan menampilkan catatan verifikasi di samping untuk validator.
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-md bg-white border border-teal-200 text-[11px] font-semibold text-teal-900 tabular-nums">
          {docs.length} / {MAX_DOCS_PER_EMPLOYEE} Berkas
        </span>
      </div>

      {/* Google Drive Ecosystem Link Row */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <FolderOpen className="w-4 h-4 text-teal-700" />
            <span>Tautan Folder Google Drive Pegawai (Ekosistem Siap Pakai)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono text-slate-500 hidden sm:inline">
              Struktur baku: {folderSpec.fullPath}
            </span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(folderSpec.fullPath);
                setCopiedPath(true);
                window.setTimeout(() => setCopiedPath(false), 1800);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-[10px] font-semibold text-slate-600 hover:bg-slate-50"
            >
              {copiedPath ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              Salin Path
            </button>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="url"
            aria-label="Tautan Folder Google Drive Pegawai"
            placeholder="https://drive.google.com/drive/folders/..."
            value={folderUrl}
            onChange={(e) =>
              onChangeForm((prev) => ({ ...prev, driveFolderUrl: normalizeDriveUrl(e.target.value) }))
            }
            className={`flex-1 px-3 py-2 border rounded-lg text-xs font-mono ${
              folderUrlValid ? 'border-slate-300 bg-white' : 'border-red-400 bg-red-50'
            }`}
          />
          {folderUrl && folderUrlValid && (
            <a
              href={folderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Buka Drive
            </a>
          )}
        </div>
        {!folderUrlValid && (
          <p className="text-[11px] text-red-700">
            Gunakan tautan resmi https://drive.google.com/... atau https://docs.google.com/...
          </p>
        )}
      </div>

      {/* Multi-file Upload Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <select
          aria-label="Kategori default unggah berkas"
          value={defaultCategory}
          onChange={(e) => setDefaultCategory(e.target.value as DocumentCategory)}
          className="px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs font-semibold text-slate-800"
        >
          {CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              Kategori: {cat}
            </option>
          ))}
        </select>

        <input
          ref={filePickerRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
          className="hidden"
          onChange={handleFilesSelected}
        />

        <button
          type="button"
          onClick={() => filePickerRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
        >
          <Upload className="w-3.5 h-3.5" />
          Unggah Foto / PDF / SK (Multi-Berkas)
        </button>

        <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoScanOnUpload}
            onChange={(e) => setAutoScanOnUpload(e.target.checked)}
            className="rounded border-slate-300 text-teal-700 focus:ring-teal-700/30"
          />
          Pindai AI otomatis saat unggah
        </label>

        <span className="text-[11px] text-slate-500">
          Mendukung JPG, PNG, WEBP, atau PDF (maks. 15 MB per berkas)
        </span>
      </div>

      {/* Full-Width Stacked Workspace: Uploaded Files Strip (Top) + Wide Validator Readout Panel (Bottom) */}
      {docs.length > 0 && (
        <div className="space-y-4">
          {/* Top: Uploaded Files Strip */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {docs.map((docItem) => {
              const isSelected = activeDoc?.id === docItem.id;
              const isScanning = Boolean(scanningDocIds[docItem.id]);
              const scanErr = scanErrors[docItem.id];
              const scan = docItem.scanResult;
              const isPdf = docItem.mimeType === 'application/pdf';
              const linkValid = isValidDriveUrl(docItem.driveWebViewLink || '');

              return (
                <div
                  key={docItem.id}
                  className={`rounded-xl border p-3 transition-colors space-y-2.5 ${
                    isSelected
                      ? 'bg-white border-teal-600 ring-1 ring-teal-600/20 shadow-sm'
                      : 'bg-white/85 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedDocId(docItem.id)}
                      className="w-11 h-11 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0"
                      aria-label={`Pilih berkas ${docItem.namaBerkas}`}
                    >
                      {docItem.previewThumbDataUrl ? (
                        <img
                          src={docItem.previewThumbDataUrl}
                          alt={docItem.namaBerkas}
                          className="w-full h-full object-cover"
                        />
                      ) : isPdf ? (
                        <FileText className="w-5 h-5 text-red-600" />
                      ) : (
                        <ImageIcon className="w-5 h-5 text-teal-700" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setSelectedDocId(docItem.id)}
                        className="text-xs font-bold text-slate-900 hover:text-teal-800 truncate block w-full text-left"
                        title={docItem.namaBerkas}
                      >
                        {docItem.namaBerkas}
                      </button>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <select
                          aria-label={`Kategori ${docItem.namaBerkas}`}
                          value={docItem.kategoriDokumen}
                          onChange={(e) => {
                            const nextCat = e.target.value as DocumentCategory;
                            updateDocsList(
                              docs.map((d) =>
                                d.id === docItem.id ? { ...d, kategoriDokumen: nextCat } : d
                              )
                            );
                          }}
                          className="px-1.5 py-0.5 border border-slate-200 rounded bg-slate-50 text-[10px] font-semibold text-slate-700"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>

                        {isScanning ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-50 text-teal-800 text-[10px] font-semibold">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Memindai...
                          </span>
                        ) : scan ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                              scan.statusKecocokan === 'Cocok'
                                ? 'bg-emerald-100 text-emerald-800'
                                : scan.statusKecocokan === 'Tidak Sesuai'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {scan.statusKecocokan === 'Cocok' ? (
                              <>
                                <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                                Berkas Terverifikasi
                              </>
                            ) : (
                              scan.statusKecocokan
                            )}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isScanning}
                        onClick={() => {
                          setSelectedDocId(docItem.id);
                          void runScanForDoc(docItem);
                        }}
                        title="Pindai ulang berkas"
                        aria-label={`Pindai ulang ${docItem.namaBerkas}`}
                        className="p-1.5 rounded text-teal-700 hover:bg-teal-50 disabled:opacity-40"
                      >
                        <ScanSearch className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemoveDoc(docItem.id)}
                        title="Hapus berkas"
                        aria-label={`Hapus berkas ${docItem.namaBerkas}`}
                        className="p-1.5 rounded text-slate-400 hover:text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Per-file Google Drive link input */}
                  <div className="flex items-center gap-1.5">
                    <input
                      type="url"
                      aria-label={`Tautan Drive ${docItem.namaBerkas}`}
                      placeholder="Tautan file Drive (opsional): https://drive.google.com/file/d/..."
                      value={docItem.driveWebViewLink || ''}
                      onChange={(e) => {
                        const val = normalizeDriveUrl(e.target.value);
                        updateDocsList(
                          docs.map((d) =>
                            d.id === docItem.id ? { ...d, driveWebViewLink: val } : d
                          )
                        );
                      }}
                      className={`flex-1 px-2.5 py-1.5 border rounded-lg text-[11px] font-mono ${
                        linkValid ? 'border-slate-200 bg-slate-50' : 'border-red-400 bg-red-50'
                      }`}
                    />
                    {docItem.driveWebViewLink && linkValid && (
                      <a
                        href={docItem.driveWebViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Buka berkas di Google Drive"
                        className="p-1.5 rounded-lg border border-teal-200 text-teal-800 hover:bg-teal-50 shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  {scanErr && (
                    <p className="text-[11px] text-red-700 flex items-start gap-1.5 bg-red-50 border border-red-200 rounded-lg p-2">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{scanErr}</span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Bottom: Full-Width Spacious Validator Readout Panel */}
          <div className="w-full rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            {activeDoc ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-teal-800 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      Catatan Mesin Scan untuk Validator (Tampilan Lebar)
                    </p>
                    <h5 className="text-sm font-bold text-slate-900 break-words [overflow-wrap:anywhere] mt-0.5">
                      {activeDoc.namaBerkas}
                    </h5>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openManualEntry(activeDoc)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-[11px] font-semibold hover:bg-slate-100"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Input Manual SK
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(scanningDocIds[activeDoc.id])}
                      onClick={() => {
                        setShowManualForm(false);
                        void runScanForDoc(activeDoc);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-700 text-teal-800 text-[11px] font-semibold hover:bg-teal-50 disabled:opacity-50"
                    >
                      {scanningDocIds[activeDoc.id] ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ScanSearch className="w-3.5 h-3.5" />
                      )}
                      {scanningDocIds[activeDoc.id] ? 'Sedang Memindai...' : 'Pindai Otomatis'}
                    </button>
                  </div>
                </div>

                {showManualForm && (
                  <form
                    onSubmit={handleSaveManualEntry}
                    className="rounded-xl border border-teal-200 bg-teal-50/40 p-3.5 space-y-2.5 text-xs"
                  >
                    <p className="font-bold text-teal-900">
                      Input Manual Data SK ({activeDoc.kategoriDokumen})
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                          Nomor SK / Surat
                        </label>
                        <input
                          type="text"
                          value={manualDraft.nomorSurat}
                          onChange={(e) => setManualDraft((d) => ({ ...d, nomorSurat: e.target.value }))}
                          placeholder="822.3/.../UMPEG-DINKES/2026"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                          Golongan / Ruang
                        </label>
                        <input
                          type="text"
                          value={manualDraft.golRuang}
                          onChange={(e) => setManualDraft((d) => ({ ...d, golRuang: e.target.value }))}
                          placeholder="III/c atau IX"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                          Jabatan
                        </label>
                        <input
                          type="text"
                          value={manualDraft.jabatan}
                          onChange={(e) => setManualDraft((d) => ({ ...d, jabatan: e.target.value }))}
                          placeholder="Perawat Ahli Pertama"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                          Unit Kerja / Penempatan
                        </label>
                        <input
                          type="text"
                          value={manualDraft.unitKerja}
                          onChange={(e) => setManualDraft((d) => ({ ...d, unitKerja: e.target.value }))}
                          placeholder="Puskesmas / Bidang"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                          TMT Berlaku / Mulai
                        </label>
                        <input
                          type="date"
                          value={manualDraft.tmtBerlaku}
                          onChange={(e) => setManualDraft((d) => ({ ...d, tmtBerlaku: e.target.value }))}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                          Berlaku Sampai / Selesai (Opsional)
                        </label>
                        <input
                          type="date"
                          value={manualDraft.periodeBerakhir}
                          onChange={(e) => setManualDraft((d) => ({ ...d, periodeBerakhir: e.target.value }))}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-xs"
                        />
                        {(() => {
                          const manualDur = calculateDocumentDuration(
                            manualDraft.tmtBerlaku,
                            manualDraft.periodeBerakhir
                          );
                          if (!manualDur) return null;
                          return (
                            <p className="text-[10px] text-teal-800 font-semibold mt-0.5">
                              Lama: {manualDur.label}
                            </p>
                          );
                        })()}
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                          Gaji Pokok Lama (Rp)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={100}
                          value={manualDraft.gajiLama}
                          onChange={(e) => setManualDraft((d) => ({ ...d, gajiLama: e.target.value }))}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-xs tabular-nums"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                          Gaji Pokok Baru (Rp)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={100}
                          value={manualDraft.gajiBaru}
                          onChange={(e) => setManualDraft((d) => ({ ...d, gajiBaru: e.target.value }))}
                          placeholder="Contoh: 3569200"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-xs tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowManualForm(false)}
                        className="px-3 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-[11px] font-semibold hover:bg-slate-100"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        className="px-3.5 py-1 rounded-lg bg-teal-700 text-white text-[11px] font-bold hover:bg-teal-800"
                      >
                        Simpan Data Manual
                      </button>
                    </div>
                  </form>
                )}

                {scanningDocIds[activeDoc.id] ? (
                  <div className="py-10 text-center space-y-2 text-xs text-slate-600">
                    <Loader2 className="w-7 h-7 animate-spin text-teal-700 mx-auto" />
                    <p className="font-semibold text-slate-800">
                      Membaca nomor surat, tanggal TMT, identitas NIP/nama, dan ringkasan validasi...
                    </p>
                  </div>
                ) : activeDoc.scanResult ? (
                  <div className="space-y-3 text-xs">
                    <div
                      className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                        activeDoc.scanResult.statusKecocokan === 'Cocok'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                          : activeDoc.scanResult.statusKecocokan === 'Tidak Sesuai'
                            ? 'bg-red-50 border-red-200 text-red-950'
                            : 'bg-amber-50 border-amber-200 text-amber-950'
                      }`}
                    >
                      {activeDoc.scanResult.statusKecocokan === 'Cocok' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      ) : activeDoc.scanResult.statusKecocokan === 'Tidak Sesuai' ? (
                        <ShieldAlert className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      )}
                      <div className="space-y-1">
                        <p className="font-bold">
                          Status Validasi: {activeDoc.scanResult.statusKecocokan}
                        </p>
                        <p className="leading-relaxed">
                          {activeDoc.scanResult.ringkasanValidator}
                        </p>
                        {activeDoc.scanResult.catatanKecocokan && (
                          <p className="text-[11px] opacity-90">
                            {activeDoc.scanResult.catatanKecocokan}
                          </p>
                        )}
                      </div>
                    </div>

                    {(() => {
                      const scan = activeDoc.scanResult!;
                      const isMismatch = scan.statusKecocokan === 'Tidak Sesuai';
                      const isVerified = scan.statusKecocokan === 'Cocok';
                      const menus =
                        Array.isArray(scan.menuTerkait) && scan.menuTerkait.length > 0
                          ? scan.menuTerkait
                          : getImpactedPandawaMenus(scan.kategoriTerdeteksi || activeDoc.kategoriDokumen);
                      const mergedForPreview: Employee = { ...employee, ...formState } as Employee;
                      const previewPatch = mapScanToEmployeePatch(mergedForPreview, scan);
                      const previewLabels = (Object.keys(previewPatch) as Array<keyof Employee>).map(
                        (k) => PATCH_FIELD_LABELS[k] || String(k)
                      );

                      const handleMarkDocVerified = () => {
                        if (isMismatch && !confirmMismatchApply) {
                          onToast('Centang konfirmasi terlebih dahulu sebelum memverifikasi berkas yang berbeda identitas.');
                          return;
                        }
                        const nextScan: DocumentScanResult = {
                          ...scan,
                          statusKecocokan: 'Cocok',
                          catatanKecocokan:
                            'Berkas telah diverifikasi operator dan dinyatakan sesuai dengan data pegawai.',
                        };
                        updateDocsList(
                          docs.map((d) => (d.id === activeDoc.id ? { ...d, scanResult: nextScan } : d))
                        );
                        onToast(
                          `${activeDoc.kategoriDokumen} ditandai Berkas Terverifikasi. Klik "Simpan Perubahan" agar tampil dengan centang hijau pada nama pegawai.`
                        );
                      };

                      return (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                            <div className="min-w-0 rounded-lg border border-slate-200/90 bg-white p-2.5">
                              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                                Jenis Terbaca
                              </span>
                              <span className="font-semibold text-slate-900 break-words [overflow-wrap:anywhere] block">
                                {scan.jenisDokumen}
                              </span>
                              <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-teal-50 border border-teal-200 text-[10px] font-semibold text-teal-900">
                                {scan.kategoriTerdeteksi || activeDoc.kategoriDokumen}
                              </span>
                            </div>

                            <div className="min-w-0 sm:col-span-2 lg:col-span-2 rounded-lg border border-slate-200/90 bg-white p-2.5">
                              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                                Nomor Surat / SK / SIP / STR
                              </span>
                              <span className="font-mono text-xs font-semibold text-slate-900 break-all block leading-relaxed">
                                {scan.nomorSurat || '-'}
                              </span>
                            </div>

                            <div className="min-w-0 rounded-lg border border-slate-200/90 bg-white p-2.5">
                              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                                Tanggal Surat / Terbit
                              </span>
                              <span className="font-mono font-semibold text-slate-900 block">
                                {scan.tanggalSurat ? formatIndoDate(scan.tanggalSurat) : '-'}
                              </span>
                            </div>

                            <div className="min-w-0 rounded-lg border border-slate-200/90 bg-white p-2.5">
                              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                                TMT / Mulai Berlaku
                              </span>
                              <span className="font-mono font-semibold text-teal-800 block">
                                {scan.tmtBerlaku ? formatIndoDate(scan.tmtBerlaku) : '-'}
                              </span>
                            </div>

                            <div className="min-w-0 rounded-lg border border-slate-200/90 bg-white p-2.5">
                              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                                Selesai / Berlaku s.d.
                              </span>
                              <span className="font-mono font-semibold text-slate-900 block">
                                {scan.periodeBerakhir ? formatIndoDate(scan.periodeBerakhir) : '-'}
                              </span>
                            </div>

                            {(() => {
                              const dur = calculateDocumentDuration(
                                scan.tmtBerlaku,
                                scan.periodeBerakhir,
                                scan.scannedAt
                              );
                              if (!dur && !scan.lamaTertera) return null;
                              const isInvalid = dur?.mode === 'invalid';
                              const isFuture = dur?.mode === 'future';
                              return (
                                <div
                                  className={`min-w-0 sm:col-span-2 lg:col-span-2 rounded-lg border p-2.5 ${
                                    isInvalid
                                      ? 'border-red-200 bg-red-50/70'
                                      : isFuture
                                        ? 'border-amber-200 bg-amber-50/70'
                                        : 'border-teal-200 bg-teal-50/50'
                                  }`}
                                >
                                  <span
                                    className={`block text-[10px] font-semibold uppercase tracking-wide mb-0.5 ${
                                      isInvalid
                                        ? 'text-red-700'
                                        : isFuture
                                          ? 'text-amber-800'
                                          : 'text-teal-800'
                                    }`}
                                  >
                                    Lama / Durasi
                                  </span>
                                  <span
                                    className={`font-bold text-xs break-words block ${
                                      isInvalid
                                        ? 'text-red-800'
                                        : isFuture
                                          ? 'text-amber-900'
                                          : 'text-teal-950'
                                    }`}
                                  >
                                    {dur ? dur.label : scan.lamaTertera}
                                  </span>
                                  {dur && (
                                    <span className="block text-[10px] text-slate-600 mt-0.5">
                                      {dur.mode === 'range'
                                        ? `Rentang dokumen (${formatIndoDate(scan.tmtBerlaku)} s.d. ${formatIndoDate(dur.endDateIso)})`
                                        : dur.mode === 'since_tmt'
                                          ? `Terhitung otomatis dari TMT s.d. tanggal scan (${formatIndoDate(dur.endDateIso)})`
                                          : dur.note}
                                    </span>
                                  )}
                                </div>
                              );
                            })()}

                            <div className="min-w-0 sm:col-span-2 lg:col-span-2 rounded-lg border border-slate-200/90 bg-white p-2.5">
                              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                                Nama / NIP / Gol. / Pangkat Tertera
                              </span>
                              <span className="font-semibold text-slate-900 break-words [overflow-wrap:anywhere] block">
                                {scan.namaTertera || '-'}
                              </span>
                              <span className="font-mono text-[11px] text-slate-600 break-all block mt-0.5">
                                {scan.nipTertera || '-'}
                                {scan.golonganTertera ? ` · Gol. ${scan.golonganTertera}` : ''}
                                {scan.pangkatTertera ? ` (${scan.pangkatTertera})` : ''}
                              </span>
                            </div>

                            <div className="min-w-0 sm:col-span-2 lg:col-span-2 rounded-lg border border-slate-200/90 bg-white p-2.5">
                              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                                Jabatan &amp; Unit Kerja
                              </span>
                              <span className="font-semibold text-slate-900 break-words [overflow-wrap:anywhere] block">
                                {scan.jabatanTertera || '-'}
                              </span>
                              {scan.unitKerjaTertera && (
                                <span className="text-[11px] text-slate-600 break-words [overflow-wrap:anywhere] block mt-0.5">
                                  {scan.unitKerjaTertera}
                                </span>
                              )}
                            </div>

                            <div className="min-w-0 rounded-lg border border-slate-200/90 bg-white p-2.5">
                              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                                Status / Tgl Lahir / MKG
                              </span>
                              <span className="font-semibold text-slate-900 break-words block">
                                {[
                                  scan.statusKepegawaianTertera,
                                  scan.tanggalLahirTertera ? formatIndoDate(scan.tanggalLahirTertera) : '',
                                  scan.mkgTertera ? `MKG ${scan.mkgTertera}` : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ') || '-'}
                              </span>
                            </div>

                            <div className="min-w-0 rounded-lg border border-slate-200/90 bg-white p-2.5">
                              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                                Pendidikan / Jurusan
                              </span>
                              <span className="font-semibold text-slate-900 break-words [overflow-wrap:anywhere] block">
                                {[scan.pendidikanTertera, scan.jurusanTertera].filter(Boolean).join(' · ') || '-'}
                              </span>
                            </div>

                            {(Number(scan.gajiBaruTertera) > 0 || Number(scan.gajiLamaTertera) > 0) && (
                              <div className="min-w-0 rounded-lg border border-slate-200/90 bg-white p-2.5">
                                <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                                  Gaji Baru / Lama
                                </span>
                                <span className="font-mono font-bold text-teal-800 block tabular-nums">
                                  {formatCurrencyIdr(Number(scan.gajiBaruTertera) || 0)}
                                </span>
                                {Number(scan.gajiLamaTertera) > 0 && (
                                  <span className="font-mono text-[10px] text-slate-500 tabular-nums block">
                                    Lama: {formatCurrencyIdr(Number(scan.gajiLamaTertera))}
                                  </span>
                                )}
                              </div>
                            )}

                            {scan.pejabatPenandatangan && (
                              <div className="min-w-0 sm:col-span-2 lg:col-span-3 rounded-lg border border-slate-200/90 bg-white p-2.5">
                                <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-0.5">
                                  Pejabat Penandatangan
                                </span>
                                <span className="font-medium text-slate-800 break-words [overflow-wrap:anywhere] block">
                                  {scan.pejabatPenandatangan}
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="rounded-xl border border-teal-200/80 bg-teal-50/40 p-3 space-y-1.5">
                            <p className="text-[10px] font-bold uppercase tracking-wide text-teal-900">
                              Menu PANDAWA Terkait ({scan.kategoriTerdeteksi || activeDoc.kategoriDokumen})
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {menus.map((menu) => (
                                <span
                                  key={menu}
                                  className="px-2.5 py-1 rounded-md bg-white border border-teal-200 text-[11px] font-semibold text-teal-900"
                                >
                                  {menu}
                                </span>
                              ))}
                            </div>
                          </div>

                          {scan.poinValidasi.length > 0 && (
                            <ul className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                              {scan.poinValidasi.map((p, idx) => (
                                <li
                                  key={idx}
                                  className="flex items-start gap-2 text-[11px] text-slate-700 bg-slate-50/80 border border-slate-200/70 rounded-lg px-2.5 py-1.5"
                                >
                                  <FileCheck2 className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                                  <span className="break-words [overflow-wrap:anywhere]">{p}</span>
                                </li>
                              ))}
                            </ul>
                          )}

                          {isMismatch && (
                            <div className="rounded-xl border border-red-300 bg-red-50 p-3 space-y-2 text-[11px] text-red-950">
                              <p className="font-bold flex items-center gap-1.5">
                                <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
                                Pencegahan Salah Input Berkas
                              </p>
                              <p className="leading-relaxed">
                                Identitas pada berkas ini tidak cocok dengan pegawai yang sedang diedit (
                                <strong>{formState.nama || employee.nama}</strong> · NIP{' '}
                                <span className="font-mono">{formState.nip || employee.nip}</span>). Periksa kembali
                                sebelum menerapkan atau memverifikasi data.
                              </p>
                              <label className="inline-flex items-start gap-2 cursor-pointer select-none font-semibold text-red-900">
                                <input
                                  type="checkbox"
                                  checked={confirmMismatchApply}
                                  onChange={(e) => setConfirmMismatchApply(e.target.checked)}
                                  className="mt-0.5 rounded border-red-400 text-red-700 focus:ring-red-600/30"
                                />
                                <span>
                                  Saya sudah memverifikasi dan tetap ingin menerapkan kolom non-identitas dari berkas ini.
                                </span>
                              </label>
                            </div>
                          )}

                          <div className="pt-2.5 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100">
                            <span className="text-[11px] text-slate-600 min-w-0 flex-1">
                              {previewLabels.length > 0
                                ? `Siap disinkronkan (${previewLabels.length} kolom): ${previewLabels.join(', ')}`
                                : 'Tidak ada kolom tanggal/jabatan/gaji baru yang terdeteksi untuk diterapkan.'}
                            </span>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {!isVerified ? (
                                <button
                                  type="button"
                                  disabled={isMismatch && !confirmMismatchApply}
                                  onClick={handleMarkDocVerified}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-700 bg-emerald-50 text-emerald-800 text-xs font-bold hover:bg-emerald-100 disabled:opacity-45 disabled:cursor-not-allowed"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Tandai Berkas Terverifikasi
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  Berkas Terverifikasi
                                </span>
                              )}
                              <button
                                type="button"
                                disabled={isMismatch && !confirmMismatchApply}
                                onClick={() => handleApplyScanToForm(scan)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 disabled:opacity-45 disabled:cursor-not-allowed"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Terapkan ke Data Pegawai
                              </button>
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="py-6 text-center space-y-2 text-xs text-slate-500">
                    <p>
                      Klik <strong>Pindai Otomatis</strong> untuk membaca berkas dengan AI, atau klik{' '}
                      <strong>Input Manual SK</strong> untuk mengisi nomor SK, golongan, TMT, dan gaji tanpa scan AI.
                    </p>
                  </div>
                )}

                {activeFullPreview && activeDoc.mimeType.startsWith('image/') && (
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-[10px] font-semibold text-slate-500 mb-1.5">
                      Pratinjau Foto Berkas
                    </p>
                    <img
                      src={activeFullPreview}
                      alt={activeDoc.namaBerkas}
                      className="max-h-48 rounded-lg border border-slate-200 object-contain bg-slate-50"
                    />
                  </div>
                )}
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
