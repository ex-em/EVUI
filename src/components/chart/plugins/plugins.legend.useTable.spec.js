import { describe, it, expect, vi } from 'vitest';
import modules from './plugins.legend';

const createLegend = (type) => {
  const legend = Object.create(modules);
  legend.options = { type, legend: { table: { use: true } } };
  legend.isInitLegend = true;
  legend.createLegendLayout = vi.fn();
  legend.initEventForColorLegend = vi.fn();
  legend.addColorLegendList = vi.fn();
  legend.initEvent = vi.fn();
  legend.addLegendList = vi.fn();
  legend.initResizeEvent = vi.fn();
  return legend;
};

describe('Legend initLegend useTable (#2319)', () => {
  it('heatMap과 legend.table.use 조합에서는 useTable이 false다', () => {
    const legend = createLegend('heatMap');
    legend.initLegend();
    expect(legend.useTable).toBe(false);
    expect(legend.isHeatMapType).toBe(true);
  });

  it('heatMap은 init과 update에서 같은 기준(대소문자)으로 판정한다', () => {
    const legend = createLegend('heatMap');
    legend.initLegend();
    // chart.core.js update 경로와 같은 문자열 비교
    const updateUseTable = !!(legend.options.legend?.table?.use && legend.options.type !== 'heatMap');
    expect(legend.useTable).toBe(updateUseTable);
  });

  it('일반 차트에서는 legend.table.use가 있으면 useTable이 true다', () => {
    const legend = createLegend('line');
    legend.initLegend();
    expect(legend.useTable).toBe(true);
  });

  it('scatter에서는 useTable이 false다', () => {
    const legend = createLegend('scatter');
    legend.initLegend();
    expect(legend.useTable).toBe(false);
  });
});
