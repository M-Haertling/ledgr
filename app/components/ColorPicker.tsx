'use client';

import { useState } from 'react';
import { PALETTE } from '@/lib/utils/palette';

/** Swatch picker for a category or account color; submits the choice as a hidden `name` field. */
export default function ColorPicker({
  name,
  value,
  onChange,
}: {
  name: string;
  value: string;
  onChange?: (color: string) => void;
}) {
  const [selected, setSelected] = useState(value);

  const handleSelect = (color: string) => {
    setSelected(color);
    onChange?.(color);
  };

  // A stored color from outside the palette (e.g. an account's original color)
  // stays visible and selectable as its own first swatch.
  const inPalette = PALETTE.some((p) => p.color.toLowerCase() === value.toLowerCase());
  const swatches = inPalette ? PALETTE : [{ color: value, name: 'Current color' }, ...PALETTE];

  return (
    <div className="color-picker" role="group" aria-label="Color">
      <input type="hidden" name={name} value={selected} />
      {swatches.map(({ color, name: colorName }) => {
        const isSelected = selected.toLowerCase() === color.toLowerCase();
        return (
          <button
            key={color}
            type="button"
            className={`color-swatch${isSelected ? ' is-selected' : ''}`}
            style={{ backgroundColor: color }}
            onClick={() => handleSelect(color)}
            aria-label={colorName}
            aria-pressed={isSelected}
            title={colorName}
          />
        );
      })}
    </div>
  );
}
