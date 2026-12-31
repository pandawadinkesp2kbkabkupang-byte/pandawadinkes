import React, { useMemo, useState } from 'react';
import { MapPin, Building2, Users, X, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { ClusterType, Employee, UnitWork } from '../../types';
import { UNITS } from '../../data/units';

import { UnitCountBreakdown } from '../../firebase/publicSummary';

interface KupangFacilityMapProps {
  employees: Employee[];
  unitCounts?: Record<string, UnitCountBreakdown>;
  onSelectUnit?: (unitName: string) => void;
}

// Geographic bounding box covering Pulau Semau, Kupang Barat/Timur, Amarasi, Fatuleu, Amfoang
const MAP_BOUNDS = {
  minLng: 123.30,
  maxLng: 124.16,
  minLat: -10.40,
  maxLat: -9.28,
};

function project(lat: number, lng: number): { x: number; y: number } {
  const x = ((lng - MAP_BOUNDS.minLng) / (MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng)) * 760 + 40;
  const y = ((MAP_BOUNDS.maxLat - lat) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat)) * 420 + 30;
  return { x, y };
}

export const KupangFacilityMap: React.FC<KupangFacilityMapProps> = ({ employees, unitCounts, onSelectUnit }) => {
  const [filterCluster, setFilterCluster] = useState<'ALL' | ClusterType>('ALL');
  const [selectedUnit, setSelectedUnit] = useState<UnitWork | null>(UNITS.find((u) => u.id === 'pkm-tarus') || null);
  const [zoom, setZoom] = useState(1);

  const countByUnit = useMemo(() => {
    const map = new Map<string, { total: number; pns: number; pppk: number; nonAsn: number }>();
    if (unitCounts) {
      for (const [k, v] of Object.entries(unitCounts)) {
        map.set(k, v);
      }
      return map;
    }
    for (const e of employees) {
      const cur = map.get(e.tempatBertugas) || { total: 0, pns: 0, pppk: 0, nonAsn: 0 };
      cur.total += 1;
      if (e.statusKepegawaian === 'PNS' || e.statusKepegawaian === 'CPNS') cur.pns += 1;
      else if (e.statusKepegawaian === 'PPPK') cur.pppk += 1;
      else cur.nonAsn += 1;
      map.set(e.tempatBertugas, cur);
    }
    return map;
  }, [employees, unitCounts]);

  // Group the 9 Dinkes Induk units into 1 pin at Oelamasi HQ for visual clarity
  const mapNodes = useMemo(() => {
    const list: { unit: UnitWork; isHq?: boolean; totalCount: number; x: number; y: number }[] = [];
    const dinkesUnits = UNITS.filter((u) => u.cluster === 'DINKES');
    if (filterCluster === 'ALL' || filterCluster === 'DINKES') {
      const hqTotal = dinkesUnits.reduce((acc, u) => acc + (countByUnit.get(u.name)?.total || 0), 0);
      const p = project(-10.125, 123.871);
      list.push({
        unit: {
          ...dinkesUnits[1],
          name: 'Dinas Kesehatan Induk (9 Unit Kerja)',
          shortName: 'Dinkes Induk (9)',
          district: 'Kupang Timur · Oelamasi',
        },
        isHq: true,
        totalCount: hqTotal,
        x: p.x,
        y: p.y,
      });
    }

    UNITS.filter((u) => u.cluster !== 'DINKES').forEach((u) => {
      if (filterCluster !== 'ALL' && u.cluster !== filterCluster) return;
      const p = project(u.lat, u.lng);
      list.push({
        unit: u,
        totalCount: countByUnit.get(u.name)?.total || 0,
        x: p.x,
        y: p.y,
      });
    });
    return list;
  }, [filterCluster, countByUnit]);

  const selectedStats = useMemo(() => {
    if (!selectedUnit) return { total: 0, pns: 0, pppk: 0, nonAsn: 0 };
    if (selectedUnit.name.startsWith('Dinas Kesehatan Induk')) {
      return UNITS.filter((u) => u.cluster === 'DINKES').reduce(
        (acc, u) => {
          const s = countByUnit.get(u.name);
          if (!s) return acc;
          return {
            total: acc.total + s.total,
            pns: acc.pns + s.pns,
            pppk: acc.pppk + s.pppk,
            nonAsn: acc.nonAsn + s.nonAsn,
          };
        },
        { total: 0, pns: 0, pppk: 0, nonAsn: 0 }
      );
    }
    return countByUnit.get(selectedUnit.name) || { total: 0, pns: 0, pppk: 0, nonAsn: 0 };
  }, [selectedUnit, countByUnit]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(['ALL', 'DINKES', 'LABKESDA', 'PUSKESMAS'] as const).map((key) => {
            const label =
              key === 'ALL' ? 'Semua (36)' : key === 'DINKES' ? 'Dinkes Induk' : key === 'LABKESDA' ? 'Labkesda' : '26 Puskesmas';
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilterCluster(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filterCluster === key
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50"
            aria-label="Perkecil peta"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono tabular-nums text-slate-600 w-12 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))))}
            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50"
            aria-label="Perbesar peta"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50"
            aria-label="Reset zoom peta"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Map Viewport + Side Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-8 relative bg-[#EFF6F6] overflow-auto border-b lg:border-b-0 lg:border-r border-slate-200">
          <div className="min-w-[600px] overflow-hidden">
            <svg
              viewBox="0 0 840 480"
              className="w-full h-auto block transition-transform duration-200 origin-center"
              style={{ transform: `scale(${zoom})` }}
              role="img"
              aria-label="Peta interaktif lokasi fasilitas kesehatan Kabupaten Kupang"
            >
              {/* Subtle geographic graticule */}
              <defs>
                <pattern id="kupangGrid" width="80" height="80" patternUnits="userSpaceOnUse">
                  <path d="M 80 0 L 0 0 0 80" fill="none" stroke="#CBD5E1" strokeWidth="0.6" strokeDasharray="3 4" />
                </pattern>
              </defs>
              <rect width="840" height="480" fill="url(#kupangGrid)" />

              {/* Stylized landmass silhouette of Pulau Semau */}
              <path
                d="M 76 340 Q 95 302 128 310 Q 152 332 142 380 Q 124 415 96 420 Q 68 398 76 340 Z"
                fill="#D6EAE7"
                stroke="#0F766E"
                strokeWidth="1.2"
                strokeOpacity="0.45"
              />
              <text x="108" y="438" textAnchor="middle" fill="#475569" fontSize="10" fontWeight="500">
                P. Semau
              </text>

              {/* Stylized landmass silhouette of Mainland Kabupaten Kupang */}
              <path
                d="M 218 370 L 252 308 L 315 270 L 368 228 L 418 142 L 478 96 L 560 68 L 665 38 L 758 50 L 792 114 L 782 204 L 774 300 L 732 365 L 662 406 L 570 438 L 468 422 L 362 394 L 285 388 Z"
                fill="#D6EAE7"
                stroke="#0F766E"
                strokeWidth="1.4"
                strokeOpacity="0.45"
              />

              {/* Subtle regional reference labels placed in open space away from pins */}
              <text x="530" y="76" textAnchor="middle" fill="#0F766E" fillOpacity="0.48" fontSize="10" fontWeight="700" letterSpacing="0.8">
                AMFOANG &amp; PERBATASAN
              </text>
              <text x="430" y="218" textAnchor="middle" fill="#0F766E" fillOpacity="0.48" fontSize="10" fontWeight="700" letterSpacing="0.8">
                FATULEU
              </text>
              <text x="615" y="424" textAnchor="middle" fill="#0F766E" fillOpacity="0.48" fontSize="10" fontWeight="700" letterSpacing="0.8">
                AMARASI
              </text>
              <text x="242" y="346" textAnchor="middle" fill="#0F766E" fillOpacity="0.48" fontSize="10" fontWeight="700" letterSpacing="0.8">
                TELUK KUPANG
              </text>

              {/* Trans-Timor road guide */}
              <path
                d="M 290 340 L 385 335 L 485 330 L 565 292 L 650 250 L 732 230"
                fill="none"
                stroke="#94A3B8"
                strokeWidth="1.4"
                strokeDasharray="5 5"
              />

              {/* Interactive Pins with collision-free label positioning */}
              {mapNodes.map((node) => {
                const isSelected = selectedUnit?.id === node.unit.id;
                const fill = node.isHq
                  ? '#0F766E'
                  : node.unit.cluster === 'LABKESDA'
                  ? '#D97706'
                  : '#0D9488';
                const radius = node.isHq ? 10 : node.unit.cluster === 'LABKESDA' ? 8 : 6;

                // Custom label offsets for dense clusters (Oelamasi / Semau / Amfoang Timur)
                let labelDx = 0;
                let labelDy = -radius - 6;
                let anchor: 'middle' | 'start' | 'end' = 'middle';
                let shortLabel = node.unit.shortName;

                if (node.isHq) {
                  shortLabel = 'Dinkes Induk';
                  labelDx = 14;
                  labelDy = 14;
                  anchor = 'start';
                } else if (node.unit.id === 'uptd-labkesda') {
                  shortLabel = 'Labkesda';
                  labelDx = -12;
                  labelDy = 4;
                  anchor = 'end';
                } else if (node.unit.id === 'pkm-naibonat') {
                  labelDx = 2;
                  labelDy = -12;
                  anchor = 'middle';
                } else if (node.unit.id === 'pkm-oesao') {
                  labelDx = -8;
                  labelDy = 16;
                  anchor = 'end';
                } else if (node.unit.id === 'pkm-bokong') {
                  labelDx = 10;
                  labelDy = 4;
                  anchor = 'start';
                } else if (node.unit.id === 'pkm-baun') {
                  labelDy = 17;
                } else if (node.unit.id === 'pkm-oekabiti') {
                  labelDy = -10;
                } else if (node.unit.id === 'pkm-sonraen') {
                  labelDy = 17;
                } else if (node.unit.id === 'pkm-buraen') {
                  labelDy = 17;
                } else if (node.unit.id === 'pkm-netemnanu') {
                  labelDx = 8;
                  labelDy = 4;
                  anchor = 'start';
                } else if (node.unit.id === 'pkm-oepoli') {
                  labelDy = -11;
                } else if (node.unit.id === 'pkm-bijaepasu') {
                  labelDx = 0;
                  labelDy = -11;
                } else if (node.unit.id === 'pkm-akle') {
                  labelDy = 16;
                }

                return (
                  <g
                    key={node.unit.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    className="cursor-pointer focus:outline-none"
                    tabIndex={0}
                    role="button"
                    aria-label={`${node.unit.name}, ${node.totalCount} pegawai`}
                    onClick={() => setSelectedUnit(node.unit)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedUnit(node.unit);
                      }
                    }}
                  >
                    {isSelected && (
                      <circle r={radius + 6} fill="#F59E0B" fillOpacity="0.28" stroke="#D97706" strokeWidth="1.5" />
                    )}
                    <circle
                      r={radius}
                      fill={isSelected ? '#B45309' : fill}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <text
                      x={labelDx}
                      y={labelDy}
                      textAnchor={anchor}
                      fontSize={node.isHq || isSelected ? '10.2' : '8.8'}
                      fontWeight={node.isHq || isSelected ? '700' : '600'}
                      fill="#0F172A"
                      stroke="#EFF6F6"
                      strokeWidth="2.5"
                      paintOrder="stroke fill"
                      className="pointer-events-none select-none"
                    >
                      {shortLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Map Legend */}
          <div className="flex flex-wrap items-center gap-5 px-5 py-2.5 bg-white/90 border-t border-slate-200 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-teal-700 inline-block" />
              Dinas Kesehatan Induk (9 Unit)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-amber-600 inline-block" />
              UPTD Labkesda
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-teal-500 inline-block" />
              26 UPTD Puskesmas
            </span>
          </div>
        </div>

        {/* Facility Inspector Panel */}
        <div className="lg:col-span-4 p-5 flex flex-col justify-between bg-white">
          {selectedUnit ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-teal-700">
                    {selectedUnit.cluster === 'DINKES'
                      ? 'Klaster Dinkes Induk'
                      : selectedUnit.cluster === 'LABKESDA'
                      ? 'Unit Pelaksana Teknis Daerah'
                      : 'Fasilitas Pelayanan Primer'}
                  </p>
                  <h4 className="text-base font-bold text-slate-900 mt-1">{selectedUnit.name}</h4>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUnit(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded"
                  aria-label="Tutup detail lokasi"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2 text-xs text-slate-600 border-y border-slate-100 py-3">
                <div className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 mt-0.5 text-slate-400 shrink-0" />
                  <span>{selectedUnit.address}</span>
                </div>
                <div className="flex items-start gap-2">
                  <Building2 className="w-3.5 h-3.5 mt-0.5 text-slate-400 shrink-0" />
                  <span>Kecamatan {selectedUnit.district}</span>
                </div>
                <div className="font-mono text-[11px] text-slate-500 tabular-nums pl-5">
                  Koordinat: {selectedUnit.lat.toFixed(4)}° LU/LS, {selectedUnit.lng.toFixed(4)}° BT
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                  <p className="text-[11px] text-slate-500">Total Pegawai</p>
                  <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">{selectedStats.total}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                  <p className="text-[11px] text-slate-500">PNS / CPNS</p>
                  <p className="text-xl font-bold text-teal-800 tabular-nums mt-0.5">{selectedStats.pns}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                  <p className="text-[11px] text-slate-500">PPPK</p>
                  <p className="text-xl font-bold text-amber-700 tabular-nums mt-0.5">{selectedStats.pppk}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                  <p className="text-[11px] text-slate-500">Non-ASN</p>
                  <p className="text-xl font-bold text-slate-700 tabular-nums mt-0.5">{selectedStats.nonAsn}</p>
                </div>
              </div>

              {onSelectUnit && (
                <button
                  type="button"
                  onClick={() => onSelectUnit(selectedUnit.name)}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 transition-colors"
                >
                  <Users className="w-3.5 h-3.5" />
                  Lihat Data di Ruang Kerja
                </button>
              )}
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center py-8 text-slate-500">
              <MapPin className="w-7 h-7 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-700">Pilih titik fasilitas kesehatan</p>
              <p className="text-xs mt-1">Klik salah satu pin pada peta untuk melihat rincian sebaran pegawai.</p>
            </div>
          )}

          <p className="text-[11px] text-slate-400 mt-4 pt-3 border-t border-slate-100">
            Proyeksi geografis skematis 36 unit kerja Kabupaten Kupang (Oelamasi hingga perbatasan Amfoang Timur &amp; Pulau Semau).
          </p>
        </div>
      </div>
    </div>
  );
};
