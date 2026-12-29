import { describe, it, expect, beforeAll } from 'vitest';
import EvChart from './chart.core';
import LogarithmicScale from './scale/scale.logarithmic';

beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = () => ({
    save() {},
    restore() {},
    measureText: () => ({ width: 10 }),
  });
});

describe('LogarithmicScale options and function range (#2318)', () => {
  it('passes chart options to log axes created by createAxes', () => {
    const core = Object.create(EvChart.prototype);
    core.bufferCtx = null;
    core.options = { type: 'line', selectLabel: { use: true } };
    core.data = { labels: [] };

    const [logAxis] = core.createAxes('y', [{ type: 'log' }]);
    const [linearAxis] = core.createAxes('y', [{ type: 'linear' }]);

    expect(linearAxis.options).toBe(core.options);
    expect(logAxis.options).toBe(core.options);
  });

  it('applies a function range on a log axis like other scales', () => {
    const range = (min, max) => [min / 10, max * 10];
    const log = new LogarithmicScale('y', { type: 'log', range }, null, {});

    const result = log.calculateScaleRange({ min: 1, max: 100 });

    expect(result.min).toBe(0.1);
    expect(result.max).toBe(1000);
  });

  it('still applies an array range on a log axis', () => {
    const log = new LogarithmicScale('y', { type: 'log', range: [1, 1000] }, null, {});

    const result = log.calculateScaleRange({ min: 2, max: 100 });

    expect(result.min).toBe(1);
    expect(result.max).toBe(1000);
  });
});
