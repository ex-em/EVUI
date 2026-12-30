import { describe, it, expect, vi } from 'vitest';
import EvChart from './chart.core';

/** resize() 가 가상 스크롤 범례의 보이는 행 수를 다시 계산하는지 검증한다(#2391). */
const makeCore = ({ virtualScroll = true, show = true, external = false, useTable = false } = {}) => {
  const core = Object.create(EvChart.prototype);
  core.options = {
    legend: { show, external, virtualScroll },
    axesX: [{}],
    axesY: [{}],
  };
  core.useTable = useTable;
  core.legendBoxDOM = {};
  core.bufferCtx = { restore: vi.fn(), save: vi.fn() };
  core.invalidateClientRectCache = vi.fn();
  core.clear = vi.fn();
  core.initRect = vi.fn();
  core.initScale = vi.fn();
  core.getChartRect = vi.fn(() => ({}));
  core.drawChart = vi.fn();
  core.updateVisibleRowCount = vi.fn();
  core.renderVisibleLegends = vi.fn();
  return core;
};

describe('EvChart.resize 가상 스크롤 범례 (#2391)', () => {
  it('virtualScroll 범례는 resize 때 행 수를 다시 계산하고 다시 그린다', () => {
    const core = makeCore();
    core.resize();
    expect(core.updateVisibleRowCount).toHaveBeenCalledTimes(1);
    expect(core.renderVisibleLegends).toHaveBeenCalledTimes(1);
  });

  it('virtualScroll 이 꺼져 있으면 호출하지 않는다', () => {
    const core = makeCore({ virtualScroll: false });
    core.resize();
    expect(core.updateVisibleRowCount).not.toHaveBeenCalled();
    expect(core.renderVisibleLegends).not.toHaveBeenCalled();
  });

  it('external 범례나 table 범례는 호출하지 않는다', () => {
    const external = makeCore({ external: true });
    external.resize();
    expect(external.updateVisibleRowCount).not.toHaveBeenCalled();
    const table = makeCore({ useTable: true });
    table.resize();
    expect(table.updateVisibleRowCount).not.toHaveBeenCalled();
  });
});
