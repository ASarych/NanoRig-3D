import React from 'react';
import { RotateCcw } from 'lucide-react';

interface StudioSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
}

export function StudioSlider({
  label,
  value,
  min,
  max,
  step = 0.01,
  defaultValue,
  format,
  onChange,
}: StudioSliderProps) {
  const span = max - min || 1;
  const pct = Math.max(0, Math.min(100, ((value - min) / span) * 100));
  const isBipolar = min < 0 && max > 0;
  const zeroPct = isBipolar ? ((0 - min) / span) * 100 : 0;
  const fillLeft = isBipolar ? Math.min(zeroPct, pct) : 0;
  const fillWidth = isBipolar ? Math.abs(pct - zeroPct) : pct;

  const isDirty = defaultValue !== undefined && Math.abs(value - defaultValue) > step * 0.45;
  const display = format
    ? format(value)
    : isBipolar
      ? `${value > 0.004 ? '+' : ''}${Math.round(value * 100)}`
      : `${Math.round(value * 100)}%`;

  const reset = () => {
    if (defaultValue !== undefined) onChange(defaultValue);
  };

  return (
    <div className="group flex flex-col gap-1 py-0.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span
          className="truncate text-slate-300 group-hover:text-slate-100 transition-colors cursor-default"
          onDoubleClick={reset}
          title={defaultValue !== undefined ? 'Двойной клик — сбросить' : undefined}
        >
          {label}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {isDirty && (
            <button
              type="button"
              onClick={reset}
              title="Сбросить значение"
              aria-label={`Сбросить ${label}`}
              className="text-slate-500 hover:text-amber-400 transition-colors cursor-pointer p-0.5"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
          <span
            className={`font-mono-num text-[11px] min-w-[3rem] text-right ${
              isDirty ? 'text-amber-400' : 'text-slate-400'
            }`}
          >
            {display}
          </span>
        </div>
      </div>

      <div className="relative flex items-center h-5">
        <div className="pointer-events-none absolute inset-x-0 h-1 rounded-full bg-white/10 overflow-hidden">
          <div
            className="absolute top-0 bottom-0 bg-amber-500/85 rounded-full"
            style={{ left: `${fillLeft}%`, width: `${fillWidth}%` }}
          />
        </div>
        {isBipolar && (
          <div
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 w-0.5 h-2.5 bg-white/25 rounded-full"
            style={{ left: `calc(${zeroPct}% - 1px)` }}
          />
        )}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onDoubleClick={reset}
          aria-label={label}
          className="studio-slider relative z-10 w-full bg-transparent"
        />
      </div>
    </div>
  );
}
