import { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  AbkPosition,
  ActivityLog,
  AppSettings,
  AppState,
  ArticleItem,
  CutiRecord,
  DocumentCategory,
  DocumentScanResult,
  Employee,
  GalleryItem,
  KgbSyncRecord,
  KpLog,
  MutasiRecord,
  SupportingDocument,
  UserAccount,
  UserRole,
} from '../types';
import { isValidDriveUrl, normalizeDriveUrl } from '../utils/driveEcosystem';
import { auth, BOOTSTRAPPED_ADMIN_EMAILS, db } from './config';
import { handleFirestoreError, OperationType } from './errors';
import { buildPublicSummary, PublicSummary } from './publicSummary';

export interface StaffAccessRecord {
  id: string;
  email: string;
  nama: string;
  jabatan: string;
  nip: string;
  role: UserRole;
  aktif: boolean;
  assignedUnit?: string;
}

const str = (v: unknown, max: number): string => String(v ?? '').trim().slice(0, max);

const num = (v: unknown, min: number, max: number, fallback = 0): number => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};

export function sanitizeDocId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = String(raw ?? '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

export async function emailToAccessId(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const bytes = new TextEncoder().encode(`pandawa:${normalized}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 48);
}

function sanitizeScanResult(raw?: DocumentScanResult): DocumentScanResult | undefined {
  if (!raw) return undefined;
  const saranRaw = raw.saranPembaruan;
  const saranPembaruan = saranRaw
    ? {
        ...(saranRaw.tmtKgbTerakhir ? { tmtKgbTerakhir: str(saranRaw.tmtKgbTerakhir, 20) } : {}),
        ...(typeof saranRaw.gajiPokok === 'number' && saranRaw.gajiPokok > 0
          ? { gajiPokok: num(saranRaw.gajiPokok, 0, 100000000, 0) }
          : {}),
        ...(saranRaw.tubelMulai ? { tubelMulai: str(saranRaw.tubelMulai, 20) } : {}),
        ...(saranRaw.tubelSelesai ? { tubelSelesai: str(saranRaw.tubelSelesai, 20) } : {}),
        ...(saranRaw.tmtPangkatTerakhir ? { tmtPangkatTerakhir: str(saranRaw.tmtPangkatTerakhir, 20) } : {}),
        ...(saranRaw.golRuang ? { golRuang: str(saranRaw.golRuang, 30) } : {}),
        ...(saranRaw.pangkat ? { pangkat: str(saranRaw.pangkat, 100) } : {}),
        ...(saranRaw.strBerlakuSampai ? { strBerlakuSampai: str(saranRaw.strBerlakuSampai, 20) } : {}),
        ...(saranRaw.keterangan ? { keterangan: str(saranRaw.keterangan, 250) } : {}),
      }
    : undefined;

  return {
    jenisDokumen: str(raw.jenisDokumen || 'Dokumen Kepegawaian', 140),
    kategoriTerdeteksi: (raw.kategoriTerdeteksi || 'Lainnya') as DocumentCategory,
    nomorSurat: str(raw.nomorSurat || '-', 120),
    tanggalSurat: str(raw.tanggalSurat, 20),
    tmtBerlaku: str(raw.tmtBerlaku, 20),
    periodeBerakhir: str(raw.periodeBerakhir, 20),
    namaTertera: str(raw.namaTertera, 160),
    nipTertera: str(raw.nipTertera, 40),
    gajiLamaTertera: num(raw.gajiLamaTertera, 0, 100000000, 0),
    gajiBaruTertera: num(raw.gajiBaruTertera, 0, 100000000, 0),
    ringkasanValidator: str(raw.ringkasanValidator, 800),
    statusKecocokan: ['Cocok', 'Perlu Verifikasi', 'Tidak Sesuai'].includes(raw.statusKecocokan)
      ? raw.statusKecocokan
      : 'Perlu Verifikasi',
    catatanKecocokan: str(raw.catatanKecocokan, 400),
    poinValidasi: Array.isArray(raw.poinValidasi)
      ? raw.poinValidasi.map((p) => str(p, 200)).filter(Boolean).slice(0, 8)
      : [],
    ...(saranPembaruan && Object.keys(saranPembaruan).length > 0 ? { saranPembaruan } : {}),
    scannedAt: str(raw.scannedAt, 40),
  };
}

function sanitizeSupportingDoc(docItem: SupportingDocument): SupportingDocument {
  const driveLink = normalizeDriveUrl(docItem.driveWebViewLink || '');
  const safeDriveLink = driveLink && isValidDriveUrl(driveLink) ? driveLink : '';
  const thumb =
    typeof docItem.previewThumbDataUrl === 'string' &&
    docItem.previewThumbDataUrl.startsWith('data:image/') &&
    docItem.previewThumbDataUrl.length <= 38000
      ? docItem.previewThumbDataUrl
      : '';
  const scan = sanitizeScanResult(docItem.scanResult);

  return {
    id: sanitizeDocId(docItem.id, 'doc'),
    namaBerkas: str(docItem.namaBerkas || 'berkas', 200) || 'berkas',
    mimeType: str(docItem.mimeType || 'application/octet-stream', 80),
    ukuranByte: num(docItem.ukuranByte, 0, 20000000, 0),
    kategoriDokumen: docItem.kategoriDokumen || 'Lainnya',
    tanggalUnggah: str(docItem.tanggalUnggah, 30),
    ...(safeDriveLink ? { driveWebViewLink: safeDriveLink } : {}),
    ...(docItem.driveFileId ? { driveFileId: str(docItem.driveFileId, 128) } : {}),
    ...(thumb ? { previewThumbDataUrl: thumb } : {}),
    ...(scan ? { scanResult: scan } : {}),
  };
}

export function sanitizeEmployee(emp: Employee): Employee {
  const validStatus = ['PNS', 'CPNS', 'PPPK', 'Non-ASN'].includes(emp.statusKepegawaian)
    ? emp.statusKepegawaian
    : 'PNS';
  const rawFolder = normalizeDriveUrl(emp.driveFolderUrl || '');
  const safeFolder = rawFolder && isValidDriveUrl(rawFolder) ? rawFolder : '';
  const docs = Array.isArray(emp.dokumenPendukung)
    ? emp.dokumenPendukung.slice(0, 12).map(sanitizeSupportingDoc)
    : [];

  return {
    id: sanitizeDocId(emp.id, 'emp'),
    no: num(emp.no, 0, 100000, 1),
    nama: str(emp.nama || 'Tanpa Nama', 160) || 'Tanpa Nama',
    tanggalLahir: str(emp.tanggalLahir, 20),
    jenisKelamin: emp.jenisKelamin === 'P' ? 'P' : 'L',
    nip: str(emp.nip, 40),
    nik: str(emp.nik, 32),
    npwp: str(emp.npwp, 40),
    pangkat: str(emp.pangkat, 100),
    golRuang: str(emp.golRuang, 30),
    jabatan: str(emp.jabatan, 180),
    pendidikan: str(emp.pendidikan, 80),
    jurusan: str(emp.jurusan, 150),
    tmtCpns: str(emp.tmtCpns, 20),
    tubelMulai: str(emp.tubelMulai, 20),
    tubelSelesai: str(emp.tubelSelesai, 20),
    spptTanggal: str(emp.spptTanggal, 20),
    spptAsal: str(emp.spptAsal, 180),
    tempatBertugas: str(emp.tempatBertugas, 180),
    keterangan: str(emp.keterangan, 500),
    statusKepegawaian: validStatus,
    bupAge: emp.bupAge === 60 ? 60 : 58,
    tmtKgbTerakhir: str(emp.tmtKgbTerakhir, 20),
    tmtPangkatTerakhir: str(emp.tmtPangkatTerakhir, 20),
    strBerlakuSampai: str(emp.strBerlakuSampai, 20),
    kontrakBerakhir: str(emp.kontrakBerakhir, 20),
    gajiPokok: num(emp.gajiPokok, 0, 100000000, 0),
    telepon: str(emp.telepon, 40),
    driveFolderUrl: safeFolder,
    dokumenPendukung: docs,
  };
}

export function sanitizeAbk(pos: AbkPosition): AbkPosition {
  const cluster = ['DINKES', 'LABKESDA', 'PUSKESMAS'].includes(pos.cluster)
    ? pos.cluster
    : 'PUSKESMAS';
  return {
    id: sanitizeDocId(pos.id, 'abk'),
    unitId: str(pos.unitId, 80),
    unitName: str(pos.unitName, 180),
    cluster,
    jabatan: str(pos.jabatan, 180),
    kelasJabatan: num(pos.kelasJabatan, 1, 20, 7),
    standarAbk: num(pos.standarAbk, 0, 1000, 0),
    kuotaKemenkes: num(pos.kuotaKemenkes, 0, 1000, 0),
    usulanFormasi: num(pos.usulanFormasi, 0, 1000, 0),
  };
}

export function sanitizeCuti(rec: CutiRecord): CutiRecord {
  return {
    id: sanitizeDocId(rec.id, 'cuti'),
    employeeId: str(rec.employeeId, 128),
    namaPegawai: str(rec.namaPegawai, 160),
    nip: str(rec.nip, 40),
    unit: str(rec.unit, 180),
    jenisCuti: rec.jenisCuti || 'Tahunan',
    tanggalMulai: str(rec.tanggalMulai, 20),
    tanggalSelesai: str(rec.tanggalSelesai, 20),
    jumlahHariKerja: num(rec.jumlahHariKerja, 0, 366, 0),
    alasan: str(rec.alasan, 500),
    status: rec.status || 'Menunggu Atasan',
    tanggalPengajuan: str(rec.tanggalPengajuan, 20),
  };
}

export function sanitizeMutasi(rec: MutasiRecord): MutasiRecord {
  return {
    id: sanitizeDocId(rec.id, 'mut'),
    employeeId: str(rec.employeeId, 128),
    namaPegawai: str(rec.namaPegawai, 160),
    nip: str(rec.nip, 40),
    jenis: rec.jenis || 'SPPT Internal',
    unitAsal: str(rec.unitAsal, 180),
    unitTujuan: str(rec.unitTujuan, 180),
    jabatanBaru: str(rec.jabatanBaru, 180),
    nomorSk: str(rec.nomorSk, 120),
    tmtSk: str(rec.tmtSk, 20),
    status: rec.status || 'Diusulkan',
    catatan: str(rec.catatan, 500),
  };
}

export function sanitizeKp(log: KpLog): KpLog {
  return {
    id: sanitizeDocId(log.id, 'kp'),
    employeeId: str(log.employeeId, 128),
    namaPegawai: str(log.namaPegawai, 160),
    nip: str(log.nip, 40),
    golLama: str(log.golLama, 30),
    golBaru: str(log.golBaru, 30),
    pangkatBaru: str(log.pangkatBaru, 100),
    nomorSk: str(log.nomorSk, 120),
    tmtSk: str(log.tmtSk, 20),
    status: log.status || 'Diusulkan',
  };
}

export function sanitizeKgb(rec: KgbSyncRecord): KgbSyncRecord {
  return {
    id: sanitizeDocId(rec.id, 'kgb'),
    employeeId: str(rec.employeeId, 128),
    nomorNota: str(rec.nomorNota, 120),
    tanggalNota: str(rec.tanggalNota, 20),
    tmtKgbBaru: str(rec.tmtKgbBaru, 20),
    gajiLama: num(rec.gajiLama, 0, 100000000, 0),
    gajiBaru: num(rec.gajiBaru, 0, 100000000, 0),
    status: rec.status || 'Nota Diterbitkan',
  };
}

export function sanitizeArticle(art: ArticleItem): ArticleItem {
  return {
    id: sanitizeDocId(art.id, 'art'),
    judul: str(art.judul || 'Informasi Kepegawaian', 250) || 'Informasi Kepegawaian',
    ringkasan: str(art.ringkasan, 600),
    isi: str(art.isi, 5000),
    kategori: str(art.kategori, 80),
    tanggal: str(art.tanggal, 20),
    penulis: str(art.penulis, 150),
    gambar: str(art.gambar, 500),
  };
}

export function sanitizeGallery(item: GalleryItem): GalleryItem {
  return {
    id: sanitizeDocId(item.id, 'gal'),
    judul: str(item.judul || 'Dokumentasi', 200) || 'Dokumentasi',
    lokasi: str(item.lokasi, 200),
    tanggal: str(item.tanggal, 20),
    kategori: str(item.kategori, 80),
    gambar: str(item.gambar, 500),
  };
}

function sanitizeSettingsPayload(s: AppSettings) {
  return {
    runningText: str(s.runningText, 1000),
    namaInstansi: str(s.namaInstansi, 200),
    alamatInstansi: str(s.alamatInstansi, 300),
    namaKadis: str(s.namaKadis, 150),
    nipKadis: str(s.nipKadis, 40),
    namaKasubag: str(s.namaKasubag, 150),
    nipKasubag: str(s.nipKasubag, 40),
    namaBendahara: str(s.namaBendahara, 150),
    nipBendahara: str(s.nipBendahara, 40),
    lastAutoBackup: str(s.lastAutoBackup, 40),
    updatedAt: serverTimestamp(),
  };
}

function sanitizePublicSettingsPayload(s: AppSettings) {
  return {
    runningText: str(s.runningText, 1000),
    namaInstansi: str(s.namaInstansi, 200),
    alamatInstansi: str(s.alamatInstansi, 300),
    namaKadis: str(s.namaKadis, 150),
    namaKasubag: str(s.namaKasubag, 150),
    namaBendahara: str(s.namaBendahara, 150),
    updatedAt: serverTimestamp(),
  };
}

/**
 * Resolves a verified Google Auth user into a PANDAWA UserAccount with strict RBAC.
 * Returns null if the email is not yet registered in staffAccess by Super Admin.
 */
export async function resolveGoogleUser(fbUser: FirebaseUser): Promise<UserAccount | null> {
  const email = (fbUser.email || '').trim().toLowerCase();
  if (!email || !fbUser.emailVerified) {
    throw new Error('Akun Google harus memiliki email terverifikasi untuk mengakses data cloud.');
  }

  const uid = sanitizeDocId(fbUser.uid, 'uid');
  const isBootstrap = BOOTSTRAPPED_ADMIN_EMAILS.includes(email);

  // 1. Check existing roleUsers/{uid}
  const roleRef = doc(db, 'roleUsers', uid);
  try {
    const existingRoleSnap = await getDoc(roleRef);
    if (existingRoleSnap.exists()) {
      const data = existingRoleSnap.data();
      if (data.aktif === false && !isBootstrap) {
        throw new Error('Akun Anda sedang dinonaktifkan oleh Super Admin.');
      }
      return {
        id: uid,
        username: email,
        password: '',
        nama: String(data.nama || (isBootstrap ? 'Maryati' : fbUser.displayName || email)),
        nip: String(data.nip || '-'),
        jabatan: String(data.jabatan || 'Pengguna Cloud'),
        role: isBootstrap ? 'super_admin' : (data.role as UserRole),
        aktif: true,
        assignedUnit: !isBootstrap && data.assignedUnit ? String(data.assignedUnit) : undefined,
      };
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('dinonaktifkan')) throw err;
    // Continue to bootstrap / staffAccess check
  }

  // 2. Bootstrapped Super Admin (Maryati / pandawadinkesp2kbkabkupang@gmail.com)
  if (isBootstrap) {
    const payload = {
      uid,
      email,
      nama: 'Maryati',
      jabatan: 'Super Admin Kepegawaian',
      nip: '-',
      role: 'super_admin' as UserRole,
      aktif: true,
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(roleRef, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `roleUsers/${uid}`);
    }
    return {
      id: uid,
      username: email,
      password: '',
      nama: 'Maryati',
      nip: '-',
      jabatan: 'Super Admin Kepegawaian',
      role: 'super_admin',
      aktif: true,
    };
  }

  // 3. Registered staffAccess/{emailHash}
  const accessId = await emailToAccessId(email);
  try {
    const accessSnap = await getDoc(doc(db, 'staffAccess', accessId));
    if (!accessSnap.exists()) return null;
    const access = accessSnap.data();
    if (access.aktif === false) {
      throw new Error('Izin akses akun Google Anda sedang dinonaktifkan oleh Super Admin.');
    }
    const role = access.role as UserRole;
    const assignedUnit =
      role === 'super_admin' ? '' : str(access.assignedUnit || '', 180);
    await setDoc(roleRef, {
      uid,
      email,
      nama: str(access.nama || fbUser.displayName || email, 150),
      jabatan: str(access.jabatan || 'Operator', 150),
      nip: str(access.nip || '-', 40),
      role,
      aktif: true,
      accessId,
      ...(assignedUnit ? { assignedUnit } : {}),
      updatedAt: serverTimestamp(),
    });
    return {
      id: uid,
      username: email,
      password: '',
      nama: str(access.nama || fbUser.displayName || email, 150),
      nip: str(access.nip || '-', 40),
      jabatan: str(access.jabatan || 'Operator', 150),
      role,
      aktif: true,
      assignedUnit: assignedUnit || undefined,
    };
  } catch (err) {
    if (err instanceof Error && err.message.includes('dinonaktifkan')) throw err;
    return null;
  }
}

export function subscribePublicPortal(handlers: {
  onSummary: (summary: PublicSummary | null) => void;
  onSettings: (settings: Partial<AppSettings>) => void;
  onArticles: (articles: ArticleItem[]) => void;
  onGallery: (gallery: GalleryItem[]) => void;
}): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  unsubs.push(
    onSnapshot(
      doc(db, 'publicMeta', 'summary'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as PublicSummary;
          if (
            typeof data?.total === 'number' &&
            data.buckets?.ALL &&
            data.buckets?.DINKES &&
            data.buckets?.UPTD &&
            data.unitCounts
          ) {
            handlers.onSummary(data);
          }
        }
      },
      () => {
        // Public summary may not exist before first cloud upload; fail softly.
      }
    )
  );

  unsubs.push(
    onSnapshot(
      doc(db, 'publicMeta', 'settings'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          handlers.onSettings({
            runningText: typeof data.runningText === 'string' ? data.runningText : undefined,
            namaInstansi: typeof data.namaInstansi === 'string' ? data.namaInstansi : undefined,
            alamatInstansi: typeof data.alamatInstansi === 'string' ? data.alamatInstansi : undefined,
            namaKadis: typeof data.namaKadis === 'string' ? data.namaKadis : undefined,
            namaKasubag: typeof data.namaKasubag === 'string' ? data.namaKasubag : undefined,
            namaBendahara: typeof data.namaBendahara === 'string' ? data.namaBendahara : undefined,
          });
        }
      },
      () => {
        // Soft fallback to default public settings if uninitialized.
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'articles'), limit(100)),
      (snap) => {
        if (!snap.empty) {
          const list = snap.docs
            .map((d) => {
              const raw = d.data() as ArticleItem;
              return sanitizeArticle({ ...raw, id: raw?.id || d.id });
            })
            .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
          handlers.onArticles(list);
        }
      },
      () => {
        // Soft fallback if collection empty/unavailable
      }
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'gallery'), limit(100)),
      (snap) => {
        if (!snap.empty) {
          const list = snap.docs
            .map((d) => {
              const raw = d.data() as GalleryItem;
              return sanitizeGallery({ ...raw, id: raw?.id || d.id });
            })
            .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
          handlers.onGallery(list);
        }
      },
      () => {
        // Soft fallback
      }
    )
  );

  return () => unsubs.forEach((fn) => fn());
}

export interface WorkspaceSyncHandlers {
  onInitializedMeta: (initialized: boolean) => void;
  onEmployees: (employees: Employee[]) => void;
  onAbk: (abk: AbkPosition[]) => void;
  onCuti: (cuti: CutiRecord[]) => void;
  onMutasi: (mutasi: MutasiRecord[]) => void;
  onKp: (kp: KpLog[]) => void;
  onKgb: (kgb: KgbSyncRecord[]) => void;
  onSettings: (settings: Partial<AppSettings>) => void;
  onActivityLogs: (logs: ActivityLog[]) => void;
  onStaffAccess: (list: StaffAccessRecord[]) => void;
  onSyncError: (err: unknown) => void;
}

export function subscribeWorkspaceData(
  role: UserRole,
  handlers: WorkspaceSyncHandlers
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];
  const isSuper = role === 'super_admin';
  const isKep = isSuper || role === 'admin_kepegawaian';
  const isKeu = isSuper || role === 'keuangan';

  unsubs.push(
    onSnapshot(
      doc(db, 'meta', 'state'),
      (snap) => {
        handlers.onInitializedMeta(snap.exists() && snap.data()?.initialized === true);
      },
      (err) => handlers.onSyncError(err)
    )
  );

  unsubs.push(
    onSnapshot(
      doc(db, 'settings', 'main'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          handlers.onSettings({
            runningText: str(d.runningText, 1000),
            namaInstansi: str(d.namaInstansi, 200),
            alamatInstansi: str(d.alamatInstansi, 300),
            namaKadis: str(d.namaKadis, 150),
            nipKadis: str(d.nipKadis, 40),
            namaKasubag: str(d.namaKasubag, 150),
            nipKasubag: str(d.nipKasubag, 40),
            namaBendahara: str(d.namaBendahara, 150),
            nipBendahara: str(d.nipBendahara, 40),
            lastAutoBackup: str(d.lastAutoBackup, 40),
          });
        }
      },
      (err) => handlers.onSyncError(err)
    )
  );

  // All authorized staff can read employees & ABK (bounded with limit)
  unsubs.push(
    onSnapshot(
      query(collection(db, 'employees'), limit(2000)),
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const raw = d.data() as Employee;
            return sanitizeEmployee({ ...raw, id: raw?.id || d.id });
          })
          .sort((a, b) => (a.no || 0) - (b.no || 0));
        handlers.onEmployees(list);
      },
      (err) => handlers.onSyncError(err)
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'abkPositions'), limit(1000)),
      (snap) => {
        handlers.onAbk(
          snap.docs.map((d) => {
            const raw = d.data() as AbkPosition;
            return sanitizeAbk({ ...raw, id: raw?.id || d.id });
          })
        );
      },
      (err) => handlers.onSyncError(err)
    )
  );

  if (isKep) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'cutiRecords'), limit(500)),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const raw = d.data() as CutiRecord;
              return sanitizeCuti({ ...raw, id: raw?.id || d.id });
            })
            .sort((a, b) => (b.tanggalPengajuan || '').localeCompare(a.tanggalPengajuan || ''));
          handlers.onCuti(list);
        },
        (err) => handlers.onSyncError(err)
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'mutasiRecords'), limit(500)),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const raw = d.data() as MutasiRecord;
              return sanitizeMutasi({ ...raw, id: raw?.id || d.id });
            })
            .sort((a, b) => (b.tmtSk || '').localeCompare(a.tmtSk || ''));
          handlers.onMutasi(list);
        },
        (err) => handlers.onSyncError(err)
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'kpLogs'), limit(500)),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const raw = d.data() as KpLog;
              return sanitizeKp({ ...raw, id: raw?.id || d.id });
            })
            .sort((a, b) => (b.tmtSk || '').localeCompare(a.tmtSk || ''));
          handlers.onKp(list);
        },
        (err) => handlers.onSyncError(err)
      )
    );
  }

  if (isKeu) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'kgbRecords'), limit(500)),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const raw = d.data() as KgbSyncRecord;
              return sanitizeKgb({ ...raw, id: raw?.id || d.id });
            })
            .sort((a, b) => (b.tanggalNota || '').localeCompare(a.tanggalNota || ''));
          handlers.onKgb(list);
        },
        (err) => handlers.onSyncError(err)
      )
    );
  }

  if (isSuper) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(200)),
        (snap) => {
          const list = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: str(data.id, 128),
              waktu: str(data.waktu, 40),
              pengguna: str(data.pengguna, 150),
              role: data.role as UserRole,
              modul: str(data.modul, 120),
              aksi: str(data.aksi, 120),
              detail: str(data.detail, 600),
            };
          });
          handlers.onActivityLogs(list);
        },
        (err) => handlers.onSyncError(err)
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'staffAccess'), limit(100)),
        (snap) => {
          handlers.onStaffAccess(snap.docs.map((d) => d.data() as StaffAccessRecord));
        },
        (err) => handlers.onSyncError(err)
      )
    );
  }

  return () => unsubs.forEach((fn) => fn());
}

// === Chunked Batch Utility (<= 400 ops per Firestore batch) ===
async function commitBatched<T>(
  items: T[],
  applyOp: (batch: ReturnType<typeof writeBatch>, item: T) => void
): Promise<void> {
  const CHUNK = 380;
  for (let i = 0; i < items.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const item of items.slice(i, i + CHUNK)) {
      applyOp(batch, item);
    }
    await batch.commit();
  }
}

export async function syncPublicSummaryToCloud(employees: Employee[]): Promise<void> {
  const summary = buildPublicSummary(employees);
  try {
    await setDoc(doc(db, 'publicMeta', 'summary'), {
      ...summary,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'publicMeta/summary');
  }
}

export async function writeActivityLogToCloud(
  entry: Omit<ActivityLog, 'id'> & { id?: string }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const id = sanitizeDocId(entry.id || `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'log');
  try {
    await setDoc(doc(db, 'activityLogs', id), {
      id,
      waktu: str(entry.waktu, 40),
      pengguna: str(entry.pengguna, 150),
      role: entry.role,
      modul: str(entry.modul, 120),
      aksi: str(entry.aksi, 120),
      detail: str(entry.detail, 600),
      actorUid: uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `activityLogs/${id}`);
  }
}

export async function upsertEmployeeToCloud(emp: Employee): Promise<void> {
  const clean = sanitizeEmployee(emp);
  try {
    await setDoc(doc(db, 'employees', clean.id), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `employees/${clean.id}`);
  }
}

export async function upsertEmployeesBatchToCloud(list: Employee[]): Promise<void> {
  try {
    await commitBatched(list, (batch, raw) => {
      const clean = sanitizeEmployee(raw);
      batch.set(doc(db, 'employees', clean.id), clean);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'employees');
  }
}

export async function deleteEmployeesBatchFromCloud(ids: string[]): Promise<void> {
  try {
    await commitBatched(ids, (batch, rawId) => {
      batch.delete(doc(db, 'employees', sanitizeDocId(rawId, 'emp')));
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'employees');
  }
}

export async function updateEmployeeKgbOnlyInCloud(
  id: string,
  tmtKgbTerakhir: string,
  gajiPokok: number
): Promise<void> {
  const docId = sanitizeDocId(id, 'emp');
  try {
    await updateDoc(doc(db, 'employees', docId), {
      tmtKgbTerakhir: str(tmtKgbTerakhir, 20),
      gajiPokok: num(gajiPokok, 0, 100000000, 0),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `employees/${docId}`);
  }
}

export async function upsertAbkToCloud(pos: AbkPosition): Promise<void> {
  const clean = sanitizeAbk(pos);
  try {
    await setDoc(doc(db, 'abkPositions', clean.id), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `abkPositions/${clean.id}`);
  }
}

export async function upsertAbkBatchToCloud(list: AbkPosition[]): Promise<void> {
  if (list.length === 0) return;
  try {
    await commitBatched(list, (batch, raw) => {
      const clean = sanitizeAbk(raw);
      batch.set(doc(db, 'abkPositions', clean.id), clean);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'abkPositions');
  }
}

export async function replaceAllAbkInCloud(
  nextPositions: AbkPosition[],
  existingIds: string[],
  canDelete: boolean
): Promise<void> {
  try {
    if (canDelete && existingIds.length > 0) {
      const keepIds = new Set(nextPositions.map((p) => sanitizeDocId(p.id, 'abk')));
      const toDelete = existingIds.filter((id) => !keepIds.has(sanitizeDocId(id, 'abk')));
      if (toDelete.length > 0) {
        await commitBatched(toDelete, (batch, id) => {
          batch.delete(doc(db, 'abkPositions', sanitizeDocId(id, 'abk')));
        });
      }
    }
    await commitBatched(nextPositions, (batch, raw) => {
      const clean = sanitizeAbk(raw);
      batch.set(doc(db, 'abkPositions', clean.id), clean);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'abkPositions');
  }
}

export async function upsertCutiToCloud(rec: CutiRecord): Promise<void> {
  const clean = sanitizeCuti(rec);
  try {
    await setDoc(doc(db, 'cutiRecords', clean.id), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `cutiRecords/${clean.id}`);
  }
}

export async function upsertCutiBatchToCloud(list: CutiRecord[]): Promise<void> {
  if (list.length === 0) return;
  try {
    await commitBatched(list, (batch, raw) => {
      const clean = sanitizeCuti(raw);
      batch.set(doc(db, 'cutiRecords', clean.id), clean);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'cutiRecords');
  }
}

export async function deleteCutiBatchFromCloud(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    await commitBatched(ids, (batch, rawId) => {
      batch.delete(doc(db, 'cutiRecords', sanitizeDocId(rawId, 'cuti')));
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'cutiRecords');
  }
}

export async function upsertMutasiToCloud(rec: MutasiRecord): Promise<void> {
  const clean = sanitizeMutasi(rec);
  try {
    await setDoc(doc(db, 'mutasiRecords', clean.id), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `mutasiRecords/${clean.id}`);
  }
}

export async function upsertMutasiBatchToCloud(list: MutasiRecord[]): Promise<void> {
  if (list.length === 0) return;
  try {
    await commitBatched(list, (batch, raw) => {
      const clean = sanitizeMutasi(raw);
      batch.set(doc(db, 'mutasiRecords', clean.id), clean);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'mutasiRecords');
  }
}

export async function deleteMutasiBatchFromCloud(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    await commitBatched(ids, (batch, rawId) => {
      batch.delete(doc(db, 'mutasiRecords', sanitizeDocId(rawId, 'mut')));
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'mutasiRecords');
  }
}

export async function upsertKpToCloud(log: KpLog): Promise<void> {
  const clean = sanitizeKp(log);
  try {
    await setDoc(doc(db, 'kpLogs', clean.id), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `kpLogs/${clean.id}`);
  }
}

export async function upsertKpBatchToCloud(list: KpLog[]): Promise<void> {
  if (list.length === 0) return;
  try {
    await commitBatched(list, (batch, raw) => {
      const clean = sanitizeKp(raw);
      batch.set(doc(db, 'kpLogs', clean.id), clean);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'kpLogs');
  }
}

export async function deleteKpBatchFromCloud(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    await commitBatched(ids, (batch, rawId) => {
      batch.delete(doc(db, 'kpLogs', sanitizeDocId(rawId, 'kp')));
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'kpLogs');
  }
}

export async function upsertKgbToCloud(rec: KgbSyncRecord): Promise<void> {
  const clean = sanitizeKgb(rec);
  try {
    await setDoc(doc(db, 'kgbRecords', clean.id), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `kgbRecords/${clean.id}`);
  }
}

export async function deleteKgbBatchFromCloud(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    await commitBatched(ids, (batch, rawId) => {
      batch.delete(doc(db, 'kgbRecords', sanitizeDocId(rawId, 'kgb')));
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'kgbRecords');
  }
}

export async function saveSettingsToCloud(settings: AppSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'main'), sanitizeSettingsPayload(settings));
    await setDoc(doc(db, 'publicMeta', 'settings'), sanitizePublicSettingsPayload(settings));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/main');
  }
}

export async function upsertArticleToCloud(art: ArticleItem): Promise<void> {
  const clean = sanitizeArticle(art);
  try {
    await setDoc(doc(db, 'articles', clean.id), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `articles/${clean.id}`);
  }
}

export async function deleteArticleFromCloud(id: string): Promise<void> {
  const docId = sanitizeDocId(id, 'art');
  try {
    await deleteDoc(doc(db, 'articles', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `articles/${docId}`);
  }
}

export async function upsertGalleryToCloud(item: GalleryItem): Promise<void> {
  const clean = sanitizeGallery(item);
  try {
    await setDoc(doc(db, 'gallery', clean.id), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `gallery/${clean.id}`);
  }
}

export async function deleteGalleryFromCloud(id: string): Promise<void> {
  const docId = sanitizeDocId(id, 'gal');
  try {
    await deleteDoc(doc(db, 'gallery', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `gallery/${docId}`);
  }
}

export async function upsertStaffAccessToCloud(input: {
  email: string;
  nama: string;
  jabatan: string;
  nip: string;
  role: UserRole;
  aktif: boolean;
  assignedUnit?: string;
}): Promise<StaffAccessRecord> {
  const email = input.email.trim().toLowerCase();
  const id = await emailToAccessId(email);
  const cleanUnit = input.role === 'super_admin' ? '' : str(input.assignedUnit || '', 180);
  const record: StaffAccessRecord = {
    id,
    email: str(email, 200),
    nama: str(input.nama, 150),
    jabatan: str(input.jabatan, 150),
    nip: str(input.nip || '-', 40),
    role: input.role,
    aktif: Boolean(input.aktif),
    ...(cleanUnit ? { assignedUnit: cleanUnit } : {}),
  };
  try {
    await setDoc(doc(db, 'staffAccess', id), {
      ...record,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staffAccess/${id}`);
  }
  return record;
}

export async function toggleStaffAccessInCloud(rec: StaffAccessRecord): Promise<void> {
  try {
    await updateDoc(doc(db, 'staffAccess', rec.id), {
      aktif: !rec.aktif,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `staffAccess/${rec.id}`);
  }
}

export async function deleteStaffAccessFromCloud(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'staffAccess', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `staffAccess/${id}`);
  }
}

/**
 * Deletes every document in a collection (Super Admin only — used for full reset/restore).
 */
async function clearCollection(path: string): Promise<void> {
  const snap = await getDocs(query(collection(db, path), limit(2500)));
  if (snap.empty) return;
  const ids = snap.docs.map((d) => d.id);
  await commitBatched(ids, (batch, id) => {
    batch.delete(doc(db, path, id));
  });
}

/**
 * Explicit one-click upload / migration of full AppState to Firestore (Super Admin only).
 * Used for initial cloud seeding, JSON Restore in cloud mode, and Reset to Seed.
 */
export async function pushFullStateToCloud(
  state: AppState,
  replaceExisting = false
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sesi Google tidak ditemukan.');

  try {
    if (replaceExisting) {
      await Promise.all([
        clearCollection('employees'),
        clearCollection('abkPositions'),
        clearCollection('cutiRecords'),
        clearCollection('mutasiRecords'),
        clearCollection('kpLogs'),
        clearCollection('kgbRecords'),
        clearCollection('articles'),
        clearCollection('gallery'),
      ]);
    }

    await commitBatched(state.employees, (batch, e) => {
      const clean = sanitizeEmployee(e);
      batch.set(doc(db, 'employees', clean.id), clean);
    });
    await commitBatched(state.abkPositions, (batch, p) => {
      const clean = sanitizeAbk(p);
      batch.set(doc(db, 'abkPositions', clean.id), clean);
    });
    await commitBatched(state.cutiRecords, (batch, c) => {
      const clean = sanitizeCuti(c);
      batch.set(doc(db, 'cutiRecords', clean.id), clean);
    });
    await commitBatched(state.mutasiRecords, (batch, m) => {
      const clean = sanitizeMutasi(m);
      batch.set(doc(db, 'mutasiRecords', clean.id), clean);
    });
    await commitBatched(state.kpLogs, (batch, k) => {
      const clean = sanitizeKp(k);
      batch.set(doc(db, 'kpLogs', clean.id), clean);
    });
    await commitBatched(state.kgbRecords, (batch, g) => {
      const clean = sanitizeKgb(g);
      batch.set(doc(db, 'kgbRecords', clean.id), clean);
    });
    await commitBatched(state.articles, (batch, a) => {
      const clean = sanitizeArticle(a);
      batch.set(doc(db, 'articles', clean.id), clean);
    });
    await commitBatched(state.gallery, (batch, g) => {
      const clean = sanitizeGallery(g);
      batch.set(doc(db, 'gallery', clean.id), clean);
    });

    await saveSettingsToCloud(state.settings);
    await syncPublicSummaryToCloud(state.employees);

    await setDoc(doc(db, 'meta', 'state'), {
      initialized: true,
      initializedBy: uid,
      employeeCount: state.employees.length,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meta/state');
  }
}
