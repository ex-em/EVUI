import { describe, it, expect } from 'vitest';
import Bar from './element.bar';

const makeStubCtx = () => ({
  calls: [],
  save() {},
  restore() {},
  beginPath() {},
  closePath() {},
  moveTo() {},
  lineTo() {},
  arcTo() {},
  clip() {},
  fillRect(x, y, w, h) {
    this.calls.push(['fillRect', x, y, w, h]);
  },
  createLinearGradient: () => ({ addColorStop() {} }),
  fillStyle: '',
  strokeStyle: '',
  lineWidth: 1,
});

const drawStacked = (data, { xMin = 0, xMax = 1, yMin = 0, yMax = 100, horizontal = false } = {}) => {
  const bar = new Bar('s1', { interpolation: 'none' }, 0, horizontal);
  bar.show = true;
  bar.isExistGrp = true;
  bar.data = data.map((d) => ({ ...d }));
  bar.showValue = { use: false };
  bar.xAxisIndex = 0;
  bar.yAxisIndex = 0;
  const ctx = makeStubCtx();
  bar.draw({
    ctx,
    chartRect: { x1: 0, x2: 200, y1: 0, y2: 200, chartWidth: 200, chartHeight: 200 },
    labelOffset: { top: 0, bottom: 0, left: 0, right: 0 },
    axesSteps: {
      x: [{ graphMin: xMin, graphMax: xMax }],
      y: [{ graphMin: yMin, graphMax: yMax }],
    },
    isHorizontal: horizontal,
    showIndex: 0,
    thickness: 'auto',
    showSeriesCount: 1,
    cPadRatio: 0,
    borderRadius: 0,
    displayOverflow: false,
  });
  return { bar, ctx };
};

describe('Bar Element stacked segment thickness (#2426)', () => {
  it('vertical: uses (b + o) position minus b position when the axis excludes 0', () => {
    // axis 100..160, 200px -> 30 units = 100px. Old code used o=30 as a position -> null.
    const { bar } = drawStacked([{ x: 0, y: 130, b: 100, o: 30 }], { yMin: 100, yMax: 160 });

    expect(bar.data[0].yp).toBe(200);
    expect(bar.data[0].h).toBe(-100);
  });

  it('vertical: stacked segment above an axis-minimum base keeps proportional height', () => {
    // b=120 is 20 units above min -> base at 200 - 200*20/60 = 133; top 150 -> 33.
    const { bar } = drawStacked([{ x: 0, y: 150, b: 120, o: 30 }], { yMin: 100, yMax: 160 });

    expect(bar.data[0].yp).toBe(133);
    expect(bar.data[0].h).toBe(-100);
  });

  it('vertical: segment that starts below axis min and ends inside is clipped at the boundary', () => {
    // b=80 (below min 100), top=120. Visible part is 100..120 -> 20/60*200 = 66.7px.
    const { bar } = drawStacked([{ x: 0, y: 120, b: 80, o: 40 }], { yMin: 100, yMax: 160 });

    expect(bar.data[0].yp).toBe(200);
    expect(Math.abs(bar.data[0].h)).toBeGreaterThanOrEqual(66);
    expect(Math.abs(bar.data[0].h)).toBeLessThanOrEqual(68);
  });

  it('horizontal: thickness is the distance between b and b + o positions', () => {
    const { bar } = drawStacked([{ x: 130, y: 0, b: 100, o: 30 }], {
      xMin: 100,
      xMax: 160,
      horizontal: true,
    });

    expect(bar.data[0].xp).toBe(0);
    expect(bar.data[0].w).toBe(100);
  });

  it('returns null thickness for a stacked segment fully outside the axis range', () => {
    const { bar } = drawStacked([{ x: 0, y: 20, b: 0, o: 20 }], { yMin: 100, yMax: 160 });

    expect(bar.data[0].h).toBe(null);
  });

  it('draw fillRect matches the computed geometry for a stacked segment', () => {
    const { bar, ctx } = drawStacked([{ x: 0, y: 130, b: 100, o: 30 }], {
      yMin: 100,
      yMax: 160,
    });
    const fill = ctx.calls.find(([op]) => op === 'fillRect');

    expect(fill[2]).toBe(bar.data[0].yp);
    expect(fill[4]).toBe(bar.data[0].h);
  });
});
