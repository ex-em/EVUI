import { describe, it, expect, vi } from 'vitest';
import Scale from './scale';
import LinearScale from './scale.linear';
import LogarithmicScale from './scale.logarithmic';

const createCtx = () => {
  const noop = () => {};
  const ctx = {
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arcTo: noop,
    stroke: noop,
    fill: noop,
    fillText: noop,
    fillRect: noop,
    setLineDash: noop,
    measureText: (text) => ({ width: String(text).length * 6 }),
  };
  return ctx;
};

const chartRect = { x1: 50, x2: 450, y1: 20, y2: 320, chartWidth: 500, chartHeight: 400 };
const labelOffset = { left: 50, right: 50, top: 20, bottom: 80 };

const makeScale = (Proto) => {
  const axisOpt = {
    showAxis: false,
    labelStyle: { show: false },
    plotLines: [{ value: 50 }],
    plotBands: [{ from: 20, to: 40 }],
  };
  const scale = new Proto('x', axisOpt, createCtx(), { axesX: [{}] });
  scale.plotLines = axisOpt.plotLines;
  scale.plotBands = axisOpt.plotBands;
  return scale;
};

describe.each([
  ['Scale', Scale],
  ['LinearScale', LinearScale],
  ['LogarithmicScale', LogarithmicScale],
])('%s: showAxis 와 labelStyle.show 를 모두 꺼도 plot 좌표가 유효하다', (_, Proto) => {
  it('_plotGeom.aliasPixel 이 유한값이고 plotLine·plotBand 가 NaN 이 아닌 위치에 그려진다', () => {
    const scale = makeScale(Proto);
    scale.draw(
      chartRect,
      labelOffset,
      { steps: 5, interval: 20, graphMin: 0, graphMax: 100 },
      {},
      null,
      [],
    );

    expect(scale._plotGeom).toBeTruthy();
    expect(Number.isFinite(scale._plotGeom.aliasPixel)).toBe(true);

    const lineCalls = [];
    const bandCalls = [];
    scale.drawXPlotLine = vi.fn((...args) => lineCalls.push(args));
    scale.drawXPlotBand = vi.fn((...args) => bandCalls.push(args));

    scale.drawPlots();

    expect(lineCalls).toHaveLength(1);
    expect(Number.isFinite(lineCalls[0][0])).toBe(true);
    expect(bandCalls).toHaveLength(1);
    expect(Number.isFinite(bandCalls[0][0])).toBe(true);
    expect(Number.isFinite(bandCalls[0][1])).toBe(true);
  });
});
