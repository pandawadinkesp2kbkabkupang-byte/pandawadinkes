import type {
  CutiRecord,
  Employee,
  KgbSyncRecord,
  KpLog,
  MutasiRecord,
} from '../types';

export function normalizeNameKey(raw: string | undefined | null): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function normalizeNipKey(raw: string | undefined | null): string {
  const cleaned = String(raw ?? '').replace(/\s+/g, '').trim();
  if (!cleaned || cleaned === '-') return '';
  return cleaned;
}

export interface MasterEmployeeLookup {
  byId: Map<string, Employee>;
  byNip: Map<string, Employee>;
  byUniqueName: Map<string, Employee>;
}

export function buildMasterEmployeeLookup(employees: Employee[]): MasterEmployeeLookup {
  const byId = new Map<string, Employee>();
  const byNip = new Map<string, Employee>();
  const nameCounts = new Map<string, number>();
  const nameCandidate = new Map<string, Employee>();

  for (const emp of employees) {
    byId.set(emp.id, emp);
    const nip = normalizeNipKey(emp.nip);
    if (nip && !byNip.has(nip)) {
      byNip.set(nip, emp);
    }
    const nameKey = normalizeNameKey(emp.nama);
    if (nameKey) {
      nameCounts.set(nameKey, (nameCounts.get(nameKey) ?? 0) + 1);
      nameCandidate.set(nameKey, emp);
    }
  }

  const byUniqueName = new Map<string, Employee>();
  for (const [nameKey, count] of nameCounts) {
    if (count === 1) {
      const emp = nameCandidate.get(nameKey);
      if (emp) byUniqueName.set(nameKey, emp);
    }
  }

  return { byId, byNip, byUniqueName };
}

/**
 * Resolves the canonical Employee record from Master Data for any linked record.
 * Matching order: exact employeeId -> exact NIP -> unique normalized name.
 * Never creates or invents missing employees.
 */
export function findMasterEmployeeForRecord(
  lookup: MasterEmployeeLookup,
  ref: { employeeId?: string; nip?: string; namaPegawai?: string }
): Employee | undefined {
  if (ref.employeeId) {
    const direct = lookup.byId.get(ref.employeeId);
    if (direct) return direct;
  }
  const nip = normalizeNipKey(ref.nip);
  if (nip) {
    const byNip = lookup.byNip.get(nip);
    if (byNip) return byNip;
  }
  const nameKey = normalizeNameKey(ref.namaPegawai);
  if (nameKey) {
    const byName = lookup.byUniqueName.get(nameKey);
    if (byName) return byName;
  }
  return undefined;
}

export interface LinkedMasterCollections {
  employees: Employee[];
  cutiRecords: CutiRecord[];
  mutasiRecords: MutasiRecord[];
  kpLogs: KpLog[];
  kgbRecords: KgbSyncRecord[];
}

export interface ReconciledMasterResult {
  cutiRecords: CutiRecord[];
  mutasiRecords: MutasiRecord[];
  kpLogs: KpLog[];
  kgbRecords: KgbSyncRecord[];
  updated: {
    cuti: CutiRecord[];
    mutasi: MutasiRecord[];
    kp: KpLog[];
    kgb: KgbSyncRecord[];
  };
  removedIds: {
    cuti: string[];
    mutasi: string[];
    kp: string[];
    kgb: string[];
  };
  removedCount: number;
  updatedCount: number;
  changed: boolean;
}

/**
 * Guarantees that EVERY linked record across Cuti, Mutasi/SPPT, KP, and KGB
 * belongs to an existing employee in Master Data (`employees`), and refreshes
 * denormalized identity fields (`employeeId`, `namaPegawai`, `nip`, and unit
 * for pending records) directly from Master Data.
 */
export function reconcileStateWithMasterEmployees(
  data: LinkedMasterCollections
): ReconciledMasterResult {
  const lookup = buildMasterEmployeeLookup(data.employees);

  const cutiRecords: CutiRecord[] = [];
  const updatedCuti: CutiRecord[] = [];
  const removedCuti: string[] = [];

  for (const rec of data.cutiRecords) {
    const emp = findMasterEmployeeForRecord(lookup, rec);
    if (!emp) {
      removedCuti.push(rec.id);
      continue;
    }
    const isFinal = rec.status === 'Disetujui' || rec.status === 'Ditolak';
    const nextUnit = isFinal ? rec.unit : emp.tempatBertugas;
    if (
      rec.employeeId !== emp.id ||
      rec.namaPegawai !== emp.nama ||
      rec.nip !== emp.nip ||
      rec.unit !== nextUnit
    ) {
      const patched: CutiRecord = {
        ...rec,
        employeeId: emp.id,
        namaPegawai: emp.nama,
        nip: emp.nip,
        unit: nextUnit,
      };
      cutiRecords.push(patched);
      updatedCuti.push(patched);
    } else {
      cutiRecords.push(rec);
    }
  }

  const mutasiRecords: MutasiRecord[] = [];
  const updatedMutasi: MutasiRecord[] = [];
  const removedMutasi: string[] = [];

  for (const rec of data.mutasiRecords) {
    const emp = findMasterEmployeeForRecord(lookup, rec);
    if (!emp) {
      removedMutasi.push(rec.id);
      continue;
    }
    const isPublished = rec.status === 'SK Diterbitkan';
    const nextUnitAsal = isPublished ? rec.unitAsal : emp.tempatBertugas;
    if (
      rec.employeeId !== emp.id ||
      rec.namaPegawai !== emp.nama ||
      rec.nip !== emp.nip ||
      rec.unitAsal !== nextUnitAsal
    ) {
      const patched: MutasiRecord = {
        ...rec,
        employeeId: emp.id,
        namaPegawai: emp.nama,
        nip: emp.nip,
        unitAsal: nextUnitAsal,
      };
      mutasiRecords.push(patched);
      updatedMutasi.push(patched);
    } else {
      mutasiRecords.push(rec);
    }
  }

  const kpLogs: KpLog[] = [];
  const updatedKp: KpLog[] = [];
  const removedKp: string[] = [];

  for (const log of data.kpLogs) {
    const emp = findMasterEmployeeForRecord(lookup, log);
    if (!emp) {
      removedKp.push(log.id);
      continue;
    }
    if (
      log.employeeId !== emp.id ||
      log.namaPegawai !== emp.nama ||
      log.nip !== emp.nip
    ) {
      const patched: KpLog = {
        ...log,
        employeeId: emp.id,
        namaPegawai: emp.nama,
        nip: emp.nip,
      };
      kpLogs.push(patched);
      updatedKp.push(patched);
    } else {
      kpLogs.push(log);
    }
  }

  const kgbRecords: KgbSyncRecord[] = [];
  const updatedKgb: KgbSyncRecord[] = [];
  const removedKgb: string[] = [];

  for (const rec of data.kgbRecords) {
    const emp = findMasterEmployeeForRecord(lookup, { employeeId: rec.employeeId });
    if (!emp) {
      removedKgb.push(rec.id);
      continue;
    }
    if (rec.employeeId !== emp.id) {
      const patched: KgbSyncRecord = { ...rec, employeeId: emp.id };
      kgbRecords.push(patched);
      updatedKgb.push(patched);
    } else {
      kgbRecords.push(rec);
    }
  }

  const removedCount =
    removedCuti.length + removedMutasi.length + removedKp.length + removedKgb.length;
  const updatedCount =
    updatedCuti.length + updatedMutasi.length + updatedKp.length + updatedKgb.length;

  return {
    cutiRecords,
    mutasiRecords,
    kpLogs,
    kgbRecords,
    updated: {
      cuti: updatedCuti,
      mutasi: updatedMutasi,
      kp: updatedKp,
      kgb: updatedKgb,
    },
    removedIds: {
      cuti: removedCuti,
      mutasi: removedMutasi,
      kp: removedKp,
      kgb: removedKgb,
    },
    removedCount,
    updatedCount,
    changed: removedCount > 0 || updatedCount > 0,
  };
}
