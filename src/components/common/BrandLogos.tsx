import React from 'react';

interface LogoProps {
  className?: string;
  onDark?: boolean;
}

/** Lambang resmi Pemerintah Kabupaten Kupang */
export const KupangCrestLogo: React.FC<LogoProps> = ({ className = 'w-9 h-9' }) => (
  <img
    src="/assets/aistudio/image_2878e2c5.png"
    alt="Lambang Pemerintah Kabupaten Kupang"
    className={`object-contain select-none ${className}`}
    draggable={false}
  />
);

/** Logo resmi PANDAWA: Pangkalan Data Pegawai - DinkesP2KB Kabupaten Kupang */
export const PandawaLogo: React.FC<LogoProps> = ({ className = 'w-9 h-9', onDark = false }) => {
  if (onDark) {
    return (
      <span className={`${className.includes('hidden') ? '' : 'inline-flex '}items-center justify-center rounded-lg bg-white p-0.5 shadow-xs ${className}`}>
        <img
          src="/assets/aistudio/image_30c81714.png"
          alt="Logo PANDAWA - Pangkalan Data Pegawai DinkesP2KB Kabupaten Kupang"
          className="w-full h-full object-contain select-none"
          draggable={false}
        />
      </span>
    );
  }
  return (
    <img
      src="/assets/aistudio/image_30c81714.png"
      alt="Logo PANDAWA - Pangkalan Data Pegawai DinkesP2KB Kabupaten Kupang"
      className={`object-contain select-none ${className}`}
      draggable={false}
    />
  );
};
