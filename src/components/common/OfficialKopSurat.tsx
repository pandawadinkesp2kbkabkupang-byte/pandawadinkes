import React from 'react';
import { OFFICIAL_KOP_SURAT } from '../../utils/kopSurat';
import { KupangCrestLogo } from './BrandLogos';

interface OfficialKopSuratProps {
  /** Ukuran logo (default: 'md' = w-[72px] h-[72px]) */
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Kop Surat Resmi Pemerintah Kabupaten Kupang —
 * Logo selalu rapat & proporsional di samping blok teks sebagaimana lazimnya
 * naskah dinas resmi, baik pada halaman A4 maupun Landscape lebar.
 */
export const OfficialKopSurat: React.FC<OfficialKopSuratProps> = ({
  size = 'md',
  className = '',
}) => {
  const logoCls =
    size === 'sm' ? 'w-16 h-16' : size === 'lg' ? 'w-20 h-20' : 'w-[74px] h-[74px]';

  return (
    <div
      className={`w-full pb-2.5 border-b-4 border-double border-slate-900 text-slate-950 ${className}`}
    >
      <div className="flex items-center justify-center gap-3 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:items-center sm:gap-0 print:grid print:grid-cols-[1fr_auto_1fr] print:items-center print:gap-0">
        <div className="shrink-0 sm:justify-self-end sm:pr-4 md:pr-5 print:justify-self-end print:pr-5">
          <KupangCrestLogo className={logoCls} />
        </div>
        <div className="text-center leading-tight min-w-0">
          <p className="text-[11px] sm:text-[13px] font-semibold tracking-wide uppercase sm:whitespace-nowrap print:whitespace-nowrap">
            {OFFICIAL_KOP_SURAT.line1}
          </p>
          <p className="text-[13px] sm:text-[16px] font-extrabold tracking-tight uppercase mt-0.5 sm:whitespace-nowrap print:whitespace-nowrap">
            {OFFICIAL_KOP_SURAT.line2}
          </p>
          <p className="text-[13px] sm:text-[16px] font-extrabold tracking-tight uppercase sm:whitespace-nowrap print:whitespace-nowrap">
            {OFFICIAL_KOP_SURAT.line3}
          </p>
          <p className="text-[10px] sm:text-[11.5px] font-medium text-slate-800 mt-0.5 sm:whitespace-nowrap print:whitespace-nowrap">
            {OFFICIAL_KOP_SURAT.line4}
          </p>
        </div>
        <div className="hidden sm:block print:block" aria-hidden="true" />
      </div>
    </div>
  );
};
