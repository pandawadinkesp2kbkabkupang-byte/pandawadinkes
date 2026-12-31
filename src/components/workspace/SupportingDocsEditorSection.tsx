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
  isValidDriveUrl,
  mapScanToEmployeePatch,
  normalizeDriveUrl,
} from '../../utils/driveEcosystem';
import { scanDocumentWithAI } from '../../services/documentScanner';

const CATEGORIES: DocumentCategory[] = [
  'SK KGB',
  'Izin/Tugas Belajar',
  'Surat Cuti',
  'SK Pangkat',
  'STR/SIP',
  'Lainnya',
];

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
    tmtBerlaku: '',
    gajiLama: '',
    gajiBaru: '',
  });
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
    const patch = mapScanToEmployeePatch(merged, scan);
    if (Object.keys(patch).length === 0) {
      onToast('Tidak ada kolom tanggal/gaji baru untuk diterapkan dari hasil scan ini.');
      return;
    }
    onChangeForm((prev) => ({ ...prev, ...patch }));
    onToast('Data hasil scan otomatis diterapkan ke formulir pegawai.');
  };

  const openManualEntry = (docItem: SupportingDocument) => {
    const existing = docItem.scanResult;
    setManualDraft({
      nomorSurat: existing?.nomorSurat && existing.nomorSurat !== '-' ? existing.nomorSurat : '',
      golRuang: existing?.golonganTertera || formState.golRuang || employee.golRuang || '',
      tmtBerlaku: existing?.tmtBerlaku || formState.tmtKgbTerakhir || employee.tmtKgbTerakhir || '',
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
    const manualResult: DocumentScanResult = {
      jenisDokumen: `Input Manual · ${activeDoc.kategoriDokumen}`,
      kategoriTerdeteksi: activeDoc.kategoriDokumen,
      nomorSurat: manualDraft.nomorSurat.trim() || '-',
      tanggalSurat: '',
      tmtBerlaku: manualDraft.tmtBerlaku.trim(),
      periodeBerakhir: '',
      namaTertera: formState.nama || employee.nama,
      nipTertera: formState.nip || employee.nip,
      golonganTertera: golClean,
      gajiLamaTertera: gajiLamaNum,
      gajiBaruTertera: gajiBaruNum,
      ringkasanValidator: 'Data SK diinput manual oleh operator dan dilampirkan bersama berkas asli.',
      statusKecocokan: 'Perlu Verifikasi',
      catatanKecocokan: 'Hasil input manual (tanpa pemindaian AI). Periksa kesesuaian dengan lampiran.',
      poinValidasi: [
        manualDraft.nomorSurat.trim() ? `Nomor SK: ${manualDraft.nomorSurat.trim()}` : 'Nomor SK belum diisi',
        golClean ? `Golongan: ${golClean}` : 'Golongan belum diisi',
        manualDraft.tmtBerlaku ? `TMT Berlaku: ${formatIndoDate(manualDraft.tmtBerlaku)}` : 'TMT belum diisi',
      ],
      saranPembaruan: {
        tmtKgbTerakhir: activeDoc.kategoriDokumen === 'SK KGB' ? manualDraft.tmtBerlaku.trim() : '',
        gajiPokok: gajiBaruNum > 0 ? gajiBaruNum : 0,
        golRuang: golClean,
        tmtPangkatTerakhir: activeDoc.kategoriDokumen === 'SK Pangkat' ? manualDraft.tmtBerlaku.trim() : '',
      },
      scannedAt: new Date().toISOString(),
    };
    updateDocsList(
      docs.map((d) => (d.id === activeDoc.id ? { ...d, scanResult: manualResult } : d))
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

      {/* Side-by-Side Workspace: Uploaded Files (Left) + Validator Auto-Scan Panel (Right) */}
      {docs.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Uploaded Files List */}
          <div className="lg:col-span-5 space-y-2.5">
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
                      ? 'bg-white border-teal-600 shadow-sm'
                      : 'bg-white/80 border-slate-200 hover:border-slate-300'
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
                            {scan.statusKecocokan}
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

          {/* Right: Side-by-Side Validator Readout Panel */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 space-y-3.5">
            {activeDoc ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-teal-800 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      Catatan Mesin Scan untuk Validator
                    </p>
                    <h5 className="text-xs font-bold text-slate-900 truncate mt-0.5">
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
                          TMT Berlaku / TMT KGB Baru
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

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div>
                        <span className="block text-[10px] text-slate-500">Jenis Terbaca</span>
                        <span className="font-semibold text-slate-900">
                          {activeDoc.scanResult.jenisDokumen}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-500">Nomor Surat / SK</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {activeDoc.scanResult.nomorSurat || '-'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-500">TMT / Mulai Berlaku</span>
                        <span className="font-mono font-semibold text-teal-800">
                          {activeDoc.scanResult.tmtBerlaku
                            ? formatIndoDate(activeDoc.scanResult.tmtBerlaku)
                            : '-'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-500">Selesai / Berlaku s.d.</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {activeDoc.scanResult.periodeBerakhir
                            ? formatIndoDate(activeDoc.scanResult.periodeBerakhir)
                            : '-'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-500">Nama / NIP / Gol. Tertera</span>
                        <span className="font-semibold text-slate-900 block truncate">
                          {activeDoc.scanResult.namaTertera || '-'}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {activeDoc.scanResult.nipTertera || '-'}
                          {activeDoc.scanResult.golonganTertera ? ` · Gol. ${activeDoc.scanResult.golonganTertera}` : ''}
                        </span>
                      </div>
                      {(Number(activeDoc.scanResult.gajiBaruTertera) > 0 ||
                        Number(activeDoc.scanResult.gajiLamaTertera) > 0) && (
                        <div>
                          <span className="block text-[10px] text-slate-500">Gaji Baru / Lama</span>
                          <span className="font-mono font-bold text-teal-800 block">
                            {formatCurrencyIdr(Number(activeDoc.scanResult.gajiBaruTertera) || 0)}
                          </span>
                          {Number(activeDoc.scanResult.gajiLamaTertera) > 0 && (
                            <span className="font-mono text-[10px] text-slate-500">
                              Lama: {formatCurrencyIdr(Number(activeDoc.scanResult.gajiLamaTertera))}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {activeDoc.scanResult.poinValidasi.length > 0 && (
                      <ul className="space-y-1">
                        {activeDoc.scanResult.poinValidasi.map((p, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-[11px] text-slate-700">
                            <FileCheck2 className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                            <span>{p}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100">
                      <span className="text-[11px] text-slate-500">
                        Terapkan TMT, gaji pokok, periode Tubel/pangkat langsung ke kolom pegawai:
                      </span>
                      <button
                        type="button"
                        onClick={() => handleApplyScanToForm(activeDoc.scanResult!)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Terapkan ke Data Pegawai
                      </button>
                    </div>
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
