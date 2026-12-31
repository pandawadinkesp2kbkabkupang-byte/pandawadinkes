import React from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { DocumentCategory, Employee } from '../../types';
import { getEmployeeDocumentStatusBadges } from '../../utils/driveEcosystem';

interface VerifiedDocBadgesProps {
  employee?: Employee | null;
  filterCategories?: DocumentCategory[];
  onClickCategory?: (kategori: DocumentCategory) => void;
  maxItems?: number;
}

export const VerifiedDocBadges: React.FC<VerifiedDocBadgesProps> = ({
  employee,
  filterCategories,
  onClickCategory,
  maxItems = 4,
}) => {
  const allBadges = getEmployeeDocumentStatusBadges(employee);
  const filtered = filterCategories
    ? allBadges.filter((b) => filterCategories.includes(b.kategori))
    : allBadges;
  if (filtered.length === 0) return null;

  const visible = filtered.slice(0, maxItems);
  const hiddenCount = filtered.length - visible.length;

  return (
    <div className="flex flex-wrap items-center gap-1 mt-1">
      {visible.map((badge) => {
        const isVerified = badge.status === 'verified';
        const isMismatch = badge.status === 'mismatch';
        const classes = isVerified
          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
          : isMismatch
            ? 'bg-red-50 border-red-200 text-red-800 hover:bg-red-100'
            : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100';

        const content = (
          <>
            {isVerified ? (
              <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
            ) : isMismatch ? (
              <ShieldAlert className="w-3 h-3 text-red-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
            )}
            <span className="leading-none">
              {badge.kategori}:{' '}
              <strong>
                {isVerified
                  ? 'Berkas Terverifikasi'
                  : isMismatch
                    ? 'Tidak Sesuai'
                    : 'Perlu Verifikasi'}
              </strong>
            </span>
          </>
        );

        if (onClickCategory) {
          return (
            <button
              key={badge.kategori}
              type="button"
              onClick={() => onClickCategory(badge.kategori)}
              title={`Lihat dokumen ${badge.kategori} (${badge.count} berkas)`}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap transition-colors ${classes}`}
            >
              {content}
            </button>
          );
        }

        return (
          <span
            key={badge.kategori}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap ${classes}`}
          >
            {content}
          </span>
        );
      })}
      {hiddenCount > 0 && (
        <span className="text-[10px] font-semibold text-slate-500">+{hiddenCount} lainnya</span>
      )}
    </div>
  );
};
