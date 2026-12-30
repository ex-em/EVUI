import dayjs from 'dayjs';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AXIS_UNITS } from '../helpers/helpers.constant';
import Util from '../helpers/helpers.util';
import Scale from './scale';
import TimeCategoryScale from './scale.time.category';

const HOUR = 3600_000;

const createScale = (overrides = {}) => {
  const scale = Object.create(TimeCategoryScale.prototype);
  scale.interval = null;
  scale.labels = [];
  Object.assign(scale, overrides);
  return scale;
};

const createCtxMock = () => ({
  font: '',
  textAlign: '',
  textBaseline: '',
  fillStyle: '',
  strokeStyle: '',
  lineWidth: 1,
  beginPath: vi.fn(),
  stroke: vi.fn(),
  closePath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  fillText: vi.fn(),
  measureText: vi.fn(() => ({ width: 0 })),
});

/**
 * draw() 호출에 필요한 최소한의 scale 인스턴스를 생성한다.
 * stepInfo는 calculateSteps()의 실제 반환값 또는 수동으로 구성한 값을 전달한다.
 */
const createDrawableScale = (overrides = {}) => {
  const ctx = createCtxMock();
  const scale = Object.create(TimeCategoryScale.prototype);

  scale.type = 'x';
  scale.position = 'bottom';
  scale.categoryMode = true;
  scale.interval = 'hour';
  scale.timeFormat = 'HH:mm';
  scale.formatter = null;
  scale.labelStyle = {
    color: '#000000',
    alignToGridLine: false,
    fontSize: 11,
    fontStyle: 'normal',
    fontWeight: 'normal',
    fontFamily: 'Arial',
    fitWidth: false,
    fitDir: 'right',
    fixWidth: undefined,
  };
  scale.axisLineWidth = 1;
  scale.axisLineColor = '#cccccc';
  scale.gridLineColor = '#eeeeee';
  scale.showGrid = false;
  scale.showAxisTick = false;
  scale.options = {};
  scale.labels = [];
  scale.units = AXIS_UNITS.x;
  scale.drawAxisTitle = vi.fn();
  scale.ctx = ctx;

  Object.assign(scale, overrides);
  return scale;
};

const chartRect = { x1: 0, x2: 600, y1: 0, y2: 300 };
const labelOffset = { left: 0, right: 0, top: 0, bottom: 0 };

// ─────────────────────────────────────────────────
describe('TimeCategoryScale', () => {
  describe('getInterval', () => {
    it('사용자 지정 interval이 숫자이면 그대로 반환한다', () => {
      const scale = createScale({ interval: 3600000 });
      const result = scale.getInterval({ maxValue: 100000, minValue: 0, maxSteps: 5 });
      expect(result).toBe(3600000);
    });

    it('사용자 지정 interval이 문자열이면 TIME_INTERVALS에서 조회한다', () => {
      const scale = createScale({ interval: 'second' });
      const result = scale.getInterval({ maxValue: 10000, minValue: 0, maxSteps: 5 });
      expect(result).toBe(1000);
    });

    it('사용자 지정 interval이 객체이면 time * unit size로 계산한다', () => {
      const scale = createScale({ interval: { time: 5, unit: 'minute' } });
      const result = scale.getInterval({ maxValue: 600000, minValue: 0, maxSteps: 5 });
      expect(result).toBe(5 * 60000);
    });

    it('interval이 없으면 범위/step으로 계산한다', () => {
      const scale = createScale();
      const result = scale.getInterval({ maxValue: 100, minValue: 0, maxSteps: 5 });
      expect(result).toBe(20);
    });

    it('나누어 떨어지지 않으면 ceil 처리한다', () => {
      const scale = createScale();
      const result = scale.getInterval({ maxValue: 100, minValue: 0, maxSteps: 3 });
      expect(result).toBe(34);
    });
  });

  // ─────────────────────────────────────────────────
  describe('calculateScaleRange', () => {
    const T0 = dayjs('2026-01-01 00:00:00').valueOf();
    const labels = Array.from({ length: 10 }, (_, i) => T0 + i * HOUR);

    const makeScale = () => {
      const scale = Object.create(TimeCategoryScale.prototype);
      scale.labels = labels;
      scale.timeFormat = 'HH:mm';
      scale.formatter = null;
      scale.labelStyle = { color: '#000', fontSize: 11 };
      return scale;
    };

    // Scale.prototype.calculateScaleRange이 실제 canvas를 사용하므로
    // jsdom에서 실행하기 위해 spy로 minMax.min/max를 그대로 반환하는 구현으로 대체한다.
    // TimeCategoryScale의 인덱스 계산 로직은 baseRange.min/max 기준으로 동작하므로
    // minMax에 원하는 min/max를 직접 전달해 super 반환값을 제어한다.
    let superSpy;
    beforeEach(() => {
      superSpy = vi.spyOn(Scale.prototype, 'calculateScaleRange')
        .mockImplementation(minMax => ({
          min: minMax?.min,
          max: minMax?.max,
          minLabel: '',
          maxLabel: '',
          size: { width: 0, height: 0 },
        }));
    });
    afterEach(() => { superSpy.mockRestore(); });

    it('배열 range: 해당 구간의 minIndex/maxIndex를 반환한다', () => {
      const scale = makeScale();
      const result = scale.calculateScaleRange({ min: T0 + 3 * HOUR, max: T0 + 7 * HOUR });
      expect(result.minIndex).toBe(3);
      expect(result.maxIndex).toBe(7);
    });

    it('함수형 range 등 super가 계산한 min/max 기준으로 인덱스를 찾는다', () => {
      const scale = makeScale();
      const result = scale.calculateScaleRange({ min: T0 + 2 * HOUR, max: T0 + 8 * HOUR });
      expect(result.minIndex).toBe(2);
      expect(result.maxIndex).toBe(8);
    });

    it('range가 라벨 이후 구간: maxIndex = -1 (빈 범위)', () => {
      const scale = makeScale();
      const result = scale.calculateScaleRange({ min: T0 + 20 * HOUR, max: T0 + 30 * HOUR });
      expect(result.maxIndex).toBe(-1);
    });

    it('range가 라벨 이전 구간: maxIndex = -1 (빈 범위)', () => {
      const scale = makeScale();
      const result = scale.calculateScaleRange({ min: T0 - 10 * HOUR, max: T0 - HOUR });
      expect(result.maxIndex).toBe(-1);
    });

    it('range가 두 라벨 사이에 끼어 교집합 없음: maxIndex = -1 (빈 범위)', () => {
      const scale = makeScale();
      const result = scale.calculateScaleRange({ min: T0 + 0.3 * HOUR, max: T0 + 0.7 * HOUR });
      expect(result.maxIndex).toBe(-1);
    });

    it('range가 역전된 경우(min > max): 교집합 없음 → maxIndex = -1 (빈 범위)', () => {
      // rangeMin < rangeMax 가드를 제거했으므로, 역전 range는 기존 endIdx < startIdx
      // 로직을 타고 빈 sentinel로 처리된다(전체 범위로 새지 않음).
      const scale = makeScale();
      const result = scale.calculateScaleRange({ min: T0 + 7 * HOUR, max: T0 + 3 * HOUR });
      expect(result.maxIndex).toBe(-1);
    });

    it('라벨 경계와 정확히 일치하는 range: 전체 라벨 범위(0 ~ last)를 반환한다', () => {
      const scale = makeScale();
      const result = scale.calculateScaleRange({ min: T0, max: T0 + 9 * HOUR });
      expect(result.minIndex).toBe(0);
      expect(result.maxIndex).toBe(labels.length - 1);
    });

    it('super가 non-numeric min/max를 반환하면 전체 라벨 범위(0 ~ last) 폴백을 사용한다', () => {
      // baseRange.min/max가 undefined인 경우(데이터 없이 초기 렌더링 등)
      // typeof undefined !== 'number' → Number.isFinite 가드가 false → 폴백 반환
      const scale = makeScale();
      const result = scale.calculateScaleRange({});
      expect(result.minIndex).toBe(0);
      expect(result.maxIndex).toBe(labels.length - 1);
    });

    it('super가 NaN min/max를 반환하면 전체 라벨 범위(0 ~ last) 폴백을 사용한다', () => {
      // typeof NaN === 'number'이지만 Number.isFinite(NaN) === false이므로 가드가 막아야 한다
      const scale = makeScale();
      const result = scale.calculateScaleRange({ min: NaN, max: NaN });
      expect(result.minIndex).toBe(0);
      expect(result.maxIndex).toBe(labels.length - 1);
    });

    it('labels가 비어있으면 maxIndex = -1 (빈 범위)를 반환한다', () => {
      const scale = Object.create(TimeCategoryScale.prototype);
      scale.labels = [];
      scale.timeFormat = 'HH:mm';
      scale.formatter = null;
      scale.labelStyle = { color: '#000', fontSize: 11 };
      const result = scale.calculateScaleRange({ min: T0, max: T0 + 9 * HOUR });
      expect(result.minIndex).toBe(0);
      expect(result.maxIndex).toBe(-1);
    });
  });

  // ─────────────────────────────────────────────────
  // 위 describe는 super를 항등 mock으로 대체하지만, 실제 base(Scale.prototype)는
  // min === max → max += 1, startToZero, autoScaleRatio 등 보정을 수행한다.
  // 여기서는 canvas 의존 함수(Util.calcTextSizeCanvas)만 좁게 stub 하고 나머지
  // base 로직은 그대로 실행해, "보정된 min/max" 기준으로 인덱스가 계산되는지
  // (특히 startToZero 같은 보정이 mock에 가려지지 않는지)를 통합으로 검증한다.
  describe('calculateScaleRange - base 보정 통합', () => {
    const T0 = dayjs('2026-01-01 00:00:00').valueOf();
    const labels = Array.from({ length: 10 }, (_, i) => T0 + i * HOUR);

    let sizeSpy;
    beforeEach(() => {
      sizeSpy = vi.spyOn(Util, 'calcTextSizeCanvas').mockReturnValue({ width: 0, height: 0 });
    });
    afterEach(() => { sizeSpy.mockRestore(); });

    const makeScale = (overrides = {}) => {
      const scale = Object.create(TimeCategoryScale.prototype);
      scale.labels = labels;
      scale.timeFormat = 'HH:mm';
      scale.formatter = null;
      scale.labelStyle = { color: '#000', fontSize: 11 };
      scale.options = {};
      scale.range = null;
      Object.assign(scale, overrides);
      return scale;
    };

    it('정상 다중 구간은 항등 mock 버전과 동일한 인덱스를 반환한다(통합 하니스 검증)', () => {
      const scale = makeScale();
      const result = scale.calculateScaleRange({ min: T0 + 3 * HOUR, max: T0 + 7 * HOUR });
      expect(result.minIndex).toBe(3);
      expect(result.maxIndex).toBe(7);
    });

    it('min === max(단일 시점)도 정상 동작: 해당 인덱스 단일 window(3,3)를 반환한다', () => {
      // base가 max += 1 보정을 하지만, 보정 전이라도 startIdx === endIdx === 3 이므로
      // 어느 쪽이든 단일 인덱스 window로 좁혀진다(crash/전체범위로 새지 않음).
      const scale = makeScale();
      const result = scale.calculateScaleRange({ min: T0 + 3 * HOUR, max: T0 + 3 * HOUR });
      expect(result.minIndex).toBe(3);
      expect(result.maxIndex).toBe(3);
    });

    it('startToZero: base가 minValue=0 보정 → minIndex가 0으로 당겨진다', () => {
      // 항등 mock이라면 minIndex=3 이지만, 실제 base는 minValue를 0으로 바꾸므로
      // rangeMin=0 기준으로 startIdx가 0이 된다(보정이 mock에 가려지지 않음을 확인).
      const scale = makeScale({ startToZero: true });
      const result = scale.calculateScaleRange({ min: T0 + 3 * HOUR, max: T0 + 7 * HOUR });
      expect(result.minIndex).toBe(0);
      expect(result.maxIndex).toBe(7);
    });

    it('range가 지정됐는데 non-finite로 해석되면 경고하고 전체 범위로 폴백한다', () => {
      // range[0]이 NaN → base가 minValue=NaN으로 해석 → non-finite 폴백 경로 + 경고
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const scale = makeScale({ range: [NaN, T0 + 5 * HOUR] });
      const result = scale.calculateScaleRange({ min: T0, max: T0 + 5 * HOUR });
      expect(warnSpy).toHaveBeenCalledOnce();
      expect(result.minIndex).toBe(0);
      expect(result.maxIndex).toBe(labels.length - 1);
      warnSpy.mockRestore();
    });

    it('range 미지정 상태의 non-finite(데이터 없는 초기 렌더링)는 경고하지 않는다', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const scale = makeScale({ range: null });
      const result = scale.calculateScaleRange({ min: NaN, max: NaN });
      expect(warnSpy).not.toHaveBeenCalled();
      expect(result.minIndex).toBe(0);
      expect(result.maxIndex).toBe(labels.length - 1);
      warnSpy.mockRestore();
    });
  });

  // ─────────────────────────────────────────────────
  describe('calculateSteps', () => {
    it('데이터 2개 → oriSteps=2, steps=2를 반환한다', () => {
      const t0 = dayjs('2026-01-01 00:00:00').valueOf();
      const t1 = dayjs('2026-01-01 01:00:00').valueOf();
      const scale = createScale({ interval: 'hour' });

      const result = scale.calculateSteps({
        minValue: t0,
        maxValue: t1,
        maxSteps: 10,
      });

      expect(result.oriSteps).toBe(2);
      expect(result.steps).toBe(2);
    });

    it('데이터 5개 → oriSteps=5, steps=5를 반환한다', () => {
      const t0 = dayjs('2026-01-01 00:00:00').valueOf();
      const t4 = dayjs('2026-01-01 04:00:00').valueOf();
      const scale = createScale({ interval: 'hour' });

      const result = scale.calculateSteps({
        minValue: t0,
        maxValue: t4,
        maxSteps: 10,
      });

      expect(result.oriSteps).toBe(5);
      expect(result.steps).toBe(5);
    });

    it('maxSteps보다 데이터가 많으면 steps가 maxSteps 이하로 줄어든다', () => {
      const t0 = dayjs('2026-01-01 00:00:00').valueOf();
      const t9 = dayjs('2026-01-01 09:00:00').valueOf();
      const scale = createScale({ interval: 'hour' });

      const result = scale.calculateSteps({
        minValue: t0,
        maxValue: t9,
        maxSteps: 3,
      });

      expect(result.oriSteps).toBe(10);
      expect(result.steps).toBeLessThanOrEqual(3);
    });

    it('graphMin/graphMax를 올바르게 반환한다', () => {
      const t0 = dayjs('2026-01-01 00:00:00').valueOf();
      const t1 = dayjs('2026-01-01 01:00:00').valueOf();
      const scale = createScale({ interval: 'hour' });

      const result = scale.calculateSteps({
        minValue: t0,
        maxValue: t1,
        maxSteps: 10,
      });

      expect(result.graphMin).toBe(t0);
      expect(result.graphMax).toBe(t1);
    });

    it('minIndex/maxIndex 없이 호출하면 결과에도 undefined로 포함된다', () => {
      const t0 = dayjs('2026-01-01 00:00:00').valueOf();
      const t1 = dayjs('2026-01-01 01:00:00').valueOf();
      const scale = createScale({ interval: 'hour' });

      const result = scale.calculateSteps({ minValue: t0, maxValue: t1, maxSteps: 10 });

      expect(result.minIndex).toBeUndefined();
      expect(result.maxIndex).toBeUndefined();
    });

    it('range의 minIndex/maxIndex를 결과에 그대로 포함한다', () => {
      const t0 = dayjs('2026-01-01 00:00:00').valueOf();
      const t4 = dayjs('2026-01-01 04:00:00').valueOf();
      const scale = createScale({ interval: 'hour' });

      const result = scale.calculateSteps({
        minValue: t0,
        maxValue: t4,
        maxSteps: 10,
        minIndex: 2,
        maxIndex: 6,
      });

      expect(result.minIndex).toBe(2);
      expect(result.maxIndex).toBe(6);
    });
  });

  // ─────────────────────────────────────────────────
  describe('draw - steps <= 2 라벨 렌더링', () => {
    const t0 = dayjs('2026-01-01 00:00:00').valueOf();

    const getDrawnLabels = (scale, stepInfo) => {
      scale.draw(chartRect, labelOffset, stepInfo, null, null);
      return scale.ctx.fillText.mock.calls.map(([text]) => text);
    };

    it('데이터 2개일 때 첫번째·마지막 라벨이 모두 그려진다', () => {
      const t1 = t0 + HOUR;
      const scale = createDrawableScale({
        labels: [dayjs(t0), dayjs(t1)],
        timeFormat: 'HH:mm',
      });
      const stepInfo = { steps: 2, oriSteps: 2, rawInterval: HOUR, graphMin: t0, graphMax: t1 };

      const labels = getDrawnLabels(scale, stepInfo);

      expect(labels).toHaveLength(2);
      expect(labels[0]).toBe(dayjs(t0).format('HH:mm'));
      expect(labels[1]).toBe(dayjs(t1).format('HH:mm'));
    });

    it('oriSteps > steps=2로 압축될 때 첫·마지막 라벨만 그려진다', () => {
      const t9 = t0 + 9 * HOUR;
      const labels = Array.from({ length: 10 }, (_, i) => dayjs(t0 + i * HOUR));
      const scale = createDrawableScale({ labels, timeFormat: 'HH:mm' });
      const stepInfo = { steps: 2, oriSteps: 10, rawInterval: HOUR, graphMin: t0, graphMax: t9 };

      const drawn = getDrawnLabels(scale, stepInfo);

      expect(drawn).toHaveLength(2);
      expect(drawn[0]).toBe(dayjs(t0).format('HH:mm'));
      expect(drawn[1]).toBe(dayjs(t9).format('HH:mm'));
    });

    it('alignToGridLine: true일 때 데이터 2개 모두 그려진다', () => {
      const t1 = t0 + HOUR;
      const scale = createDrawableScale({
        labels: [dayjs(t0), dayjs(t1)],
        timeFormat: 'HH:mm',
        labelStyle: {
          color: '#000000',
          alignToGridLine: true,
          fontSize: 11,
          fontStyle: 'normal',
          fontWeight: 'normal',
          fontFamily: 'Arial',
          fitWidth: false,
          fitDir: 'right',
          fixWidth: undefined,
        },
      });
      const stepInfo = { steps: 2, oriSteps: 2, rawInterval: HOUR, graphMin: t0, graphMax: t1 };

      const drawn = getDrawnLabels(scale, stepInfo);

      expect(drawn.length).toBeGreaterThanOrEqual(2);
    });
  });
});

// ─────────────────────────────────────────────────
describe('TimeCategoryScale - categoryMode plotLine/plotBand', () => {
  const t0 = dayjs('2026-01-01 00:00:00').valueOf();
  const labels = Array.from({ length: 10 }, (_, i) => t0 + i * HOUR);
  const rect = { x1: 0, x2: 600, y1: 0, y2: 300 };
  const off = { left: 100, right: 50, top: 20, bottom: 80 };

  const makePlotScale = overrides => createDrawableScale({ labels, ...overrides });

  const makeStepInfo = (over = {}) => ({
    steps: 10,
    oriSteps: 10,
    rawInterval: HOUR,
    graphMin: t0,
    graphMax: t0 + 9 * HOUR,
    minIndex: 0,
    maxIndex: 9,
    ...over,
  });

  const capture = (scale) => {
    const out = { lines: [], bands: [], lineLabels: [], bandLabels: [] };
    scale.setPlotLineStyle = vi.fn();
    scale.setPlotBandStyle = vi.fn();
    scale.drawXPlotLine = vi.fn((...args) => out.lines.push(args));
    scale.drawYPlotLine = vi.fn((...args) => out.lines.push(args));
    scale.drawXPlotBand = vi.fn((...args) => out.bands.push(args));
    scale.drawYPlotBand = vi.fn((...args) => out.bands.push(args));
    scale.drawPlotLineLabel = vi.fn((...args) => out.lineLabels.push(args));
    scale.drawPlotBandLabel = vi.fn((...args) => out.bandLabels.push(args));
    scale.drawPlotLabelsTogether = vi.fn();
    return out;
  };

  it('plotLine 은 시각의 칸 중앙에, plotBand 는 from~to 칸에 맞게 그려진다', () => {
    const scale = makePlotScale({
      plotLines: [{ value: labels[3] }],
      plotBands: [{ from: labels[2], to: labels[4] }],
    });
    const out = capture(scale);

    scale.draw(rect, off, makeStepInfo(), null, null);
    scale.drawPlots();

    // aPos x 100~550, 10칸 → 칸 폭 45. labels[3] 은 3번째 칸 중앙
    expect(out.lines).toHaveLength(1);
    expect(out.lines[0][0]).toBe(Math.round(100 + 45 * 3.5));
    // from 2 ~ to 4 는 2·3·4번째 칸: 100 + 45*2 ~ 100 + 45*5
    expect(out.bands).toHaveLength(1);
    expect(out.bands[0][0]).toBe(100 + 45 * 2);
    expect(out.bands[0][1]).toBe(100 + 45 * 5);
  });

  it('range 로 일부만 보일 때 보이는 칸 기준으로 그리고 화면 밖 plotLine 은 생략한다', () => {
    const scale = makePlotScale({
      plotLines: [{ value: labels[1] }, { value: labels[5] }],
      plotBands: [{ from: labels[3], to: labels[6] }],
    });
    const out = capture(scale);

    scale.draw(
      rect,
      off,
      makeStepInfo({
        steps: 4,
        oriSteps: 4,
        graphMin: labels[4],
        graphMax: labels[7],
        minIndex: 4,
        maxIndex: 7,
      }),
      null,
      null,
    );
    scale.drawPlots();

    // 보이는 4칸(4~7) → 칸 폭 450/4 = 112.5. labels[5] 는 두 번째 칸 중앙
    expect(out.lines).toHaveLength(1);
    expect(out.lines[0][0]).toBe(Math.round(100 + 112.5 * 1.5));
    // from 은 보이는 시작(4)으로 잘리고 to 6 까지: 100 ~ 100 + 112.5*3
    expect(out.bands).toHaveLength(1);
    expect(out.bands[0][0]).toBe(100);
    expect(out.bands[0][1]).toBe(Math.round(100 + 112.5 * 3));
  });

  it('from/to 를 생략한 plotBand 는 보이는 전체 칸을 덮는다', () => {
    const scale = makePlotScale({
      plotBands: [{ label: { show: false } }],
    });
    const out = capture(scale);

    scale.draw(
      rect,
      off,
      makeStepInfo({
        steps: 4,
        oriSteps: 4,
        graphMin: labels[4],
        graphMax: labels[7],
        minIndex: 4,
        maxIndex: 7,
      }),
      null,
      null,
    );
    scale.drawPlots();

    expect(out.bands).toHaveLength(1);
    expect(out.bands[0][0]).toBe(100);
    expect(out.bands[0][1]).toBe(550);
  });

  it('세로(y) category 축에서도 plotLine 이 칸 중앙에 그려진다', () => {
    const scale = makePlotScale({
      type: 'y',
      position: 'left',
      units: AXIS_UNITS.y,
      plotLines: [{ value: labels[2] }],
    });
    const out = capture(scale);

    scale.draw(rect, off, makeStepInfo(), null, null);
    scale.drawPlots();

    // aPos y 20~220, start y2=220, end y1=20, 10칸 → 칸 폭 -20. labels[2] 중앙
    expect(out.lines).toHaveLength(1);
    expect(out.lines[0][0]).toBe(Math.round(220 - 20 * 2.5));
  });
});
