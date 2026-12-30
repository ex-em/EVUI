import { describe, it, expect } from 'vitest';
import EvChart from './chart.core';

describe('EvChart.drawSyncedIndicator base class method (#2322)', () => {
  it('is a no-op for charts without the Tooltip mixin (brush charts), so it never recurses', () => {
    let result;
    expect(() => {
      result = EvChart.prototype.drawSyncedIndicator.call(
        {},
        { horizontal: false, label: '2026-01-01', mousePosition: [0, 0] },
      );
    }).not.toThrow();
    expect(result).toBeUndefined();
  });
});
