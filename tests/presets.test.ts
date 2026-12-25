import { describe, expect, it } from 'vitest';
import { itemsToCSV, ORDER_PRESETS, parseItemsCSV } from '../src/engine/presets';

describe('Presets & CSV Round-Trip', () => {
  it('round-trips every preset order through CSV export and import losslessly', () => {
    for (const preset of ORDER_PRESETS) {
      const csv = itemsToCSV(preset.items);
      const reparsed = parseItemsCSV(csv);

      expect(reparsed).toHaveLength(preset.items.length);
      preset.items.forEach((orig, idx) => {
        const got = reparsed[idx];
        expect(got.name).toBe(orig.name.replace(/,/g, ' '));
        expect(got.length).toBe(orig.length);
        expect(got.width).toBe(orig.width);
        expect(got.height).toBe(orig.height);
        expect(got.weight).toBe(orig.weight);
        expect(got.quantity).toBe(orig.quantity);
        expect(got.fragile).toBe(orig.fragile);
        expect(got.keepUpright).toBe(orig.keepUpright);
        expect(got.heavyBase).toBe(orig.heavyBase);
        expect(got.allowRotation).toBe(orig.allowRotation);
      });
    }
  });

  it('handles CRLF lines, missing header, blank lines, and skips invalid rows', () => {
    const csv = [
      'Widget A, 20, 15, 10, 2.5, 3, yes, true, 1, no',
      '',
      'BadZero, 0, 15, 10, 2, 1, false, true, false, true',
      'BadNaN, abc, 15, 10, 2, 1, false, true, false, true',
      'ShortRow, 10, 10',
      'Widget B, 12, 10, 8, 1.2, 2',
    ].join('\r\n');

    const parsed = parseItemsCSV(csv);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      name: 'Widget A',
      length: 20,
      width: 15,
      height: 10,
      weight: 2.5,
      quantity: 3,
      fragile: true,
      keepUpright: true,
      heavyBase: true,
      allowRotation: false,
    });
    expect(parsed[1]).toMatchObject({
      name: 'Widget B',
      fragile: false,
      keepUpright: true,
      heavyBase: false,
      allowRotation: true,
    });
  });

  it('sanitizes commas inside item names when exporting CSV', () => {
    const csv = itemsToCSV([
      {
        id: 'x',
        name: 'Glassware, set of 4',
        length: 30,
        width: 20,
        height: 15,
        weight: 3,
        quantity: 1,
        fragile: true,
        keepUpright: true,
        heavyBase: false,
        allowRotation: true,
      },
    ]);
    const parsed = parseItemsCSV(csv);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].length).toBe(30);
    expect(parsed[0].fragile).toBe(true);
  });
});
