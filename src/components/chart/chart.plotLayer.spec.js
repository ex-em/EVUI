import { describe, it, expect } from 'vitest';
import EvChart from './chart.core';
import Scale from './scale/scale';
import TimeScale from './scale/scale.time';
import StepScale from './scale/scale.step';

/**
 * plot 요소별 z-order(plot.layer) 회귀 가드.
 *
 * drawStaticLayer(series 직전) → [SERIES] → drawForeground(series 위) 순서로 실제 Scale.drawPlots 를
 * 실행하고, 그리기 이벤트(bandFill/bandBorder/line/label/tip)가 series 앞/뒤 어디에 찍히는지 본다.
 * ctx 는 호출 기록용 mock, 라벨·border·line 그리기 함수는 기록 stub 으로 바꿔 순서만 검증한다.
 */
const makeCtx = (log) => {
  const noop = () => {};
  return {
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    stroke: noop,
    setLineDash: noop,
    fill: () => log.push('bandFill'),
  };
};

const GEOM = {
  aPos: { x1: 50, x2: 450, y1: 20, y2: 320 },
  axisMin: 0,
  axisMax: 100,
  aliasPixel: 0.5,
  chartRect: { chartWidth: 500, chartHeight: 400 },
  labelOffset: { left: 50, right: 50, top: 20, bottom: 80 },
};

const instrument = (axis, log, tag) => {
  Object.assign(axis, {
    draw: () => log.push(`axis${tag}`),
    drawPlotBandBorder: (border) => {
      if (border?.width > 0) {
        log.push(`bandBorder${tag}`);
      }
    },
    drawXPlotLine: () => log.push(`line${tag}`),
    drawYPlotLine: () => log.push(`line${tag}`),
    drawPlotBandLabel: () => log.push(`label${tag}`),
    drawPlotLineLabel: () => log.push(`label${tag}`),
  });
  return axis;
};

const plotOptions = {
  plotBands: [{ from: 10, to: 20, color: '#FF0000', border: { width: 1, color: '#000' } }],
  plotLines: [{ value: 30 }],
};

const makeScale = (Proto, log, { type = 'y', tag = '' } = {}) => {
  const axis = Object.assign(Object.create(Proto.prototype), {
    type,
    ...plotOptions,
    _plotGeom: { ...GEOM },
  });
  return instrument(axis, log, tag);
};

const makeStepScale = (log, tag = '') => {
  const axis = Object.assign(Object.create(StepScale.prototype), {
    type: 'x',
    labels: ['a', 'b', 'c', 'd'],
    labelStyle: { show: true },
    plotBands: [{ from: 1, to: 2, color: '#FF0000', border: { width: 1, color: '#000' } }],
    plotLines: [{ value: 3 }],
    _plotGeom: { aPos: GEOM.aPos, startPoint: 50, endPoint: 450, chartRect: GEOM.chartRect, aliasPixel: 0.5 },
  });
  return instrument(axis, log, tag);
};

const makeChart = (plot, { axesX = [], axesY = [] }, log) => {
  const ctx = makeCtx(log);
  const chart = Object.assign(Object.create(EvChart.prototype), {
    options: plot === undefined ? {} : { plot },
    axesX,
    axesY,
    chartRect: GEOM.chartRect,
    labelOffset: GEOM.labelOffset,
    axesSteps: { x: axesX.map(() => ({})), y: axesY.map(() => ({})) },
    data: { labels: [] },
    drawTip: () => log.push('tip'),
  });
  return { chart, ctx };
};

// static(series 아래) → series → foreground(series 위) 한 프레임을 흉내 낸다.
const renderFrame = (chart, ctx, log) => {
  chart.drawStaticLayer(ctx);
  log.push('SERIES');
  chart.drawForeground(ctx);
  return log;
};

const split = (log) => {
  const i = log.indexOf('SERIES');
  const strip = (arr) => arr.filter((e) => !e.startsWith('axis'));
  return { below: strip(log.slice(0, i)), above: log.slice(i + 1) };
};

describe('plot.layer — 요소별 z-order', () => {
  [
    ['Scale(linear/log 공통)', (log) => makeScale(Scale, log)],
    ['TimeScale', (log) => makeScale(TimeScale, log, { type: 'x' })],
    ['StepScale', (log) => makeStepScale(log)],
  ].forEach(([name, make]) => {
    describe(name, () => {
      it('layer 미지정(기본 aboveSeries) → 기존과 같이 band/line/label 이 모두 series 위', () => {
        const log = [];
        const axis = make(log);
        const { chart, ctx } = makeChart(undefined, { axesY: [axis] }, log);
        const { below, above } = split(renderFrame(chart, ctx, log));
        expect(below).toEqual([]);
        expect(above).toEqual(['bandFill', 'bandBorder', 'line', 'label', 'label', 'tip']);
      });

      it('aboveSeries:false, layer 미지정 → band/line 은 series 아래, 라벨은 series 위', () => {
        const log = [];
        const axis = make(log);
        const { chart, ctx } = makeChart({ aboveSeries: false }, { axesY: [axis] }, log);
        const { below, above } = split(renderFrame(chart, ctx, log));
        expect(below).toEqual(['bandFill', 'bandBorder', 'line']);
        expect(above).toEqual(['label', 'label', 'tip']);
      });

      it("layer.bandFill:'below' → band fill 만 static, border/line/label 은 foreground", () => {
        const log = [];
        const axis = make(log);
        const plot = { aboveSeries: true, layer: { bandFill: 'below' } };
        const { chart, ctx } = makeChart(plot, { axesY: [axis] }, log);
        const { below, above } = split(renderFrame(chart, ctx, log));
        expect(below).toEqual(['bandFill']);
        expect(above).toEqual(['bandBorder', 'line', 'label', 'label', 'tip']);
      });

      it("aboveSeries:false + layer.line:'above' → line 만 series 위, 나머지 band 는 아래", () => {
        const log = [];
        const axis = make(log);
        const plot = { aboveSeries: false, layer: { line: 'above' } };
        const { chart, ctx } = makeChart(plot, { axesY: [axis] }, log);
        const { below, above } = split(renderFrame(chart, ctx, log));
        expect(below).toEqual(['bandFill', 'bandBorder']);
        expect(above).toEqual(['line', 'label', 'label', 'tip']);
      });
    });
  });

  it('layer 값이 below/above 가 아니면 aboveSeries 로 결정한다', () => {
    const { chart } = makeChart(
      { aboveSeries: false, layer: { bandFill: 'top', line: null, bandBorder: 'above' } },
      {},
      [],
    );
    expect(chart.getPlotLayer()).toEqual({
      bandFill: 'below',
      bandBorder: 'above',
      line: 'below',
    });
  });

  it('라벨은 모든 축의 band/line 뒤에 그린다(다른 축 Range 가 라벨을 덮지 않음)', () => {
    const log = [];
    const x = makeScale(TimeScale, log, { type: 'x', tag: 'X' });
    const y = makeScale(Scale, log, { type: 'y', tag: 'Y' });
    const { chart, ctx } = makeChart(undefined, { axesX: [x], axesY: [y] }, log);
    const { above } = split(renderFrame(chart, ctx, log));
    const lastShape = Math.max(above.lastIndexOf('lineX'), above.lastIndexOf('lineY'),
      above.lastIndexOf('bandBorderY'));
    const firstLabel = above.findIndex((e) => e.startsWith('label'));
    expect(firstLabel).toBeGreaterThan(lastShape);
    expect(above.filter((e) => e.startsWith('label'))).toEqual(['labelX', 'labelX', 'labelY', 'labelY']);
    expect(above.at(-1)).toBe('tip');
  });

  it('plotLabelHitRegions 는 above pass 의 라벨 기준으로 취합한다', () => {
    const log = [];
    const axis = makeScale(Scale, log);
    axis.drawPlotLineLabel = () => {
      axis.plotLabelHitRegions.push({ id: 'line-label' });
    };
    axis.drawPlotBandLabel = () => {};
    const { chart, ctx } = makeChart({ aboveSeries: false }, { axesY: [axis] }, log);
    chart.drawStaticLayer(ctx);
    expect(chart.plotLabelHitRegions).toBeUndefined();
    chart.drawForeground(ctx);
    expect(chart.plotLabelHitRegions).toEqual([{ id: 'line-label' }]);
    // 다음 프레임에서 중복 누적되지 않는다.
    chart.drawStaticLayer(ctx);
    chart.drawForeground(ctx);
    expect(chart.plotLabelHitRegions).toEqual([{ id: 'line-label' }]);
  });

  it('drawPlots() 를 pass 없이 호출하면 모든 요소·라벨을 즉시 그린다(라벨은 그 축의 band/line 뒤)', () => {
    const log = [];
    const axis = makeScale(Scale, log);
    axis.ctx = makeCtx(log);
    const jobs = axis.drawPlots();
    expect(jobs).toEqual([]);
    // 라벨은 겹침 판정을 위해 축 단위로 모아 band/line 뒤에 그린다('above' pass 와 같은 순서)
    expect(log).toEqual(['bandFill', 'bandBorder', 'line', 'label', 'label']);
  });

  it('worker 사망 폴백: below 요소는 static 에 이미 있으므로 above 요소·라벨만 series 위에 그린다', () => {
    const log = [];
    const axis = makeScale(Scale, log);
    const plot = { layer: { bandFill: 'below' } };
    const { chart, ctx } = makeChart(plot, { axesY: [axis] }, log);
    Object.assign(chart, {
      bufferCtx: ctx,
      drawSeriesLayer: () => log.push('SERIES'),
      commitToDisplay: () => log.push('commit'),
    });
    chart.drawStaticLayer(ctx);
    chart.drawSeriesLayerFallback();
    const { below, above } = split(log);
    expect(below).toEqual(['bandFill']);
    expect(above).toEqual(['bandBorder', 'line', 'label', 'label', 'commit']);
  });
});
