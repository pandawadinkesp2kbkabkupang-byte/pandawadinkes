import React from 'react';

interface LogoProps {
  className?: string;
  onDark?: boolean;
}

/** Lambang resmi Pemerintah Kabupaten Kupang */
export const KupangCrestLogo: React.FC<LogoProps> = ({ className = 'w-9 h-9', onDark = false }) => (
  <img
    src="/assets/aistudio/image_2878e2c5.png"
    alt="Lambang Pemerintah Kabupaten Kupang"
    className={`object-contain select-none ${onDark ? 'drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]' : ''} ${className}`}
    draggable={false}
  />
);

/** Logo resmi PANDAWA: Pangkalan Data Pegawai - DinkesP2KB Kabupaten Kupang */
export const PandawaLogo: React.FC<LogoProps> = ({ className = 'w-9 h-9', onDark = false }) => (
  <img
    src="/assets/aistudio/image_30c81714.png"
    alt="Logo PANDAWA - Pangkalan Data Pegawai DinkesP2KB Kabupaten Kupang"
    className={`object-contain select-none ${onDark ? 'drop-shadow-[0_1px_6px_rgba(255,255,255,0.28)]' : ''} ${className}`}
    draggable={false}
  />
);
