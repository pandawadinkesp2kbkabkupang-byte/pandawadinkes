import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { DocumentCategory, Employee, SupportingDocument } from '../../types';
import { formatCurrencyIdr, formatIndoDate } from '../../utils/calculations';
import { getLocalDocPreview } from '../../utils/documentPreviewStore';
import {
  buildDriveFolderSpec,
  calculateDocumentDuration,
  getImpactedPandawaMenus,
  isValidDriveUrl,
} from '../../utils/driveEcosystem';

interface SupportingDocsModalProps {
  employee: Employee;
  focusCategory?: DocumentCategory;
  title?: string;
  onClose: () => void;
  onOpenEdit?: (emp: Employee) => void;
}

export const SupportingDocsModal: React.FC<SupportingDocsModalProps> = ({
  employee,
  focusCategory,
  title,
  onClose,
  onOpenEdit,
}) => {
  const docs = employee.dokumenPendukung || [];
  const initialDoc =
    (focusCategory ? docs.find((d) => d.kategoriDokumen === focusCategory) : undefined) ||
    docs[0] ||
    null;

  const [selectedDocId, setSelectedDocId] = useState<string>(initialDoc?.id || '');
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);

  const activeDoc: SupportingDocument | null =
    docs.find((d) => d.id === selectedDocId) || initialDoc;

  useEffect(() => {
    let cancelled = false;
    if (!activeDoc) {
      setLocalPreviewUrl(null);
      return;
    }
    void getLocalDocPreview(activeDoc.id).then((url) => {
      if (!cancelled) {
        setLocalPreviewUrl(url || activeDoc.previewThumbDataUrl || null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeDoc]);

  const folderSpec = buildDriveFolderSpec(employee);
  const hasValidFolder = Boolean(employee.driveFolderUrl && isValidDriveUrl(employee.driveFolderUrl));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="supporting-docs-modal-title"
    >
      <div className="bg-white max-w-6xl w-[96vw] rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] my-auto">
        <div className="px-6 py-4 bg-teal-900 text-white flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h3 id="supporting-docs-modal-title" className="text-sm sm:text-base font-bold truncate">
              {title || `Berkas Dukung & Hasil Scan Validator · ${employee.nama}`}
            </h3>
            <p className="text-[11px] text-teal-100 font-mono truncate mt-0.5">
              NIP. {employee.nip} · {employee.jabatan} · {employee.tempatBertugas}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-teal-100 hover:bg-white/10 hover:text-white shrink-0"
            aria-label="Tutup pemeriksa berkas"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drive Folder Banner */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <FolderOpen className="w-4 h-4 text-teal-700 shrink-0" />
            <div className="min-w-0">
              <span className="font-semibold text-slate-800">Arsip Google Drive Pegawai: </span>
              <span className="font-mono text-[11px] text-slate-600 truncate">
                {hasValidFolder ? employee.driveFolderUrl : folderSpec.fullPath}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {hasValidFolder ? (
              <a
                href={employee.driveFolderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Buka Folder Drive
              </a>
            ) : (
              <span className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-slate-600 text-[11px]">
                Tautan folder Drive belum diisi
              </span>
            )}
            {onOpenEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEdit(employee);
                }}
                className="px-3 py-1.5 rounded-lg border border-teal-700 text-teal-800 font-semibold hover:bg-teal-50"
              >
                Kelola / Tambah Berkas
              </button>
            )}
          </div>
        </div>

        {docs.length === 0 ? (
          <div className="p-10 text-center space-y-3 text-xs text-slate-600">
            <FileText className="w-9 h-9 text-slate-300 mx-auto" />
            <p className="font-semibold text-slate-800 text-sm">
              Belum ada berkas bukti dukung yang diunggah untuk {employee.nama}.
            </p>
            <p className="max-w-md mx-auto leading-relaxed">
              Operator unit atau admin dapat mengunggah foto atau PDF SK KGB, Surat Izin/Tugas Belajar, Surat Cuti, maupun menautkan folder Google Drive melalui menu Edit Data Pegawai.
            </p>
            {onOpenEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEdit(employee);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800"
              >
                Unggah Berkas Sekarang
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 overflow-hidden">
            {/* Left Sidebar: File List */}
            <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 overflow-y-auto p-4 space-y-2.5 bg-slate-50/50">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Daftar Berkas ({docs.length})
              </p>
              {docs.map((docItem) => {
                const isActive = activeDoc?.id === docItem.id;
                const scan = docItem.scanResult;
                const isPdf = docItem.mimeType === 'application/pdf';
                return (
                  <button
                    key={docItem.id}
                    type="button"
                    onClick={() => setSelectedDocId(docItem.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors flex items-start gap-3 ${
                      isActive
                        ? 'bg-teal-50 border-teal-600 shadow-xs'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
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
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {docItem.namaBerkas}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                          {docItem.kategoriDokumen}
                        </span>
                        {scan ? (
                          <span
                            className={`px-1.5 py-0.5 rounded font-semibold ${
                              scan.statusKecocokan === 'Cocok'
                                ? 'bg-emerald-100 text-emerald-800'
                                : scan.statusKecocokan === 'Tidak Sesuai'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {scan.statusKecocokan}
                          </span>
                        ) : (
                          <span className="text-slate-400">Belum dipindai</span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right Workspace: Preview + Validator Summary Side-by-Side */}
            <div className="lg:col-span-8 overflow-y-auto p-5 space-y-5 text-xs">
              {activeDoc && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">{activeDoc.namaBerkas}</h4>
                      <p className="text-[11px] text-slate-500">
                        Kategori: <strong>{activeDoc.kategoriDokumen}</strong> · Diunggah{' '}
                        {formatIndoDate(activeDoc.tanggalUnggah)}
                      </p>
                    </div>
                    {activeDoc.driveWebViewLink && isValidDriveUrl(activeDoc.driveWebViewLink) && (
                      <a
                        href={activeDoc.driveWebViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-700 text-teal-800 font-semibold hover:bg-teal-50"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Lihat di Google Drive
                      </a>
                    )}
                  </div>

                  {/* Validator Scan Readout */}
                  {activeDoc.scanResult ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-teal-900 text-xs">
                          <Sparkles className="w-4 h-4 text-amber-600" />
                          Ringkasan Mesin Scan Validator Otomatis
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold ${
                            activeDoc.scanResult.statusKecocokan === 'Cocok'
                              ? 'bg-emerald-100 text-emerald-800'
                              : activeDoc.scanResult.statusKecocokan === 'Tidak Sesuai'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {activeDoc.scanResult.statusKecocokan === 'Cocok' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : activeDoc.scanResult.statusKecocokan === 'Tidak Sesuai' ? (
                            <ShieldAlert className="w-3.5 h-3.5" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          )}
                          {activeDoc.scanResult.statusKecocokan === 'Cocok'
                            ? 'Berkas Terverifikasi'
                            : activeDoc.scanResult.statusKecocokan}
                        </span>
                      </div>

                      <p className="text-slate-800 leading-relaxed bg-white border border-slate-200 rounded-lg p-3">
                        {activeDoc.scanResult.ringkasanValidator}
                      </p>

                      {activeDoc.scanResult.catatanKecocokan && (
                        <p className="text-[11px] text-slate-600">
                          <strong>Pencocokan Master Data:</strong> {activeDoc.scanResult.catatanKecocokan}
                        </p>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 bg-slate-100/60 border border-slate-200 rounded-xl p-3">
                        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                            Jenis Dokumen
                          </p>
                          <p className="font-semibold text-slate-900 break-words [overflow-wrap:anywhere] mt-0.5">
                            {activeDoc.scanResult.jenisDokumen}
                          </p>
                        </div>
                        <div className="min-w-0 sm:col-span-2 xl:col-span-2 rounded-lg border border-slate-200 bg-white p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                            Nomor Surat / SK / SIP / STR
                          </p>
                          <p className="font-mono font-semibold text-slate-900 break-all mt-0.5 leading-relaxed">
                            {activeDoc.scanResult.nomorSurat || '-'}
                          </p>
                        </div>
                        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                            Tanggal Surat
                          </p>
                          <p className="font-mono font-semibold text-slate-900 mt-0.5">
                            {activeDoc.scanResult.tanggalSurat ? formatIndoDate(activeDoc.scanResult.tanggalSurat) : '-'}
                          </p>
                        </div>
                        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                            TMT / Tanggal Berlaku
                          </p>
                          <p className="font-mono font-semibold text-teal-800 mt-0.5">
                            {activeDoc.scanResult.tmtBerlaku ? formatIndoDate(activeDoc.scanResult.tmtBerlaku) : '-'}
                          </p>
                        </div>
                        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                            Berlaku Sampai / Selesai
                          </p>
                          <p className="font-mono font-semibold text-slate-900 mt-0.5">
                            {activeDoc.scanResult.periodeBerakhir ? formatIndoDate(activeDoc.scanResult.periodeBerakhir) : '-'}
                          </p>
                        </div>
                        {(() => {
                          const dur = calculateDocumentDuration(
                            activeDoc.scanResult.tmtBerlaku,
                            activeDoc.scanResult.periodeBerakhir,
                            activeDoc.scanResult.scannedAt
                          );
                          if (!dur && !activeDoc.scanResult.lamaTertera) return null;
                          const isInvalid = dur?.mode === 'invalid';
                          const isFuture = dur?.mode === 'future';
                          return (
                            <div
                              className={`min-w-0 sm:col-span-2 xl:col-span-2 rounded-lg border p-2.5 ${
                                isInvalid
                                  ? 'border-red-200 bg-red-50/70'
                                  : isFuture
                                    ? 'border-amber-200 bg-amber-50/70'
                                    : 'border-teal-200 bg-teal-50/50'
                              }`}
                            >
                              <p
                                className={`text-[10px] font-semibold uppercase tracking-wide ${
                                  isInvalid
                                    ? 'text-red-700'
                                    : isFuture
                                      ? 'text-amber-800'
                                      : 'text-teal-800'
                                }`}
                              >
                                Lama / Durasi
                              </p>
                              <p
                                className={`font-bold mt-0.5 break-words ${
                                  isInvalid
                                    ? 'text-red-800'
                                    : isFuture
                                      ? 'text-amber-900'
                                      : 'text-teal-950'
                                }`}
                              >
                                {dur ? dur.label : activeDoc.scanResult.lamaTertera}
                              </p>
                              {dur && (
                                <p className="text-[10px] text-slate-600 mt-0.5">
                                  {dur.mode === 'range'
                                    ? `Rentang dokumen (${formatIndoDate(activeDoc.scanResult.tmtBerlaku)} s.d. ${formatIndoDate(dur.endDateIso)})`
                                    : dur.mode === 'since_tmt'
                                      ? `Terhitung otomatis dari TMT s.d. tanggal scan (${formatIndoDate(dur.endDateIso)})`
                                      : dur.note}
                                </p>
                              )}
                            </div>
                          );
                        })()}
                        <div className="min-w-0 sm:col-span-2 xl:col-span-2 rounded-lg border border-slate-200 bg-white p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                            Nama / NIP / Gol. Tertera
                          </p>
                          <p className="font-semibold text-slate-900 break-words [overflow-wrap:anywhere] mt-0.5">
                            {activeDoc.scanResult.namaTertera || '-'}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500 break-all mt-0.5">
                            {activeDoc.scanResult.nipTertera || '-'}
                            {activeDoc.scanResult.golonganTertera ? ` · Gol. ${activeDoc.scanResult.golonganTertera}` : ''}
                            {activeDoc.scanResult.pangkatTertera ? ` (${activeDoc.scanResult.pangkatTertera})` : ''}
                          </p>
                        </div>
                        {(activeDoc.scanResult.statusKepegawaianTertera || activeDoc.scanResult.mkgTertera) && (
                          <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-2.5">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                              Status / MKG
                            </p>
                            <p className="font-semibold text-slate-900 break-words mt-0.5">
                              {[
                                activeDoc.scanResult.statusKepegawaianTertera,
                                activeDoc.scanResult.mkgTertera ? `MKG ${activeDoc.scanResult.mkgTertera}` : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          </div>
                        )}
                        {(activeDoc.scanResult.jabatanTertera || activeDoc.scanResult.unitKerjaTertera) && (
                          <div className="min-w-0 sm:col-span-2 xl:col-span-2 rounded-lg border border-slate-200 bg-white p-2.5">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                              Jabatan &amp; Unit Kerja
                            </p>
                            <p className="font-semibold text-slate-900 break-words [overflow-wrap:anywhere] mt-0.5">
                              {activeDoc.scanResult.jabatanTertera || '-'}
                            </p>
                            {activeDoc.scanResult.unitKerjaTertera && (
                              <p className="text-[11px] text-slate-600 break-words [overflow-wrap:anywhere] mt-0.5">
                                {activeDoc.scanResult.unitKerjaTertera}
                              </p>
                            )}
                          </div>
                        )}
                        {(Number(activeDoc.scanResult.gajiBaruTertera) > 0 ||
                          Number(activeDoc.scanResult.gajiLamaTertera) > 0) && (
                          <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-2.5">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                              Nominal Gaji Terbaca
                            </p>
                            <p className="font-mono font-bold text-teal-800 tabular-nums mt-0.5">
                              {formatCurrencyIdr(Number(activeDoc.scanResult.gajiBaruTertera) || 0)}
                            </p>
                            {Number(activeDoc.scanResult.gajiLamaTertera) > 0 && (
                              <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                                Lama: {formatCurrencyIdr(Number(activeDoc.scanResult.gajiLamaTertera))}
                              </p>
                            )}
                          </div>
                        )}
                        {activeDoc.scanResult.pejabatPenandatangan && (
                          <div className="min-w-0 sm:col-span-2 xl:col-span-3 rounded-lg border border-slate-200 bg-white p-2.5">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                              Pejabat Penandatangan
                            </p>
                            <p className="font-medium text-slate-800 break-words [overflow-wrap:anywhere] mt-0.5">
                              {activeDoc.scanResult.pejabatPenandatangan}
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wide text-teal-900 mr-1">
                          Menu Terkait:
                        </span>
                        {(activeDoc.scanResult.menuTerkait && activeDoc.scanResult.menuTerkait.length > 0
                          ? activeDoc.scanResult.menuTerkait
                          : getImpactedPandawaMenus(
                              activeDoc.scanResult.kategoriTerdeteksi || activeDoc.kategoriDokumen
                            )
                        ).map((menu) => (
                          <span
                            key={menu}
                            className="px-2 py-0.5 rounded bg-white border border-teal-200 text-[10px] font-semibold text-teal-900"
                          >
                            {menu}
                          </span>
                        ))}
                      </div>

                      {activeDoc.scanResult.poinValidasi.length > 0 && (
                        <div>
                          <p className="text-[11px] font-semibold text-slate-700 mb-1.5">
                            Poin Pemeriksaan Validator:
                          </p>
                          <ul className="space-y-1">
                            {activeDoc.scanResult.poinValidasi.map((point, idx) => (
                              <li key={idx} className="flex items-start gap-2 text-slate-700">
                                <FileCheck2 className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                                <span>{point}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-amber-900">
                      Berkas ini belum dipindai dengan mesin validator otomatis. Buka menu <strong>Edit Data Pegawai</strong> untuk menjalankan pemindaian otomatis.
                    </div>
                  )}

                  {/* File Visual Preview */}
                  <div className="rounded-xl border border-slate-200 bg-slate-100/70 p-3">
                    <p className="text-[11px] font-semibold text-slate-600 mb-2">Pratinjau Dokumen</p>
                    {localPreviewUrl && activeDoc.mimeType.startsWith('image/') ? (
                      <img
                        src={localPreviewUrl}
                        alt={activeDoc.namaBerkas}
                        className="max-h-96 mx-auto rounded-lg border border-slate-200 bg-white object-contain"
                      />
                    ) : localPreviewUrl && activeDoc.mimeType === 'application/pdf' ? (
                      <iframe
                        src={localPreviewUrl}
                        title={activeDoc.namaBerkas}
                        className="w-full h-96 rounded-lg border border-slate-200 bg-white"
                      />
                    ) : (
                      <div className="py-8 text-center text-slate-500 space-y-2">
                        <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                        <p>
                          Pratinjau berkas penuh tersedia pada perangkat pengunggah atau melalui tautan Google Drive jika telah ditautkan.
                        </p>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
