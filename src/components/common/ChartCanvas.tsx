import React, { useEffect, useRef } from 'react';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  ChartConfiguration,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  PolarAreaController,
  RadarController,
  RadialLinearScale,
  Tooltip,
} from 'chart.js';

Chart.register(
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  PolarAreaController,
  RadarController,
  RadialLinearScale,
  Tooltip
);

interface ChartCanvasProps {
  config: ChartConfiguration;
  className?: string;
  height?: number;
  ariaLabel: string;
}

export const ChartCanvas: React.FC<ChartCanvasProps> = ({
  config,
  className = '',
  height = 240,
  ariaLabel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);
  const chartTypeRef = useRef<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current && chartTypeRef.current === config.type) {
      try {
        chartRef.current.data = config.data;
        if (config.options) {
          chartRef.current.options = config.options;
        }
        chartRef.current.update('none');
        return;
      } catch {
        chartRef.current.destroy();
        chartRef.current = null;
        chartTypeRef.current = null;
      }
    }

    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
      chartTypeRef.current = null;
    }

    try {
      chartRef.current = new Chart(canvas, config);
      chartTypeRef.current = config.type;
    } catch (err) {
      console.error('Chart initialization failed:', err);
    }
  }, [config]);

  useEffect(() => {
    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
      chartTypeRef.current = null;
    };
  }, []);

  return (
    <div className={`relative w-full min-w-0 overflow-hidden ${className}`} style={{ height }}>
      <canvas ref={canvasRef} role="img" aria-label={ariaLabel} />
    </div>
  );
};
