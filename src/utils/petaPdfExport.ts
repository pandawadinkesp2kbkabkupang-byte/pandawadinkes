export interface PetaPdfPageLayout {
  orientation: 'landscape' | 'portrait';
  pageWidthMm: number;
  pageHeightMm: number;
  marginMm: number;
  imageWidthMm: number;
  imageHeightMm: number;
  imageOffsetYmm: number;
}

/**
 * Menghitung ukuran halaman PDF agar seluruh bagan Peta Jabatan tampil utuh,
 * proporsional (lebar baku A4 Landscape 297 mm), tanpa terpotong antarhalaman.
 */
export function computePetaPdfPageLayout(
  pixelWidth: number,
  pixelHeight: number,
  marginMm = 8
): PetaPdfPageLayout {
  const safeW = Math.max(1, pixelWidth);
  const safeH = Math.max(1, pixelHeight);
  const pageWidthMm = 297; // A4 Landscape width
  const usableW = pageWidthMm - marginMm * 2;
  const imageWidthMm = usableW;
  const imageHeightMm = usableW * (safeH / safeW);
  const minA4LandscapeH = 210;
  const pageHeightMm = Math.max(minA4LandscapeH, Math.ceil(imageHeightMm + marginMm * 2));
  const imageOffsetYmm =
    imageHeightMm + marginMm * 2 < minA4LandscapeH
      ? Math.max(marginMm, (minA4LandscapeH - imageHeightMm) / 2)
      : marginMm;

  return {
    orientation: pageWidthMm >= pageHeightMm ? 'landscape' : 'portrait',
    pageWidthMm,
    pageHeightMm,
    marginMm,
    imageWidthMm,
    imageHeightMm,
    imageOffsetYmm,
  };
}

function buildSafePdfFilename(unitLabel: string): string {
  const slug = unitLabel
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  const dateTag = new Date().toISOString().slice(0, 10);
  return `Peta_Jabatan_${slug || 'Unit'}_Landscape_${dateTag}.pdf`;
}

/**
 * Merender elemen kanvas bagan Peta Jabatan menjadi berkas PDF Landscape beresolusi tinggi
 * (lengkap dengan Kop Surat berlogo Kabupaten Kupang, tabel formasi, & tanda tangan)
 * dan langsung mengunduhnya ke perangkat pengguna — berfungsi baik di luar maupun di dalam iframe.
 */
export async function exportPetaJabatanPdf(
  canvasEl: HTMLElement,
  unitLabel: string
): Promise<string> {
  const [{ toPng }, { jsPDF }] = await Promise.all([
    import('html-to-image'),
    import('jspdf'),
  ]);

  // Pastikan seluruh gambar (termasuk logo Kabupaten Kupang) telah ter-decode sebelum rasterisasi
  const imgs = Array.from(canvasEl.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) => {
      if (img.complete) {
        return typeof img.decode === 'function' ? img.decode().catch(() => undefined) : Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        img.addEventListener('load', () => resolve(), { once: true });
        img.addEventListener('error', () => resolve(), { once: true });
      });
    })
  );

  const naturalW = Math.max(canvasEl.offsetWidth, canvasEl.scrollWidth, 1280);
  const naturalH = Math.max(canvasEl.offsetHeight, canvasEl.scrollHeight, 600);

  const dataUrl = await toPng(canvasEl, {
    width: naturalW,
    height: naturalH,
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    cacheBust: true,
    skipFonts: true,
    filter: (node) => {
      if (node instanceof HTMLElement && node.classList.contains('no-print')) {
        return false;
      }
      return true;
    },
    style: {
      transform: 'none',
      transformOrigin: 'top left',
      width: `${naturalW}px`,
      margin: '0',
      backgroundColor: '#ffffff',
    },
  });

  const layout = computePetaPdfPageLayout(naturalW, naturalH);
  const pdf = new jsPDF({
    orientation: layout.orientation,
    unit: 'mm',
    format: [layout.pageWidthMm, layout.pageHeightMm],
    compress: true,
  });

  pdf.setProperties({
    title: `Peta Jabatan ${unitLabel} - DinkesP2KB Kabupaten Kupang`,
    subject: 'Lampiran II Keputusan Bupati Kupang No. 652/KEP/HK/2025',
    creator: 'PANDAWA-DINKESP2KB Kabupaten Kupang',
  });

  pdf.addImage(
    dataUrl,
    'PNG',
    layout.marginMm,
    layout.imageOffsetYmm,
    layout.imageWidthMm,
    layout.imageHeightMm,
    undefined,
    'FAST'
  );

  const filename = buildSafePdfFilename(unitLabel);
  pdf.save(filename);
  return filename;
}
