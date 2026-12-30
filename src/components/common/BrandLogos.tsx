import React from 'react';

interface LogoProps {
  className?: string;
}

/** Custom SVG emblem inspired by Pemerintah Kabupaten Kupang civic shield */
export const KupangCrestLogo: React.FC<LogoProps> = ({ className = 'w-9 h-9' }) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="Lambang Pemerintah Kabupaten Kupang"
  >
    <path
      d="M24 3L6 9.5V23.5C6 34.4 13.7 42.7 24 45.5C34.3 42.7 42 34.4 42 23.5V9.5L24 3Z"
      fill="#0F766E"
      stroke="#F59E0B"
      strokeWidth="2.2"
    />
    <path
      d="M24 7.5L10.5 12.4V23C10.5 31.3 16.2 37.8 24 40.4C31.8 37.8 37.5 31.3 37.5 23V12.4L24 7.5Z"
      fill="#042F2E"
    />
    {/* Five-point star */}
    <path
      d="M24 12.2L25.6 16.2L29.9 16.5L26.6 19.3L27.7 23.5L24 21.2L20.3 23.5L21.4 19.3L18.1 16.5L22.4 16.2L24 12.2Z"
      fill="#F59E0B"
    />
    {/* Symbolic Sasando / Health arc */}
    <path
      d="M15.5 29.5C18 26.8 21 25.5 24 25.5C27 25.5 30 26.8 32.5 29.5"
      stroke="#5EEAD4"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path
      d="M17.5 33.2C19.6 31.4 21.8 30.5 24 30.5C26.2 30.5 28.4 31.4 30.5 33.2"
      stroke="#F59E0B"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <line x1="24" y1="25.5" x2="24" y2="35.5" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

/** Custom geometric emblem for PANDAWA-DINKESP2KB */
export const PandawaLogo: React.FC<LogoProps> = ({ className = 'w-9 h-9' }) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="Logo PANDAWA-DINKESP2KB"
  >
    <rect x="3" y="3" width="42" height="42" rx="11" fill="#0F766E" />
    <path
      d="M24 11V37M11 24H37"
      stroke="rgba(255,255,255,0.22)"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
    <path
      d="M15 31L21 21L26.5 26.5L33 16"
      stroke="#FFFFFF"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="33" cy="16" r="3.5" fill="#F59E0B" />
    <circle cx="15" cy="31" r="2.2" fill="#99F6E4" />
  </svg>
);
