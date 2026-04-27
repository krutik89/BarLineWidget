import React, { useEffect, useRef, useState } from 'react';
import { ColorPicker, ColorPickerPanel, ColorPickerPresets, TextInput } from '@faclon-labs/design-sdk';
import './ColorInput.css';

// ─── color math ───────────────────────────────────────────────────────────────

function hexToRgb(hex: string): [number, number, number] | null {
  const raw = hex.replace('#', '');
  if (raw.length !== 3 && raw.length !== 6) return null;
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  const n = parseInt(full, 16);
  if (isNaN(n)) return null;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${(16777216 + (r << 16) + (g << 8) + b).toString(16).slice(1).toUpperCase()}`;
}

function rgbToHsb(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn), d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }
  return [h, max === 0 ? 0 : Math.round((d / max) * 100), Math.round(max * 100)];
}

function hsbToRgb(h: number, s: number, b: number): [number, number, number] {
  const sn = s / 100, bn = b / 100;
  const c = bn * sn, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = bn - c;
  let r = 0, g = 0, bv = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; bv = x; }
  else if (h < 240) { g = x; bv = c; }
  else if (h < 300) { r = x; bv = c; }
  else { r = c; bv = x; }
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((bv + m) * 255)];
}

// ─── component ────────────────────────────────────────────────────────────────

interface ColorInputProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

export function ColorInput({ label, value, onChange }: ColorInputProps) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'presets' | 'picker'>('presets');
  const [hsb, setHsb] = useState<[number, number, number]>([0, 0, 100]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rgb = hexToRgb(value);
    if (rgb) setHsb(rgbToHsb(rgb[0], rgb[1], rgb[2]));
  }, [value]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const applyHex = (hex: string) => {
    const normalised = hex.startsWith('#') ? hex : `#${hex}`;
    onChange(normalised);
  };

  const applyHsb = (h: number, s: number, b: number) => {
    setHsb([h, s, b]);
    const [r, g, bv] = hsbToRgb(h, s, b);
    onChange(rgbToHex(r, g, bv));
  };

  return (
    <div ref={containerRef} className="color-input">
      <div className="color-input__row">
        <button
          type="button"
          className="color-input__swatch"
          style={{ background: value || '#ffffff' }}
          onClick={() => setOpen((o) => !o)}
          aria-label="Open colour picker"
        />
        <div className="color-input__field">
          <TextInput
            label={label}
            placeholder="#4A90D9"
            value={value}
            onChange={({ value: v }) => applyHex(v)}
          />
        </div>
      </div>

      {open && (
        <div className="color-input__popover">
          <ColorPicker
            activeTab={activeTab}
            onTabChange={setActiveTab}
            presetsPanel={
              <ColorPickerPresets
                selectedColor={value}
                onColorSelect={(c) => { onChange(c); setOpen(false); }}
              />
            }
            pickerPanel={
              <ColorPickerPanel
                hue={hsb[0]}
                saturation={hsb[1]}
                brightness={hsb[2]}
                hex={value}
                onHueChange={(h) => applyHsb(h, hsb[1], hsb[2])}
                onSaturationBrightnessChange={(s, b) => applyHsb(hsb[0], s, b)}
                onHexChange={applyHex}
                onRgbChange={(r, g, b) => onChange(rgbToHex(r, g, b))}
              />
            }
          />
        </div>
      )}
    </div>
  );
}
