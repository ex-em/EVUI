import { describe, it, expect } from 'vitest';
import Scale from './scale';
import TimeScale from './scale.time';
import StepScale from './scale.step';
import EvChart from '../chart.core';

/**
 * plot 라벨 영역 보정(A: 영역 밖이면 선 반대쪽으로 뒤집기)과
 * plotBand label.hideClampedValue(B: 축 끝으로 잘린 경계의 값 라벨 숨김) 회귀 가드.
 *
 * GEOM 기준 bounds: minX=50, maxX=451.5, minY=18.5, maxY=320 (aliasPixel 0.5 → padding 1.5)
 * y축 값 0~100 → y 320~20, x축 값 0~100 → x 50~450.
 */
const GEOM = {
  aPos: { x1: 50, x2: 450, y1: 20, y2: 320 },
  axisMin: 0,
  axisMax: 100,
  aliasPixel: 0.5,
  chartRect: { chartWidth: 500, chartHeight: 400, width: 600 },
  labelOffset: { left: 50, right: 50, top: 20, bottom: 80 },
};
const BOUNDS = { minX: 50, maxX: 451.5, minY: 18.5, maxY: 320 };

// innerStart + 선 위(verticalAlign top), 값 표시
const LABEL = {
  show: true,
  showValue: true,
  text: 'Range',
  position: 'innerStart',
  verticalAlign: 'top',
  fontSize: 10,
  padding: { top: 4, bottom: 2, left: 4, right: 4 },
  gap: 2,
};
const BOX_H = 16; // fontSize 10 + padTop 4 + padBottom 2

const makeCtx = () => {
  const noop = () => {};
  return {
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
};

/**
 * 실제 drawPlots/라벨 계산을 타고, drawPlotLabel 직전의 (opts, positions) 를 기록한다.
 */
const makeScale = ({ type = 'y', plotBands = [], plotLines = [], Proto = Scale } = {}) => {
  const scale = Object.assign(Object.create(Proto.prototype), {
    type,
    ctx: makeCtx(),
    plotBands,
    plotLines,
    _plotGeom: { ...GEOM },
    getLabelFormat: (v) => String(v),
    drawPlotBandParts: () => {},
    setPlotLineStyle: () => {},
    drawXPlotLine: () => {},
    drawYPlotLine: () => {},
  });
  scale.labels = [];
  const origDrawPlotLabel = Scale.prototype.drawPlotLabel;
  scale.calls = [];
  scale.drawPlotLabel = function record(opts, positions) {
    this.calls.push({ label: opts.label, positions });
    origDrawPlotLabel.call(this, opts, positions);
  };
  return scale;
};

const byLabel = (scale, text) => scale.calls.find((c) => c.label === text);

describe('plot 라벨 영역 보정 (A)', () => {
  describe('y축 plotBand 경계 라벨', () => {
    it('from 이 y축 최솟값과 같으면 하단 라벨을 선 위로 뒤집어 plot 안에 둔다', () => {
      const scale = makeScale({ plotBands: [{ from: 0, to: 50, label: LABEL }] });
      scale.drawPlots();

      const fromCall = byLabel(scale, 'Range 0');
      const { box, pointerEdge } = fromCall.positions;
      // 뒤집기 전이면 top=322(=320+gap) 로 x축 라벨 영역을 덮었다
      expect(box.bottom).toBe(320 - 2);
      expect(box.top).toBe(320 - 2 - BOX_H);
      expect(box.bottom).toBeLessThanOrEqual(BOUNDS.maxY);
      expect(pointerEdge).toBe('bottom'); // 꼬리도 선(아래)을 향하도록 함께 뒤집힌다

      // 반대쪽(to=50) 라벨은 원래대로 선 위
      const toCall = byLabel(scale, 'Range 50');
      expect(toCall.positions.box.bottom).toBe(170 - 2);
      expect(toCall.positions.pointerEdge).toBe('bottom');
    });

    it('to 가 y축 최댓값과 같으면 상단 라벨을 선 아래로 뒤집는다', () => {
      const scale = makeScale({ plotBands: [{ from: 50, to: 100, label: LABEL }] });
      scale.drawPlots();

      const { box, pointerEdge } = byLabel(scale, 'Range 100').positions;
      expect(box.top).toBe(20 + 2);
      expect(box.bottom).toBe(20 + 2 + BOX_H);
      expect(pointerEdge).toBe('top');

      // from=50 라벨은 원래대로 선 아래
      const fromCall = byLabel(scale, 'Range 50');
      expect(fromCall.positions.box.top).toBe(170 + 2);
      expect(fromCall.positions.pointerEdge).toBe('top');
    });

    it('일반 위치(축과 겹치지 않음)는 배치가 바뀌지 않는다', () => {
      const scale = makeScale({ plotBands: [{ from: 10, to: 20, label: LABEL }] });
      scale.drawPlots();

      const opts = scale.getNormalizedLabelOptions(GEOM.chartRect, LABEL, 10);
      const rawFrom = scale.layoutInnerLabelBox(290, { ...opts, verticalAlign: 'bottom' }, BOUNDS);
      const rawTo = scale.layoutInnerLabelBox(260, { ...opts, verticalAlign: 'top' }, BOUNDS);
      expect(byLabel(scale, 'Range 10').positions).toEqual(rawFrom);
      expect(byLabel(scale, 'Range 20').positions).toEqual(rawTo);
    });

    it('position outside(우측 여백) 경계 라벨도 같은 규칙으로 뒤집는다', () => {
      const label = { ...LABEL, position: 'outside' };
      const scale = makeScale({ plotBands: [{ from: 0, to: 100, label }] });
      scale.drawPlots();

      const fromBox = byLabel(scale, 'Range 0').positions.box;
      const toBox = byLabel(scale, 'Range 100').positions.box;
      expect(fromBox.bottom).toBe(320); // 선 아래 → 선 위
      expect(toBox.top).toBe(20); // 선 위 → 선 아래
      expect(byLabel(scale, 'Range 0').positions.pointerEdge).toBe('left');
    });
  });

  describe('x축 plotBand 경계 라벨 (plot 상단, textAlign)', () => {
    it('from 이 x축 최솟값과 같으면 좌측 라벨을 선 오른쪽으로 뒤집는다', () => {
      const scale = makeScale({ type: 'x', plotBands: [{ from: 0, to: 50, label: LABEL }] });
      scale.drawPlots();

      const { box, pointerTipX } = byLabel(scale, 'Range 0').positions;
      expect(box.left).toBe(50);
      expect(box.right).toBeGreaterThan(50);
      expect(pointerTipX).toBe(50);

      // to=50(x=250) 은 원래대로 선 오른쪽
      expect(byLabel(scale, 'Range 50').positions.box.left).toBe(250);
    });

    it('to 가 x축 최댓값과 같으면 우측 라벨을 선 왼쪽으로 뒤집는다', () => {
      const scale = makeScale({ type: 'x', plotBands: [{ from: 50, to: 100, label: LABEL }] });
      scale.drawPlots();

      const { box } = byLabel(scale, 'Range 100').positions;
      expect(box.right).toBe(450);
      expect(box.left).toBeLessThan(450);
      // from=50(x=250) 은 원래대로 선 왼쪽
      expect(byLabel(scale, 'Range 50').positions.box.right).toBe(250);
    });

    it('x축 inner 배치(computeInnerLabelBox)도 minX/maxX 기준으로 뒤집는다', () => {
      const scale = makeScale({ type: 'x' });
      const opts = scale.getNormalizedLabelOptions(GEOM.chartRect, LABEL, 100);
      // inner 의 textAlign 'left' 는 박스를 선 오른쪽(linePos+gap)에 둔다 → maxX 초과
      const pos = scale.computeInnerLabelBox(450, { ...opts, textAlign: 'left' }, BOUNDS);
      expect(pos.box.right).toBe(450 - 2);

      const keep = scale.computeInnerLabelBox(250, { ...opts, textAlign: 'left' }, BOUNDS);
      expect(keep.box.left).toBe(250 + 2);
    });
  });

  describe('plotLine 라벨', () => {
    it('y축 최솟값 plotLine 의 선 아래 라벨은 선 위로 뒤집는다(inner)', () => {
      const scale = makeScale({
        plotLines: [{ value: 0, label: { ...LABEL, verticalAlign: 'bottom' } }],
      });
      scale.drawPlots();

      const { box, pointerEdge } = byLabel(scale, 'Range 0').positions;
      expect(box.bottom).toBe(318);
      expect(pointerEdge).toBe('bottom');
    });

    it('y축 최댓값 plotLine 의 선 위 라벨은 선 아래로 뒤집는다(outside)', () => {
      const scale = makeScale({
        plotLines: [{ value: 100, label: { ...LABEL, position: 'outside' } }],
      });
      scale.drawPlots();

      expect(byLabel(scale, 'Range 100').positions.box.top).toBe(20);
    });

    it('middle 정렬은 반대쪽이 없으므로 그대로 둔다', () => {
      const scale = makeScale({
        plotLines: [{ value: 0, label: { ...LABEL, verticalAlign: 'middle' } }],
      });
      scale.drawPlots();

      const { box } = byLabel(scale, 'Range 0').positions;
      expect(box.top).toBe(320 - BOX_H / 2);
      expect(box.bottom).toBe(320 + BOX_H / 2);
    });

    it('x축 plotLine 이 좌측 끝이면 선 왼쪽 라벨을 오른쪽으로 뒤집는다', () => {
      const scale = makeScale({
        type: 'x',
        plotLines: [{ value: 0, label: { ...LABEL, textAlign: 'left' } }],
      });
      scale.drawPlots();

      expect(byLabel(scale, 'Range 0').positions.box.left).toBe(50);
    });
  });

  it('뒤집어도 영역 밖이면(영역이 라벨보다 작음) 원래 배치를 유지한다', () => {
    const scale = makeScale();
    const opts = scale.getNormalizedLabelOptions(GEOM.chartRect, LABEL, 0);
    const tiny = { minX: 50, maxX: 451.5, minY: 300, maxY: 310 }; // 높이 10 < 박스 16
    const raw = scale.layoutInnerLabelBox(310, { ...opts, verticalAlign: 'bottom' }, tiny);
    const pos = scale.computeInnerLabelBox(310, { ...opts, verticalAlign: 'bottom' }, tiny);
    expect(pos).toEqual(raw);
    expect(pos.pointerEdge).toBe('top');
  });

  it('hover hit 영역(plotLabelHitRegions)은 뒤집힌 박스 기준이다', () => {
    const label = {
      ...LABEL,
      responsive: { valueOnlyBelow: 600 }, // chartWidth 500 < 600 → value-only
      showTextOnHover: { use: true },
    };
    const scale = makeScale({ plotBands: [{ from: 0, to: 50, label }] });
    scale.drawPlots();

    const fromBox = byLabel(scale, '0').positions.box;
    expect(fromBox.bottom).toBe(318);
    const region = scale.plotLabelHitRegions.find((r) => r.y === fromBox.top);
    expect(region).toEqual(
      expect.objectContaining({
        x: fromBox.left,
        y: fromBox.top,
        width: fromBox.right - fromBox.left,
        height: BOX_H,
        text: 'Range',
      }),
    );
    expect(scale.plotLabelHitRegions.every((r) => r.y + r.height <= BOUNDS.maxY)).toBe(true);
  });
});

describe('plotBands[].label.hideClampedValue (B)', () => {
  it('false(기본)면 축 밖 from 은 잘린 값(축 최솟값)으로 표시한다 — 기존 동작', () => {
    const scale = makeScale({ plotBands: [{ from: -10, to: 50, label: LABEL }] });
    scale.drawPlots();

    expect(scale.calls.map((c) => c.label)).toEqual(['Range 0', 'Range 50']);
  });

  it('true 면 축 밖으로 잘린 from 경계의 값 라벨만 그리지 않는다', () => {
    const label = { ...LABEL, hideClampedValue: true };
    const scale = makeScale({ plotBands: [{ from: -10, to: 50, label }] });
    scale.drawPlots();

    expect(scale.calls.map((c) => c.label)).toEqual(['Range 50']);
  });

  it('true 면 축 밖으로 잘린 to 경계의 값 라벨만 그리지 않는다', () => {
    const label = { ...LABEL, hideClampedValue: true };
    const scale = makeScale({ plotBands: [{ from: 50, to: 200, label }] });
    scale.drawPlots();

    expect(scale.calls.map((c) => c.label)).toEqual(['Range 50']);
  });

  it('true 여도 값이 축 끝과 정확히 같으면 잘린 것이 아니므로 표시한다(위치는 A)', () => {
    const label = { ...LABEL, hideClampedValue: true };
    const scale = makeScale({ plotBands: [{ from: 0, to: 100, label }] });
    scale.drawPlots();

    expect(scale.calls.map((c) => c.label)).toEqual(['Range 0', 'Range 100']);
    expect(byLabel(scale, 'Range 0').positions.box.bottom).toBe(318);
    expect(byLabel(scale, 'Range 100').positions.box.top).toBe(22);
  });

  it('true 여도 from/to 미지정(축 끝 사용)은 잘린 것으로 보지 않는다', () => {
    const label = { ...LABEL, hideClampedValue: true };
    const scale = makeScale({ plotBands: [{ to: 50, label }] });
    scale.drawPlots();

    expect(scale.calls.map((c) => c.label)).toEqual(['Range 0', 'Range 50']);
  });

  it('밴드 채우기·테두리는 옵션과 무관하게 그린다', () => {
    const label = { ...LABEL, hideClampedValue: true };
    const scale = makeScale({ plotBands: [{ from: -10, to: 50, label }] });
    let parts = 0;
    scale.drawPlotBandParts = () => {
      parts += 1;
    };
    scale.drawPlots();
    expect(parts).toBe(1);
  });

  it('clampPlotBandRange 는 축 밖 값만 clamped 로 표시한다', () => {
    const scale = makeScale();
    expect(scale.clampPlotBandRange(-5, 105, 0, 100)).toEqual({
      from: 0,
      to: 100,
      clamped: { from: true, to: true },
    });
    expect(scale.clampPlotBandRange(0, 100, 0, 100).clamped).toEqual({ from: false, to: false });
    expect(scale.clampPlotBandRange(null, undefined, 0, 100)).toEqual({
      from: 0,
      to: 100,
      clamped: { from: false, to: false },
    });
  });

  it('TimeScale drawPlots 도 clamped 를 drawPlotBandLabel 로 넘긴다', () => {
    const scale = makeScale({
      Proto: TimeScale,
      plotBands: [{ from: -10, to: 50, label: { ...LABEL, hideClampedValue: true } }],
    });
    let args;
    scale.drawPlotBandLabel = (...a) => {
      args = a;
    };
    scale.drawPlots();
    expect(args[5]).toBe(0);
    expect(args[7]).toEqual({ from: true, to: false });
  });
});

describe('밴드 양 끝 라벨 겹침 (A 보정)', () => {
  const boxesOverlap = (a, b) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

  it('y축: 축 끝에 붙은 좁은 밴드(0~1)는 뒤집지 않아 두 라벨이 모두 보인다', () => {
    const scale = makeScale({ plotBands: [{ from: 0, to: 1, label: LABEL }] });
    scale.drawPlots();

    const fromBox = byLabel(scale, 'Range 0').positions.box;
    const toBox = byLabel(scale, 'Range 1').positions.box;
    expect(boxesOverlap(fromBox, toBox)).toBe(false);
    // from 은 뒤집으면 to 라벨 자리와 겹치므로 원래대로 선 아래
    expect(fromBox.top).toBe(320 + 2);
    expect(byLabel(scale, 'Range 0').positions.pointerEdge).toBe('top');
    expect(toBox.bottom).toBe(317 - 2);
  });

  it('x축: 축 끝에 붙은 좁은 밴드(0~1)는 뒤집지 않아 두 라벨이 모두 보인다', () => {
    const scale = makeScale({ type: 'x', plotBands: [{ from: 0, to: 1, label: LABEL }] });
    scale.drawPlots();

    const fromBox = byLabel(scale, 'Range 0').positions.box;
    const toBox = byLabel(scale, 'Range 1').positions.box;
    expect(boxesOverlap(fromBox, toBox)).toBe(false);
    expect(fromBox.right).toBe(50); // 원래대로 선 왼쪽
    expect(toBox.left).toBe(54); // 선 오른쪽
  });

  it('겹치지 않으면 뒤집힌 배치를 유지한다', () => {
    const scale = makeScale({ plotBands: [{ from: 0, to: 20, label: LABEL }] });
    scale.drawPlots();

    expect(byLabel(scale, 'Range 0').positions.box.bottom).toBe(318);
  });

  it('둘 다 뒤집혀 겹치면 앞 라벨부터 되돌리고, 겹침이 풀린 라벨은 뒤집힌 채 둔다', () => {
    const scale = makeScale();
    const box = (left, top) => ({ left, right: left + 10, top, bottom: top + 10 });
    const a = { positions: { box: box(0, 0), unflipped: { box: box(100, 100) } } };
    const b = { positions: { box: box(5, 5), unflipped: { box: box(200, 200) } } };
    scale.resolvePlotLabelOverlaps([a, b]);
    expect(a.positions.box).toEqual(box(100, 100));
    expect(b.positions.box).toEqual(box(5, 5));
  });

  it('되돌린 결과 새 겹침이 생기면 연쇄로 되돌린다', () => {
    const scale = makeScale();
    const box = (left) => ({ left, right: left + 10, top: 0, bottom: 10 });
    // a 는 c 와 겹쳐 되돌려지고, 되돌린 a 가 b 의 뒤집힌 자리와 겹쳐 b 도 되돌려진다
    const a = { positions: { box: box(0), unflipped: { box: box(30) } } };
    const b = { positions: { box: box(35), unflipped: { box: box(60) } } };
    const c = { positions: { box: box(5) } };
    scale.resolvePlotLabelOverlaps([a, b, c]);
    expect(a.positions.box).toEqual(box(30));
    expect(b.positions.box).toEqual(box(60));
  });
});

describe('다른 plot 라벨과의 겹침 (A 보정)', () => {
  const boxesOverlap = (a, b) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const lineLabel = { ...LABEL, textAlign: 'left' };

  it('x축: plotLine 두 개(0, 1)는 뒤집지 않아 두 라벨이 모두 보인다', () => {
    const scale = makeScale({
      type: 'x',
      plotLines: [
        { value: 0, label: { ...lineLabel, text: 'A' } },
        { value: 1, label: { ...LABEL, text: 'B', textAlign: 'right' } },
      ],
    });
    scale.drawPlots();

    const a = byLabel(scale, 'A 0').positions.box;
    const b = byLabel(scale, 'B 1').positions.box;
    expect(boxesOverlap(a, b)).toBe(false);
    expect(a.right).toBe(50); // 원래대로 선 왼쪽
  });

  it('x축: plotBand(0~50) + plotLine(1) 은 밴드 시작 라벨을 뒤집지 않는다', () => {
    const scale = makeScale({
      type: 'x',
      plotBands: [{ from: 0, to: 50, label: { ...LABEL, text: 'Band' } }],
      plotLines: [{ value: 1, label: { ...LABEL, text: 'Line', textAlign: 'right' } }],
    });
    scale.drawPlots();

    const band0 = byLabel(scale, 'Band 0').positions.box;
    const line = byLabel(scale, 'Line 1').positions.box;
    expect(boxesOverlap(band0, line)).toBe(false);
    expect(band0.right).toBe(50);
    // 다른 라벨과 겹치지 않는 반대편 경계는 그대로
    expect(byLabel(scale, 'Band 50').positions.box.left).toBe(250);
  });

  it('y축: plotBand(0~50) + plotLine(1) 은 밴드 하단 라벨을 뒤집지 않는다', () => {
    const scale = makeScale({
      plotBands: [{ from: 0, to: 50, label: { ...LABEL, text: 'Band' } }],
      plotLines: [{ value: 1, label: { ...LABEL, text: 'Line', verticalAlign: 'top' } }],
    });
    scale.drawPlots();

    const band0 = byLabel(scale, 'Band 0').positions.box;
    const line = byLabel(scale, 'Line 1').positions.box;
    expect(boxesOverlap(band0, line)).toBe(false);
    expect(band0.top).toBe(320 + 2); // 원래대로 선 아래
  });

  it('y축: plotLine 두 개(0, 1)는 뒤집지 않아 두 라벨이 모두 보인다', () => {
    const scale = makeScale({
      plotLines: [
        { value: 0, label: { ...LABEL, text: 'A', verticalAlign: 'bottom' } },
        { value: 1, label: { ...LABEL, text: 'B', verticalAlign: 'top' } },
      ],
    });
    scale.drawPlots();

    expect(boxesOverlap(byLabel(scale, 'A 0').positions.box, byLabel(scale, 'B 1').positions.box))
      .toBe(false);
  });

  it('다른 라벨과 떨어져 있으면 그대로 뒤집는다', () => {
    const scale = makeScale({
      plotBands: [{ from: 0, to: 50, label: { ...LABEL, text: 'Band' } }],
      plotLines: [{ value: 80, label: { ...LABEL, text: 'Line' } }],
    });
    scale.drawPlots();

    expect(byLabel(scale, 'Band 0').positions.box.bottom).toBe(318);
  });

  it('TimeScale·StepScale 도 축 단위로 모아 판정한다', () => {
    const time = makeScale({
      Proto: TimeScale,
      type: 'x',
      plotLines: [
        { value: 0, label: { ...lineLabel, text: 'A' } },
        { value: 1, label: { ...LABEL, text: 'B', textAlign: 'right' } },
      ],
    });
    time.drawPlots();
    expect(byLabel(time, 'A 0').positions.box.right).toBe(50);

    // step: labelGap 100 → band 0~1 = x 50~150, plotLine index 0 = x 100(셀 중앙)
    const step = makeScale({
      Proto: StepScale,
      type: 'x',
      plotBands: [{ from: 0, to: 1, label: { ...LABEL, text: 'Band' } }],
      plotLines: [{ value: 0, label: { ...lineLabel, text: 'Line' } }],
    });
    Object.assign(step, {
      labels: ['a', 'b', 'c', 'd'],
      labelStyle: { show: true },
      _plotGeom: {
        aPos: GEOM.aPos,
        startPoint: GEOM.aPos.x1,
        endPoint: GEOM.aPos.x2,
        chartRect: GEOM.chartRect,
        aliasPixel: 0.5,
      },
    });
    step.drawPlots();
    // 뒤집으면 [50, 94] 가 plotLine 라벨 [56, 100] 과 겹치므로 원래대로 선 왼쪽
    expect(byLabel(step, 'Band 0').positions.box.right).toBe(50);
  });
});

describe('StepScale 경계 라벨 영역 보정', () => {
  // aPos x 50~450, labels 4개 → labelGap 100
  const makeStep = (type, aPos = GEOM.aPos) => {
    const scale = makeScale({
      Proto: StepScale,
      type,
      plotBands: [{ from: 0, to: 4, label: LABEL }],
    });
    Object.assign(scale, {
      labels: ['a', 'b', 'c', 'd'],
      labelStyle: { show: true },
      _plotGeom: {
        aPos,
        startPoint: type === 'x' ? aPos.x1 : aPos.y2,
        endPoint: type === 'x' ? aPos.x2 : aPos.y1,
        chartRect: GEOM.chartRect,
        aliasPixel: 0.5,
      },
    });
    return scale;
  };

  it('x축: from: 0 / to: 끝 라벨을 plot 안쪽으로 뒤집는다', () => {
    const scale = makeStep('x');
    scale.drawPlots();

    const fromBox = byLabel(scale, 'Range 0').positions.box;
    const toBox = byLabel(scale, 'Range 4').positions.box;
    expect(fromBox.left).toBe(50); // 뒤집기 전엔 right=50 로 plot 왼쪽 밖
    expect(toBox.right).toBe(450); // 뒤집기 전엔 left=450 로 plot 오른쪽 밖
  });

  it('y축: from: 0(하단) / to: 끝(상단) 라벨을 plot 안쪽으로 뒤집는다', () => {
    const scale = makeStep('y');
    scale.drawPlots();

    expect(byLabel(scale, 'Range 0').positions.box.bottom).toBe(320 - 2);
    expect(byLabel(scale, 'Range 4').positions.box.top).toBe(20 + 2);
  });

  it('x축: 경계 좌표가 소수점이라 반올림돼도(503.5 → 504) 안쪽으로 뒤집는다', () => {
    const aPos = { x1: 50.4, x2: 503.5, y1: 20, y2: 320 };
    const scale = makeStep('x', aPos);
    scale.drawPlots();

    // fromPos = round(50.4) = 50, toPos = round(503.5) = 504
    expect(byLabel(scale, 'Range 0').positions.box.left).toBe(50);
    expect(byLabel(scale, 'Range 4').positions.box.right).toBe(504);
  });

  it('y축: 경계 좌표가 소수점이라 반올림돼도 안쪽으로 뒤집는다', () => {
    const aPos = { x1: 50, x2: 450, y1: 20.5, y2: 319.5 };
    const scale = makeStep('y', aPos);
    scale.drawPlots();

    // fromPos = round(319.5) = 320, toPos = round(20.5) = 21
    expect(byLabel(scale, 'Range 0').positions.box.bottom).toBe(320 - 2);
    expect(byLabel(scale, 'Range 4').positions.box.top).toBe(21 + 2);
  });
});

describe('여러 축 라벨 겹침 (chart.core.drawPlotPass)', () => {
  const boxesOverlap = (a, b) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const runPass = (axesY, axesX = []) => {
    const chart = { axesX, axesY, getPlotLayer: () => ({}) };
    EvChart.prototype.drawPlotPass.call(chart, makeCtx(), 'above');
    return chart;
  };

  it('좌·우 y축의 plotLine 라벨이 뒤집혀 서로 겹치면 뒤집지 않는다', () => {
    const left = makeScale({
      plotLines: [{ value: 0, label: { ...LABEL, text: 'L', verticalAlign: 'bottom' } }],
    });
    const right = makeScale({
      plotLines: [{ value: 1, label: { ...LABEL, text: 'R', verticalAlign: 'top' } }],
    });
    runPass([left, right]);

    const l = byLabel(left, 'L 0').positions.box;
    const r = byLabel(right, 'R 1').positions.box;
    expect(boxesOverlap(l, r)).toBe(false);
    expect(l.top).toBe(320 + 2); // 원래대로 선 아래
  });

  it('다른 축 라벨과 겹치지 않으면 그대로 뒤집고, hit 영역은 각 축에 모인다', () => {
    const hover = { responsive: { valueOnlyBelow: 600 }, showTextOnHover: { use: true } };
    const left = makeScale({
      plotLines: [{ value: 0, label: { ...LABEL, ...hover, text: 'L', verticalAlign: 'bottom' } }],
    });
    const right = makeScale({
      plotLines: [{ value: 80, label: { ...LABEL, ...hover, text: 'R' } }],
    });
    const chart = runPass([left, right]);

    expect(byLabel(left, '0').positions.box.bottom).toBe(318);
    expect(chart.plotLabelHitRegions).toHaveLength(2);
    expect(left._plotLabelSink).toBeNull();
  });
});
