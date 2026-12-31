import { describe, it, expect } from 'vitest';
import interaction from './plugins.interaction';
import store from '../model/model.store';
import Line from '../element/element.line';

const STEP = 600000;
const X_MIN = 1700000000000;
const LEFT = 37;
const TOP = 10;
const HEIGHT = 200;
const CURSOR_Y = 60;

const createLine = (values, option = {}) => {
  const line = new Line('line', { show: true, interpolation: 'none', ...option }, 0);
  line.xAxisIndex = 0;
  line.yAxisIndex = 0;
  line.data = values.map((o, i) => ({
    x: X_MIN + i * STEP,
    y: o,
    o,
    b: null,
    xp: null,
    yp: null,
    w: null,
    h: null,
  }));
  return line;
};

const createChart = ({ seriesList, count, width }) => {
  const chartRect = {
    x1: 0,
    x2: LEFT + width,
    y1: 0,
    y2: TOP + HEIGHT,
    chartWidth: LEFT + width,
    chartHeight: TOP + HEIGHT,
  };
  const labelOffset = { left: LEFT, right: 0, top: TOP, bottom: 0 };
  const xMax = X_MIN + (count - 1) * STEP;

  Object.values(seriesList).forEach((series) => {
    series.computeGeometry?.({
      chartRect,
      labelOffset,
      axesSteps: {
        x: [{ graphMin: X_MIN, graphMax: xMax }],
        y: [{ graphMin: 0, graphMax: 100 }],
      },
    });
  });

  return Object.assign(Object.create({ ...store, ...interaction }), {
    seriesList,
    chartRect,
    labelOffset,
    options: { type: 'line', horizontal: false, tooltip: {}, indicator: { use: true } },
    data: { series: seriesList, labels: Array.from({ length: count }, (_, i) => X_MIN + i * STEP) },
    axesX: [{ units: { rectStart: 'x1', rectEnd: 'x2' } }],
    axesY: [{ units: { rectStart: 'y2', rectEnd: 'y1' } }],
    scrollbar: {},
    tooltipCtx: null,
  });
};

const hoverIndex = (chart, x) => {
  const { items, hitId } = chart.findHitItem([x, CURSOR_Y]);
  return items[hitId]?.index ?? -1;
};
const mouseMoveIndex = (chart, x) => {
  const offset = [x, CURSOR_Y];
  return chart.getCurMouseTargetVal(offset, chart.findHitItem(offset)).dataIdx;
};
const clickIndex = (chart, x) =>
  chart.getHitItemByPosition([x, CURSOR_Y], false, undefined, false, true).dataIndex;
const labelClickIndex = (chart, x) =>
  chart.getLabelInfoByPosition([x, CURSOR_Y], undefined).labelIndex;

/** 커서 위치를 축 비율로 바꾼 라벨 순번(소수). drag-select 의 range 와 같은 비율을 쓴다. */
const axisPosition = (x, { count, width, start = LEFT }) => ((x - start) / width) * (count - 1);

// 오른쪽 끝(x2)은 mouse-move 가 차트 영역으로 치지 않아 뺀다.
const cursors = (width) => Array.from({ length: width }, (_, i) => LEFT + i);

// 커서(정수 px)가 두 점의 정확한 가운데에 놓이지 않는 폭을 쓴다 — 그 자리는 어느 쪽이든 맞다.
const GAPS = [
  ['약 2.3px', { count: 145, width: 330 }],
  ['약 12.7px', { count: 31, width: 381 }],
];

const wave = (count) => Array.from({ length: count }, (_, i) => 40 + (i % 7) * 5);

describe('커서에서 가장 가까운 라벨 선택 — 선 차트', () => {
  describe.each(GAPS)('점 간격 %s', (_, size) => {
    it.each([
      ['선', () => ({ s1: createLine(wave(size.count)) })],
      ['영역', () => ({ s1: createLine(wave(size.count), { fill: true }) })],
      [
        '누적 영역',
        () => {
          const lower = createLine(wave(size.count), { fill: true, isExistGrp: true });
          const upper = createLine(wave(size.count), { fill: true, isExistGrp: true });
          lower.stackIndex = 0;
          upper.stackIndex = 1;
          upper.data.forEach((point, i) => {
            point.b = lower.data[i].o;
            point.y = lower.data[i].o + point.o;
          });
          return { s1: lower, s2: upper };
        },
      ],
    ])('%s: hover·mouse-move·클릭·라벨 선택이 축 비율로 구한 점과 같다', (__, createSeriesList) => {
      const chart = createChart({ seriesList: createSeriesList(), ...size });

      const actual = cursors(size.width).map((x) => ({
        x,
        hover: hoverIndex(chart, x),
        mouseMove: mouseMoveIndex(chart, x),
        click: clickIndex(chart, x),
        label: labelClickIndex(chart, x),
      }));
      const expected = cursors(size.width).map((x) => {
        const index = Math.round(axisPosition(x, size));
        return { x, hover: index, mouseMove: index, click: index, label: index };
      });

      expect(actual).toEqual(expected);
    });

    it('값이 모두 null 인 라벨은 건너뛰고 값이 있는 가장 가까운 점을 고른다', () => {
      const values = wave(size.count);
      values[10] = null;
      const chart = createChart({ seriesList: { s1: createLine(values) }, ...size });

      const near = cursors(size.width).filter((x) => {
        const position = axisPosition(x, size);
        return position > 9 && position < 11 && Math.abs(position - 10) > 1e-6;
      });

      expect(near.length).toBeGreaterThan(0);
      expect(near.map((x) => hoverIndex(chart, x))).toEqual(
        near.map((x) => (axisPosition(x, size) < 10 ? 9 : 11)),
      );
    });
  });

  it('null 라벨이 이어질 때 툴팁을 띄우는 범위는 그려진 위치로 정한다', () => {
    const size = { count: 31, width: 381 };
    const values = wave(size.count);
    values[10] = null;
    values[11] = null;
    const chart = createChart({ seriesList: { s1: createLine(values) }, ...size });
    const { data } = chart.seriesList.s1;

    // 평균 간격은 12.68px, 양옆 점은 152px·190px 에 그려진다(반올림 전 151.3px·189.4px).
    expect([data[9].xp, data[12].xp]).toEqual([152, 190]);
    expect([164, 165, 177, 178].map((x) => hoverIndex(chart, x))).toEqual([9, -1, -1, 12]);
  });

  it('막대와 함께 쓰는 선(combo)은 좁아진 그림 영역의 위치로 고른다', () => {
    const count = 30;
    const width = 379;
    const slot = width / count;
    const chart = createChart({
      seriesList: { s1: createLine(wave(count), { combo: true }) },
      count,
      width,
    });

    const actual = cursors(width).map((x) => hoverIndex(chart, x));
    const expected = cursors(width).map((x) =>
      Math.min(Math.floor((x - LEFT) / slot), count - 1),
    );

    expect(actual).toEqual(expected);
  });

  it('기준 시리즈가 막대이면 막대 중심으로 고른다', () => {
    const count = 20;
    const width = 200;
    const bars = Array.from({ length: count }, (_, i) => ({
      x: X_MIN + i * STEP,
      y: 50,
      o: 50,
      xp: LEFT + i * 10 + 3,
      yp: 100,
      w: 6,
      h: -50,
    }));
    const line = createLine(wave(count), { combo: true });
    const chart = createChart({
      seriesList: { bar: { type: 'bar', show: true, data: bars }, line },
      count,
      width,
    });

    cursors(width).forEach((x) => {
      const offset = [x, CURSOR_Y];
      const centers = bars.map((bar) => Math.abs(x - (bar.xp + bar.w / 2)));
      const nearest = centers.indexOf(Math.min(...centers));

      expect(chart.findClosestDataIndex(offset, ['bar', 'line'])).toBe(nearest);
      expect(clickIndex(chart, x)).toBe(nearest);
    });
  });
});
