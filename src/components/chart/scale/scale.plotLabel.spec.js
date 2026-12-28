import { describe, it, expect } from 'vitest';
import Scale from './scale';
import LinearScale from './scale.linear';
import LogarithmicScale from './scale.logarithmic';
import TimeScale from './scale.time';
import TimeCategoryScale from './scale.time.category';
import StepScale from './scale.step';
import EvChart from '../chart.core';

/**
 * plot 라벨 영역 보정(A: 영역 밖이면 선 반대쪽으로 뒤집기),
 * plotBand label.hideClampedValue(B: 축 끝으로 잘린 경계의 값 라벨 숨김),
 * 좁은 plotBand 경계 라벨 합치기(C: 두 라벨을 영역 안에 따로 둘 수 없으면 "작은 값~큰 값" 하나)
 * 회귀 가드.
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

  it('y축: 축 끝에 붙은 좁은 밴드(0~1)는 뒤집힌 라벨이 반대편과 겹치므로 한 라벨로 합친다', () => {
    const scale = makeScale({ plotBands: [{ from: 0, to: 1, label: LABEL }] });
    scale.drawPlots();

    // 합치기 전에는 from 라벨이 원래대로 선 아래(top=322)로 내려가 x축 라벨을 가렸다
    expect(scale.calls.map((c) => c.label)).toEqual(['Range 0~1']);
    const { box } = byLabel(scale, 'Range 0~1').positions;
    expect(box.bottom).toBe(317 - 2);
    expect(box.bottom).toBeLessThanOrEqual(BOUNDS.maxY);
  });

  it('x축: 축 끝에 붙은 좁은 밴드(0~1)는 뒤집힌 라벨이 반대편과 겹치므로 한 라벨로 합친다', () => {
    const scale = makeScale({ type: 'x', plotBands: [{ from: 0, to: 1, label: LABEL }] });
    scale.drawPlots();

    // 합치기 전에는 from 라벨이 원래대로 선 왼쪽(right=50)으로 나가 plot 밖에 그려졌다
    expect(scale.calls.map((c) => c.label)).toEqual(['Range 0~1']);
    const { box } = byLabel(scale, 'Range 0~1').positions;
    expect(box.left).toBe(54); // 큰 값 경계(to) 선 오른쪽
    expect(box.left).toBeGreaterThanOrEqual(BOUNDS.minX);
  });

  it('겹치지 않으면 뒤집힌 배치를 유지한다', () => {
    const scale = makeScale({ plotBands: [{ from: 0, to: 20, label: LABEL }] });
    scale.drawPlots();

    expect(byLabel(scale, 'Range 0').positions.box.bottom).toBe(318);
    const fromBox = byLabel(scale, 'Range 0').positions.box;
    const toBox = byLabel(scale, 'Range 20').positions.box;
    expect(boxesOverlap(fromBox, toBox)).toBe(false);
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

describe('좁은 plotBand 경계 라벨 합치기 (C)', () => {
  const boxesOverlap = (a, b) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const labelsOf = (scale) => scale.calls.map((c) => c.label);
  const inArea = (box) =>
    box.left >= BOUNDS.minX &&
    box.right <= BOUNDS.maxX &&
    box.top >= BOUNDS.minY &&
    box.bottom <= BOUNDS.maxY;

  describe('y축', () => {
    it('from 이 축 최솟값인 좁은 밴드(0~5)는 합친 라벨 1개를 큰 값 경계 위(영역 안)에 둔다', () => {
      const scale = makeScale({ plotBands: [{ from: 0, to: 5, label: LABEL }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 0~5']);
      const { box, pointerEdge, unflipped } = byLabel(scale, 'Range 0~5').positions;
      // to=5(y=305) 선 위 = 원래 큰 값 라벨 자리
      expect(box.bottom).toBe(305 - 2);
      expect(box.top).toBe(305 - 2 - BOX_H);
      expect(pointerEdge).toBe('bottom');
      expect(unflipped).toBeUndefined(); // 뒤집힌 것이 아니라 원래 자리
      expect(inArea(box)).toBe(true);
    });

    it('두 라벨이 영역 안에 겹치지 않게 놓이는 밴드(0~6)는 두 라벨 그대로다', () => {
      const scale = makeScale({ plotBands: [{ from: 0, to: 6, label: LABEL }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 0', 'Range 6']);
      const fromBox = byLabel(scale, 'Range 0').positions.box;
      const toBox = byLabel(scale, 'Range 6').positions.box;
      expect(fromBox.bottom).toBe(318); // 선 위로 뒤집힌 채
      expect(toBox.bottom).toBe(302 - 2);
      expect(boxesOverlap(fromBox, toBox)).toBe(false);
    });

    it('넓은 밴드(20~60)는 두 라벨의 내용·배치가 바뀌지 않는다', () => {
      const scale = makeScale({ plotBands: [{ from: 20, to: 60, label: LABEL }] });
      scale.drawPlots();

      const opts = scale.getNormalizedLabelOptions(GEOM.chartRect, LABEL, 20);
      const rawFrom = scale.layoutInnerLabelBox(260, { ...opts, verticalAlign: 'bottom' }, BOUNDS);
      const rawTo = scale.layoutInnerLabelBox(140, { ...opts, verticalAlign: 'top' }, BOUNDS);
      expect(labelsOf(scale)).toEqual(['Range 20', 'Range 60']);
      expect(byLabel(scale, 'Range 20').positions).toEqual(rawFrom);
      expect(byLabel(scale, 'Range 60').positions).toEqual(rawTo);
    });

    it('축 끝에서 떨어진 좁은 밴드(50~51)는 두 라벨이 바깥쪽에 놓여 합치지 않는다', () => {
      const scale = makeScale({ plotBands: [{ from: 50, to: 51, label: LABEL }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 50', 'Range 51']);
    });

    it('to 가 축 최댓값인 좁은 밴드(95~100)는 합친 라벨을 선 아래(안쪽)로 뒤집는다', () => {
      const scale = makeScale({ plotBands: [{ from: 95, to: 100, label: LABEL }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 95~100']);
      const { box, pointerEdge, unflipped } = byLabel(scale, 'Range 95~100').positions;
      // 원래 자리(to=100 선 위)는 plot 위로 나가므로 fitLabelInBounds 가 선 아래로 뒤집는다
      expect(unflipped.box.bottom).toBe(20 - 2);
      expect(box.top).toBe(20 + 2);
      expect(box.bottom).toBe(20 + 2 + BOX_H);
      expect(pointerEdge).toBe('top');
      expect(inArea(box)).toBe(true);
    });

    it('to 가 축 최댓값이어도 넓은 밴드(80~100)는 두 라벨 그대로다', () => {
      const scale = makeScale({ plotBands: [{ from: 80, to: 100, label: LABEL }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 80', 'Range 100']);
      expect(byLabel(scale, 'Range 100').positions.box.top).toBe(22);
    });

    it('from > to 로 준 밴드도 작은 값~큰 값 순서로 큰 값 경계에 둔다', () => {
      const scale = makeScale({ plotBands: [{ from: 5, to: 0, label: LABEL }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 0~5']);
      expect(byLabel(scale, 'Range 0~5').positions.box.bottom).toBe(305 - 2);
    });

    it('from 과 to 가 같은(두께 0) 밴드는 범위가 아니므로 값 하나만 표시한다', () => {
      const scale = makeScale({ plotBands: [{ from: 0, to: 0, label: LABEL }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 0']);
      expect(byLabel(scale, 'Range 0').positions.box.bottom).toBe(320 - 2);
    });

    it('값은 달라도 포맷한 결과가 같으면 같은 값을 두 번 찍지 않는다', () => {
      // 0.2 와 0.4 는 반올림하면 둘 다 "0" → "Range 0~0" 이 아니라 "Range 0"
      const label = { ...LABEL, valueFormatter: (v) => `${Math.round(v)}` };
      const scale = makeScale({ plotBands: [{ from: 0.2, to: 0.4, label }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 0']);
    });

    it('영역이 라벨보다 작아 뒤집을 수 없으면 합치지 않고 원래 배치를 유지한다', () => {
      const scale = makeScale();
      const tiny = { minX: 50, maxX: 451.5, minY: 310, maxY: 320 }; // 높이 10 < 박스 16
      scale.drawPlotBandLabel(320, 317, LABEL, tiny, GEOM.chartRect, 0, 1);

      expect(labelsOf(scale)).toEqual(['Range 0', 'Range 1']);
      expect(byLabel(scale, 'Range 0').positions.box.top).toBe(320 + 2);
    });

    it('position outside(우측 여백) 경계 라벨도 같은 규칙으로 합친다', () => {
      const label = { ...LABEL, position: 'outside' };
      const scale = makeScale({ plotBands: [{ from: 0, to: 5, label }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 0~5']);
      const { box, pointerEdge } = byLabel(scale, 'Range 0~5').positions;
      expect(box.bottom).toBe(305); // to 선 위
      expect(box.left).toBeGreaterThan(BOUNDS.maxX);
      expect(pointerEdge).toBe('left');
    });

    it('showValue 가 아니면 밴드 중앙의 단일 라벨 그대로다', () => {
      const label = { ...LABEL, showValue: false, verticalAlign: 'middle' };
      const scale = makeScale({ plotBands: [{ from: 0, to: 5, label }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range']);
    });

    it('수집기 없이 drawPlotBandLabel 을 직접 불러도 합친 라벨을 그린다', () => {
      const scale = makeScale();
      scale.drawPlotBandLabel(320, 305, LABEL, BOUNDS, GEOM.chartRect, 0, 5);

      expect(labelsOf(scale)).toEqual(['Range 0~5']);
      expect(byLabel(scale, 'Range 0~5').positions.box.bottom).toBe(303);
    });
  });

  describe('텍스트 (valueOnlyBelow · formatter)', () => {
    const valueOnly = { responsive: { valueOnlyBelow: 600 } }; // chartWidth 500 < 600

    it('valueOnlyBelow 구간에서는 "작은 값~큰 값" 만 표시한다', () => {
      const label = { ...LABEL, ...valueOnly };
      const scale = makeScale({ plotBands: [{ from: 0, to: 5, label }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['0~5']);
    });

    it('text 가 없으면 값 범위만 표시한다', () => {
      const scale = makeScale({ plotBands: [{ from: 0, to: 5, label: { ...LABEL, text: null } }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['0~5']);
    });

    it('valueFormatter 를 각 값에 따로 적용한다', () => {
      const seen = [];
      const label = {
        ...LABEL,
        valueFormatter: (v) => {
          seen.push(v);
          return `${v}%`;
        },
      };
      const scale = makeScale({ plotBands: [{ from: 0, to: 5, label }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 0%~5%']);
      expect(seen).toEqual(expect.arrayContaining([0, 5]));
      expect(seen.every((v) => typeof v === 'number')).toBe(true); // 배열이 넘어가지 않는다
    });

    it('valueFormatter 가 없으면 축 formatter 를, null 을 반환하면 축 formatter 로 폴백한다', () => {
      const axisFormat = (v) => `${v}ms`;
      const plain = makeScale({ plotBands: [{ from: 0, to: 5, label: LABEL }] });
      plain.getLabelFormat = axisFormat;
      plain.drawPlots();
      expect(labelsOf(plain)).toEqual(['Range 0ms~5ms']);

      const label = { ...LABEL, valueFormatter: () => null };
      const fallback = makeScale({ plotBands: [{ from: 0, to: 5, label }] });
      fallback.getLabelFormat = axisFormat;
      fallback.drawPlots();
      expect(labelsOf(fallback)).toEqual(['Range 0ms~5ms']);
    });

    it('valueOnlyBelow + valueFormatter 조합', () => {
      const label = { ...LABEL, ...valueOnly, valueFormatter: (v) => `${v}%` };
      const scale = makeScale({ plotBands: [{ from: 95, to: 100, label }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['95%~100%']);
      expect(byLabel(scale, '95%~100%').positions.box.top).toBe(22);
    });
  });

  describe('hideClampedValue 조합', () => {
    const hide = { ...LABEL, hideClampedValue: true };

    it('true 이고 from 이 축 밖이라 숨겨지면 라벨이 하나라 합치지 않는다', () => {
      const scale = makeScale({ plotBands: [{ from: -10, to: 5, label: hide }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 5']);
      expect(byLabel(scale, 'Range 5').positions.box.bottom).toBe(305 - 2); // 원래 자리
    });

    it('true 이고 to 가 축 밖이라 숨겨지면 라벨이 하나라 합치지 않는다', () => {
      const scale = makeScale({ plotBands: [{ from: 95, to: 200, label: hide }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 95']);
      expect(byLabel(scale, 'Range 95').positions.box.top).toBe(35 + 2);
    });

    it('true 여도 값이 축 끝과 같으면 잘린 것이 아니므로 합친다', () => {
      const scale = makeScale({ plotBands: [{ from: 0, to: 5, label: hide }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 0~5']);
    });

    it('false(기본)면 축 밖 from 은 잘린 값(축 최솟값)으로 합친다', () => {
      const scale = makeScale({ plotBands: [{ from: -10, to: 5, label: LABEL }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 0~5']);
    });
  });

  describe('다른 plot 라벨과의 겹침 — 기존 규칙 유지', () => {
    it('반대편 경계가 아닌 다른 plotLine 라벨과 겹쳐 뒤집기가 취소된 밴드는 합치지 않는다', () => {
      const scale = makeScale({
        plotBands: [{ from: 0, to: 50, label: { ...LABEL, text: 'Band' } }],
        plotLines: [{ value: 1, label: { ...LABEL, text: 'Line', verticalAlign: 'top' } }],
      });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Band 0', 'Band 50', 'Line 1']);
      expect(byLabel(scale, 'Band 0').positions.box.top).toBe(320 + 2); // 원래대로 선 아래
    });

    it('뒤집힌 plotLine 라벨이 합친 라벨과 겹치면 plotLine 라벨의 뒤집기를 취소한다', () => {
      const scale = makeScale({
        plotBands: [{ from: 0, to: 5, label: LABEL }],
        plotLines: [{ value: 0, label: { ...LABEL, text: 'Line', verticalAlign: 'bottom' } }],
      });
      scale.drawPlots();

      const merged = byLabel(scale, 'Range 0~5').positions.box;
      const line = byLabel(scale, 'Line 0').positions.box;
      expect(merged.bottom).toBe(303); // 합친 라벨은 원래 자리라 움직이지 않는다
      expect(line.top).toBe(320 + 2); // 뒤집으면 [302, 318] 로 합친 라벨과 겹친다
      expect(boxesOverlap(merged, line)).toBe(false);
    });

    it('뒤집힌 합친 라벨이 다른 plotLine 라벨과 겹치면 합친 라벨의 뒤집기를 취소한다', () => {
      const scale = makeScale({
        plotBands: [{ from: 95, to: 100, label: LABEL }],
        plotLines: [{ value: 96, label: { ...LABEL, text: 'Line', verticalAlign: 'bottom' } }],
      });
      scale.drawPlots();

      const merged = byLabel(scale, 'Range 95~100').positions.box;
      const line = byLabel(scale, 'Line 96').positions.box;
      expect(line.top).toBe(32 + 2); // plotLine 라벨은 원래 자리
      expect(merged.bottom).toBe(20 - 2); // 뒤집으면 [22, 38] 로 plotLine 라벨과 겹친다
      expect(boxesOverlap(merged, line)).toBe(false);
    });

    it('다른 plot 라벨과 떨어져 있으면 합친 라벨은 영역 안에 그대로 둔다', () => {
      const scale = makeScale({
        plotBands: [{ from: 95, to: 100, label: LABEL }],
        plotLines: [{ value: 50, label: { ...LABEL, text: 'Line' } }],
      });
      scale.drawPlots();

      expect(byLabel(scale, 'Range 95~100').positions.box.top).toBe(22);
    });

    it('여러 축(chart.core.drawPlotPass): 합친 라벨도 다른 축 라벨과 함께 판정한다', () => {
      const left = makeScale({ plotBands: [{ from: 0, to: 5, label: LABEL }] });
      const right = makeScale({
        plotLines: [{ value: 0, label: { ...LABEL, text: 'R', verticalAlign: 'bottom' } }],
      });
      const chart = { axesX: [], axesY: [left, right], getPlotLayer: () => ({}) };
      EvChart.prototype.drawPlotPass.call(chart, makeCtx(), 'above');

      expect(labelsOf(left)).toEqual(['Range 0~5']);
      expect(byLabel(left, 'Range 0~5').positions.box.bottom).toBe(303);
      expect(byLabel(right, 'R 0').positions.box.top).toBe(320 + 2);
    });
  });

  describe('hover hit 영역 (plotLabelHitRegions)', () => {
    const hover = { responsive: { valueOnlyBelow: 600 }, showTextOnHover: { use: true } };

    it('합친 라벨 박스 하나를 기준으로 하고, 전체 텍스트는 합친 텍스트다', () => {
      const scale = makeScale({ plotBands: [{ from: 0, to: 5, label: { ...LABEL, ...hover } }] });
      scale.drawPlots();

      const { box } = byLabel(scale, '0~5').positions;
      expect(scale.plotLabelHitRegions).toHaveLength(1);
      expect(scale.plotLabelHitRegions[0]).toEqual(
        expect.objectContaining({
          x: box.left,
          y: box.top,
          width: box.right - box.left,
          height: BOX_H,
          text: 'Range 0~5',
        }),
      );
      expect(box.bottom).toBeLessThanOrEqual(BOUNDS.maxY);
    });

    it('뒤집힌 합친 라벨은 뒤집힌 박스 기준이다', () => {
      const scale = makeScale({ plotBands: [{ from: 95, to: 100, label: { ...LABEL, ...hover } }] });
      scale.drawPlots();

      expect(scale.plotLabelHitRegions).toHaveLength(1);
      expect(scale.plotLabelHitRegions[0]).toEqual(
        expect.objectContaining({ y: 22, height: BOX_H, text: 'Range 95~100' }),
      );
    });

    it('값 하나로 줄어든 합친 라벨(두께 0 밴드)도 전체 텍스트를 보여 준다', () => {
      const scale = makeScale({ plotBands: [{ from: 0, to: 0, label: { ...LABEL, ...hover } }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['0']);
      expect(scale.plotLabelHitRegions.map((r) => r.text)).toEqual(['Range 0']);
    });

    it('합치지 않은 넓은 밴드는 경계마다 원본 텍스트 그대로다', () => {
      const scale = makeScale({ plotBands: [{ from: 0, to: 50, label: { ...LABEL, ...hover } }] });
      scale.drawPlots();

      expect(scale.plotLabelHitRegions.map((r) => r.text)).toEqual(['Range', 'Range']);
    });

    it('text 가 없으면 보완할 내용이 없어 hit 영역을 만들지 않는다', () => {
      const label = { ...LABEL, ...hover, text: null };
      const scale = makeScale({ plotBands: [{ from: 0, to: 5, label }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['0~5']);
      expect(scale.plotLabelHitRegions).toHaveLength(0);
    });
  });

  describe('x축 (세로 밴드, plot 상단 · textAlign)', () => {
    it('from 이 축 최솟값인 좁은 밴드(0~1)는 합친 라벨을 큰 값 경계 선 오른쪽에 둔다', () => {
      const scale = makeScale({ type: 'x', plotBands: [{ from: 0, to: 1, label: LABEL }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 0~1']);
      const { box, pointerTipX, unflipped } = byLabel(scale, 'Range 0~1').positions;
      expect(box.left).toBe(54); // to=1(x=54) 선 오른쪽
      expect(box.right).toBe(54 + 9 * 6 + 8);
      expect(pointerTipX).toBe(54);
      expect(unflipped).toBeUndefined();
      expect(box.left).toBeGreaterThanOrEqual(BOUNDS.minX);
      expect(box.right).toBeLessThanOrEqual(BOUNDS.maxX);
    });

    it('to 가 축 최댓값인 좁은 밴드(99~100)는 합친 라벨을 선 왼쪽(안쪽)으로 뒤집는다', () => {
      const scale = makeScale({ type: 'x', plotBands: [{ from: 99, to: 100, label: LABEL }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 99~100']);
      const { box, pointerTipX, unflipped } = byLabel(scale, 'Range 99~100').positions;
      expect(unflipped.box.left).toBe(450); // 원래 자리(선 오른쪽)는 plot 밖
      expect(box.right).toBe(450);
      expect(box.left).toBe(450 - (12 * 6 + 8));
      expect(pointerTipX).toBe(450);
    });

    it('넓은 밴드(0~50)는 두 라벨 그대로다', () => {
      const scale = makeScale({ type: 'x', plotBands: [{ from: 0, to: 50, label: LABEL }] });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 0', 'Range 50']);
    });

    it('TimeScale 도 같은 규칙으로 합친다', () => {
      const scale = makeScale({
        Proto: TimeScale,
        type: 'x',
        plotBands: [{ from: 0, to: 1, label: LABEL }],
      });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 0~1']);
      expect(byLabel(scale, 'Range 0~1').positions.box.left).toBe(54);
    });

    it('StepScale(index 밴드)도 같은 규칙으로 합친다', () => {
      // labels 50개 → labelGap 8, band 0~1 = x 50~58
      const scale = makeScale({
        Proto: StepScale,
        type: 'x',
        plotBands: [{ from: 0, to: 1, label: LABEL }],
      });
      Object.assign(scale, {
        labels: Array.from({ length: 50 }, (_, i) => `l${i}`),
        labelStyle: { show: true },
        _plotGeom: {
          aPos: GEOM.aPos,
          startPoint: GEOM.aPos.x1,
          endPoint: GEOM.aPos.x2,
          chartRect: GEOM.chartRect,
          aliasPixel: 0.5,
        },
      });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['Range 0~1']);
      expect(byLabel(scale, 'Range 0~1').positions.box.left).toBe(58);
    });
  });

  describe('스케일별 실제 클래스', () => {
    // 공통 Scale.drawPlots 를 쓰는 하위 클래스도 같은 결과인지(오버라이드로 갈리지 않는지) 확인한다
    const CLASSES = [
      ['LinearScale', LinearScale],
      ['LogarithmicScale', LogarithmicScale],
      ['TimeCategoryScale', TimeCategoryScale],
      ['TimeScale', TimeScale],
    ];

    it.each(CLASSES)('%s y축: 양 끝의 좁은 밴드를 합쳐 영역 안에 둔다', (_, Proto) => {
      const low = makeScale({ Proto, plotBands: [{ from: 0, to: 5, label: LABEL }] });
      low.drawPlots();
      expect(labelsOf(low)).toEqual(['Range 0~5']);
      expect(byLabel(low, 'Range 0~5').positions.box.bottom).toBe(303);

      const high = makeScale({ Proto, plotBands: [{ from: 95, to: 100, label: LABEL }] });
      high.drawPlots();
      expect(labelsOf(high)).toEqual(['Range 95~100']);
      expect(byLabel(high, 'Range 95~100').positions.box.top).toBe(22);
    });

    it.each(CLASSES)('%s x축: 양 끝의 좁은 밴드를 합쳐 영역 안에 둔다', (_, Proto) => {
      const low = makeScale({ Proto, type: 'x', plotBands: [{ from: 0, to: 1, label: LABEL }] });
      low.drawPlots();
      expect(labelsOf(low)).toEqual(['Range 0~1']);
      expect(byLabel(low, 'Range 0~1').positions.box.left).toBe(54);

      const high = makeScale({
        Proto,
        type: 'x',
        plotBands: [{ from: 99, to: 100, label: LABEL }],
      });
      high.drawPlots();
      expect(labelsOf(high)).toEqual(['Range 99~100']);
      expect(byLabel(high, 'Range 99~100').positions.box.right).toBe(450);
    });
  });

  describe('StepScale (index 밴드, labels 50개)', () => {
    const makeStep = (type, band, aPos = GEOM.aPos) => {
      const scale = makeScale({
        Proto: StepScale,
        type,
        plotBands: [{ ...band, label: LABEL }],
      });
      Object.assign(scale, {
        labels: Array.from({ length: 50 }, (_, i) => `l${i}`),
        labelStyle: { show: true },
        _plotGeom: {
          aPos,
          startPoint: type === 'x' ? aPos.x1 : aPos.y2,
          endPoint: type === 'x' ? aPos.x2 : aPos.y1,
          chartRect: GEOM.chartRect,
          aliasPixel: 0.5,
        },
      });
      scale.drawPlots();
      return scale;
    };

    it('y축: 아래 끝(0~1)은 큰 값 경계 위에, 위 끝(49~50)은 안쪽으로 뒤집어 둔다', () => {
      // labelGap -6 → index 1 = y 314, index 50 = y 20
      const low = makeStep('y', { from: 0, to: 1 });
      expect(labelsOf(low)).toEqual(['Range 0~1']);
      expect(byLabel(low, 'Range 0~1').positions.box.bottom).toBe(314 - 2);

      const high = makeStep('y', { from: 49, to: 50 });
      expect(labelsOf(high)).toEqual(['Range 49~50']);
      expect(byLabel(high, 'Range 49~50').positions.box.top).toBe(20 + 2);
      expect(byLabel(high, 'Range 49~50').positions.unflipped).toBeDefined();
    });

    it('x축: 경계 좌표가 소수점이라 반올림돼도(503.5 → 504) 합친 라벨이 영역 안에 놓인다', () => {
      const aPos = { x1: 50.4, x2: 503.5, y1: 20, y2: 320 };
      // labelGap 9.062 → index 1 = round(59.462) = 59, index 50 = round(503.5) = 504
      const low = makeStep('x', { from: 0, to: 1 }, aPos);
      expect(labelsOf(low)).toEqual(['Range 0~1']);
      expect(byLabel(low, 'Range 0~1').positions.box.left).toBe(59);

      const high = makeStep('x', { from: 49, to: 50 }, aPos);
      expect(labelsOf(high)).toEqual(['Range 49~50']);
      expect(byLabel(high, 'Range 49~50').positions.box.right).toBe(504);
    });

    it('y축: 경계 좌표가 소수점이라 반올림돼도 합친 라벨이 영역 안에 놓인다', () => {
      const aPos = { x1: 50, x2: 450, y1: 20.5, y2: 319.5 };
      // index 1 = round(313.52) = 314, index 50 = round(20.5) = 21
      const low = makeStep('y', { from: 0, to: 1 }, aPos);
      expect(labelsOf(low)).toEqual(['Range 0~1']);
      expect(byLabel(low, 'Range 0~1').positions.box.bottom).toBe(314 - 2);

      const high = makeStep('y', { from: 49, to: 50 }, aPos);
      expect(labelsOf(high)).toEqual(['Range 49~50']);
      expect(byLabel(high, 'Range 49~50').positions.box.top).toBe(21 + 2);
    });
  });

  describe('경계 케이스', () => {
    it('y축 좌표가 소수점(aPos .5)이어도 합치는 기준과 배치가 같다', () => {
      // y(v) = floor(319.5 - 3v): 0 → 319, 5 → 304, 6 → 301, 100 → 19
      const geom = { ...GEOM, aPos: { x1: 50.5, x2: 450.5, y1: 20.5, y2: 319.5 } };
      const run = (band) => {
        const scale = makeScale({ plotBands: [{ ...band, label: LABEL }] });
        scale._plotGeom = geom;
        scale.drawPlots();
        return scale;
      };

      const low = run({ from: 0, to: 5 });
      expect(labelsOf(low)).toEqual(['Range 0~5']);
      expect(byLabel(low, 'Range 0~5').positions.box.bottom).toBe(304 - 2);

      const high = run({ from: 95, to: 100 });
      expect(labelsOf(high)).toEqual(['Range 95~100']);
      expect(byLabel(high, 'Range 95~100').positions.box.top).toBe(19 + 2);

      // 한 칸 넓은 밴드는 두 라벨이 겹치지 않아 그대로다
      expect(labelsOf(run({ from: 0, to: 6 }))).toEqual(['Range 0', 'Range 6']);
    });

    it('축 끝과 같지 않아도 라벨이 영역을 벗어나는 좁은 밴드(1~3, 97~99)는 합친다', () => {
      const low = makeScale({ plotBands: [{ from: 1, to: 3, label: LABEL }] });
      low.drawPlots();
      // from=1(y=317) 라벨이 선 아래로 3px 넘쳐 뒤집히고, to=3(y=311) 라벨과 겹친다
      expect(labelsOf(low)).toEqual(['Range 1~3']);
      expect(byLabel(low, 'Range 1~3').positions.box.bottom).toBe(311 - 2);

      const high = makeScale({ plotBands: [{ from: 97, to: 99, label: LABEL }] });
      high.drawPlots();
      expect(labelsOf(high)).toEqual(['Range 97~99']);
      expect(byLabel(high, 'Range 97~99').positions.box.top).toBe(23 + 2);
    });

    it('맞닿은 좁은 밴드 두 개(0~5, 5~10)는 밴드마다 따로 합친다(다른 밴드와의 겹침은 기존 규칙)', () => {
      const scale = makeScale({
        plotBands: [
          { from: 0, to: 5, label: { ...LABEL, text: 'A' } },
          { from: 5, to: 10, label: { ...LABEL, text: 'B' } },
        ],
      });
      scale.drawPlots();

      expect(labelsOf(scale)).toEqual(['A 0~5', 'B 5~10']);
      // 둘 다 뒤집히지 않은 원래 자리라 서로 겹쳐도 옮기지 않는다(합치기 전의 큰 값 라벨과 같은 자리)
      expect(byLabel(scale, 'A 0~5').positions.box.bottom).toBe(305 - 2);
      expect(byLabel(scale, 'B 5~10').positions.box.bottom).toBe(290 - 2);
      expect(byLabel(scale, 'A 0~5').positions.unflipped).toBeUndefined();
      expect(byLabel(scale, 'B 5~10').positions.unflipped).toBeUndefined();
    });

    describe('x축: 합친 라벨이 길어 큰 값 경계에 들어가지 않을 때', () => {
      // plot 폭을 줄인 x축. x(v) = ceil(50 + (폭 / 100) * v)
      const narrowX = (plotWidth, band) => {
        const scale = makeScale({ type: 'x', plotBands: [{ ...band, label: LABEL }] });
        scale._plotGeom = {
          ...GEOM,
          aPos: { x1: 50, x2: 50 + plotWidth, y1: 20, y2: 320 },
          labelOffset: { left: 50, right: 450 - plotWidth, top: 20, bottom: 80 },
        };
        return scale;
      };

      it('작은 값 경계 자리에는 들어가면 그 자리(선 오른쪽)에 둔다', () => {
        // plot x 50~130(폭 80), to=40(x=82). 합친 라벨 폭 68 은 82 의 오른쪽([82, 150])에도
        // 왼쪽([14, 82])에도 못 들어가지만 from(x=50) 오른쪽([50, 118])에는 들어간다
        const scale = narrowX(80, { from: 0, to: 40 });
        scale.drawPlots();

        expect(labelsOf(scale)).toEqual(['Range 0~40']);
        const { box, pointerTipX } = byLabel(scale, 'Range 0~40').positions;
        expect(box.left).toBe(50);
        expect(box.right).toBe(50 + 10 * 6 + 8);
        expect(box.right).toBeLessThanOrEqual(131.5);
        expect(pointerTipX).toBe(50);
      });

      it('어느 자리에도 들어가지 않으면(plot 이 합친 라벨보다 좁음) 합치지 않고 이전처럼 둔다', () => {
        // plot x 50~110(폭 60), 합친 라벨 폭 62. 합치면 값이 잘리므로 두 라벨 그대로:
        // 뒤집힌 from 라벨은 반대편과 겹쳐 뒤집기가 취소된다(합치기 이전 동작)
        const scale = narrowX(60, { from: 0, to: 5 });
        scale.drawPlots();

        expect(labelsOf(scale)).toEqual(['Range 0', 'Range 5']);
        expect(byLabel(scale, 'Range 0').positions.box.right).toBe(50); // 원래대로 선 왼쪽
        expect(byLabel(scale, 'Range 5').positions.box.left).toBe(53);
      });

      it('축 최댓값 쪽 밴드도 합친 라벨이 plot 보다 길면 합치지 않고 이전처럼 둔다', () => {
        // plot x 50~120(폭 70), 합친 라벨("Range 99~100") 폭 80
        const scale = narrowX(70, { from: 99, to: 100 });
        scale.drawPlots();

        expect(labelsOf(scale)).toEqual(['Range 99', 'Range 100']);
        expect(byLabel(scale, 'Range 99').positions.box.right).toBe(120); // 영역 안, 그대로
        expect(byLabel(scale, 'Range 100').positions.box.left).toBe(120); // 원래대로 선 오른쪽
      });

      it('수집기 없이 직접 불러도, 합치지 못한 두 라벨의 뒤집기를 취소한다', () => {
        const scale = makeScale({ type: 'x' });
        const bounds = { minX: 50, maxX: 111.5, minY: 18.5, maxY: 320 };
        scale.drawPlotBandLabel(50, 53, LABEL, bounds, GEOM.chartRect, 0, 5);

        expect(labelsOf(scale)).toEqual(['Range 0', 'Range 5']);
        expect(byLabel(scale, 'Range 0').positions.box.right).toBe(50);
      });
    });

    it('maxWidth 를 지정하면 합친 라벨의 박스 폭도 maxWidth 를 따른다(텍스트가 길어도 넓히지 않는다)', () => {
      const label = { ...LABEL, maxWidth: 50 };
      const scale = makeScale({ plotBands: [{ from: 0, to: 5, label }] });
      scale.drawPlots();

      const { box } = byLabel(scale, 'Range 0~5').positions;
      expect(box.right - box.left).toBe(50 + 8); // maxWidth + 좌우 padding. 텍스트 폭은 54
    });
  });
});
