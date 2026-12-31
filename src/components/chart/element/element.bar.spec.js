import { describe, it, expect } from 'vitest';
import Bar from './element.bar';
import tipModules from './element.tip';

const createBar = (overrides = {}) => {
  const bar = Object.create(Bar.prototype);
  Object.assign(bar, overrides);
  return bar;
};

const noop = () => {};
const makeCtx = () => ({
  save: noop,
  restore: noop,
  beginPath: noop,
  closePath: noop,
  fill: noop,
  fillRect: noop,
  stroke: noop,
  clip: noop,
  moveTo: noop,
  lineTo: noop,
  arcTo: noop,
  measureText: () => ({ width: 0 }),
});

const baseParam = (ctx) => ({
  ctx,
  chartRect: { x1: 0, x2: 100, y1: 0, y2: 100, chartWidth: 100, chartHeight: 100 },
  labelOffset: { left: 0, right: 0, top: 0, bottom: 0 },
  axesSteps: { x: [{ graphMin: 0, graphMax: 4 }], y: [{ graphMin: 0, graphMax: 100 }] },
  showIndex: 0,
  showSeriesCount: 1,
  isHorizontal: false,
  thickness: 1,
  cPadRatio: 0.2,
  borderRadius: 0,
});

const makeBar = (data) => {
  const bar = new Bar('s0', { color: '#000000' }, 0, false);
  bar.data = data;
  bar.xAxisIndex = 0;
  bar.yAxisIndex = 0;
  bar.show = true;
  return bar;
};

describe('Bar Element', () => {
  describe('calculateBarSize', () => {
    it('px 문자열을 파싱하여 크기를 반환한다', () => {
      const bar = createBar();
      expect(bar.calculateBarSize('30px', 50)).toBe(30);
    });

    it('px 값이 bArea보다 크면 bArea를 반환한다', () => {
      const bar = createBar();
      expect(bar.calculateBarSize('100px', 50)).toBe(50);
    });

    it('0~1 사이 숫자는 비율로 계산한다', () => {
      const bar = createBar();
      expect(bar.calculateBarSize(0.5, 100)).toBe(50);
    });

    it('비율 0은 0을 반환한다', () => {
      const bar = createBar();
      expect(bar.calculateBarSize(0, 100)).toBe(0);
    });

    it('비율 1은 전체 영역을 반환한다', () => {
      const bar = createBar();
      expect(bar.calculateBarSize(1, 100)).toBe(100);
    });

    it('유효하지 않은 값은 bArea를 반환한다', () => {
      const bar = createBar();
      expect(bar.calculateBarSize('auto', 80)).toBe(80);
      expect(bar.calculateBarSize(null, 80)).toBe(80);
      expect(bar.calculateBarSize(2, 80)).toBe(80);
    });
  });

  describe('isPointInBar', () => {
    it('바 영역 내 점은 true를 반환한다', () => {
      const bar = createBar();
      const barData = { xp: 10, yp: 50, w: 20, h: -30 };
      // bar: x 10~30, y 20~50
      expect(bar.isPointInBar([15, 40], barData)).toBe(true);
    });

    it('바 영역 밖 점은 false를 반환한다', () => {
      const bar = createBar();
      const barData = { xp: 10, yp: 50, w: 20, h: -30 };
      expect(bar.isPointInBar([5, 40], barData)).toBe(false);
      expect(bar.isPointInBar([35, 40], barData)).toBe(false);
    });
  });

  describe('findGraphData directHit 플래그', () => {
    // bar: x 10~30, y 20~50
    const barData = { xp: 10, yp: 50, w: 20, h: -30, index: 0 };

    const createBarWithData = () =>
      createBar({
        data: [barData],
        show: true,
        color: '#000',
        visibleStartIndex: 0,
        filteredCount: 1,
      });

    it('bar 박스 내부 클릭은 hit=true, directHit=true를 반환한다', () => {
      const bar = createBarWithData();
      const item = bar.findGraphData([15, 40], false, 0, true);
      expect(item.hit).toBe(true);
      expect(item.directHit).toBe(true);
    });

    it('bar 박스 밖 클릭은 hit=false, directHit=false를 반환한다', () => {
      const bar = createBarWithData();
      const item = bar.findGraphData([5, 40], false, 0, true);
      expect(item.hit).toBe(false);
      expect(item.directHit).toBe(false);
    });

    it('binarySearchBar 경로(findGraphRange)에서도 directHit를 세팅한다', () => {
      // useIndicatorOnLabel=false로 두면 findGraphRange → binarySearchBar 경로 진입
      const bar = createBarWithData();
      const item = bar.findGraphData([15, 40], false, undefined, false);
      expect(item.hit).toBe(true);
      expect(item.directHit).toBe(true);
    });

    it('binarySearchBar에서 x범위 밖 클릭은 directHit가 세팅되지 않는다', () => {
      // binarySearchBar는 inRange 조건을 만족해야 item이 세팅됨.
      // 범위 밖이면 초기값 { hit: false } 유지 (directHit 없음 = falsy).
      const bar = createBarWithData();
      const item = bar.findGraphData([50, 40], false, undefined, false);
      expect(item.hit).toBe(false);
      expect(item.directHit).toBeFalsy();
    });
  });

  describe('axis range 밖 데이터 — clamp 회귀 방지', () => {
    // commit 2a1c2d0c 가 도입한 _barValue / _baseValue 의 Math.min/max clamp 가 다시 들어오면
    // range 를 초과한 막대가 chart edge 까지 늘어지고 hover/tooltip 에 잡혀 회귀가 발생한다.
    // axis range 밖 값은 calculateY/X 가 null 을 반환하고, minimum* 보정에서도 제외돼야 한다.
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
      fillRect(x, y, w, h) { this.calls.push(['fillRect', x, y, w, h]); },
      createLinearGradient: () => ({ addColorStop() {} }),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
    });

    const drawVerticalBars = (
      data,
      { yMin = 0, yMax = 100, displayOverflow = false } = {},
    ) => {
      const bar = new Bar('s1', { interpolation: 'none' }, 0, false);
      bar.show = true;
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
          x: [{ graphMin: 0, graphMax: bar.data.length - 1 }],
          y: [{ graphMin: yMin, graphMax: yMax }],
        },
        isHorizontal: false,
        showIndex: 0,
        thickness: 'auto',
        showSeriesCount: 1,
        cPadRatio: 0,
        borderRadius: 0,
        displayOverflow,
      });
      return { bar, ctx };
    };

    it('값이 graphMax 를 초과한 막대는 h=null 로 세팅된다 (clamp 미적용)', () => {
      const { bar } = drawVerticalBars([
        { x: 0, y: 50 },
        { x: 1, y: 500 }, // graphMax(100) 초과
      ]);
      expect(bar.data[0].h).not.toBe(null);
      expect(bar.data[1].h).toBe(null);
    });

    it('값이 graphMin 미만인 막대도 h=null 로 세팅된다', () => {
      const { bar } = drawVerticalBars([
        { x: 0, y: 50 },
        { x: 1, y: -50 }, // graphMin(0) 미만
      ]);
      expect(bar.data[1].h).toBe(null);
    });

    it('range 밖 막대는 minimumBarHeight (-1/1) 로 덮어쓰이지 않는다', () => {
      const { bar } = drawVerticalBars([
        { x: 0, y: 50 },
        { x: 1, y: 500 },
      ]);
      expect(bar.data[1].h).not.toBe(-1);
      expect(bar.data[1].h).not.toBe(1);
    });

    it('range 밖 막대는 fillRect 가 음수/0 또는 null 폭/높이로 호출되어 시각적 영향이 없다', () => {
      const { ctx } = drawVerticalBars([
        { x: 0, y: 50 },
        { x: 1, y: 500 },
      ]);
      const fillRectsForOutOfRange = ctx.calls.filter(([op, , , , h]) => op === 'fillRect' && (h === null || h === 0));
      // axis range 밖 데이터의 fillRect 호출은 null h 또는 0 h 로 들어와 실제로 그려지지 않아야 함.
      expect(fillRectsForOutOfRange.length).toBeGreaterThanOrEqual(1);
    });

    describe('displayOverflow — 값 축(Y) 초과 경계 표시', () => {
      it('displayOverflow=true 면 값>graphMax 막대가 경계로 clamp 되어 h 가 non-null', () => {
        const { bar } = drawVerticalBars(
          [{ x: 0, y: 50 }, { x: 1, y: 500 }],
          { displayOverflow: true },
        );
        expect(bar.data[1].h).not.toBe(null);
      });

      it('displayOverflow=true 면 overflow 막대는 -1/1 minimum 이 아니라 경계 높이로 그려진다', () => {
        const { bar } = drawVerticalBars(
          [{ x: 0, y: 50 }, { x: 1, y: 500 }],
          { displayOverflow: true },
        );
        // graphMax(100) 경계까지 = 정상 막대 높이의 2배(50→100) 수준, 절댓값이 1보다 큼
        expect(Math.abs(bar.data[1].h)).toBeGreaterThan(1);
      });

      it('displayOverflow=false(기본)면 값>graphMax 는 h=null (숨김 유지)', () => {
        const { bar } = drawVerticalBars([{ x: 0, y: 50 }, { x: 1, y: 500 }]);
        expect(bar.data[1].h).toBe(null);
      });
    });
  });

  describe('null 데이터 안전 fall-through (회귀 가드)', () => {
    // bar 박스 비교는 null 좌표에서 NaN 으로 false fall-through.
    const nullBar = { xp: null, yp: null, w: null, h: null, o: null, index: 0 };
    const createBarWithNullData = () =>
      createBar({
        data: [nullBar],
        show: true,
        color: '#000',
        visibleStartIndex: 0,
        filteredCount: 1,
      });

    it('isPointInBar 는 null 박스 좌표에서 false 를 반환한다', () => {
      const bar = createBar();
      expect(bar.isPointInBar([40, 10], { xp: null, yp: null, w: null, h: null })).toBe(false);
    });

    it('dataIndex 분기(useIndicatorOnLabel=true) + null 데이터 → hit=false', () => {
      const bar = createBarWithNullData();
      const item = bar.findGraphData([40, 10], false, 0, true);
      expect(item.hit).toBe(false);
      expect(item.directHit).toBeFalsy();
    });

    it('binarySearchBar 경로(useIndicatorOnLabel=false) + null 데이터 → hit=false', () => {
      const bar = createBarWithNullData();
      const item = bar.findGraphData([40, 10], false, undefined, false);
      expect(item.hit).toBe(false);
      expect(item.directHit).toBeFalsy();
    });
  });

  /**
   * 기하/래스터 분리 회귀 가드 — computeGeometry(기하 패스)와 draw(래스터 패스)의 hit-test
   * 기하(xp/yp/w/h) 일관성을 검증한다.
   */
  describe('기하/래스터 분리 (computeGeometry ↔ draw)', () => {
    it('computeGeometry 단독으로 hit-test용 xp/yp/w/h + visibleStartIndex/filteredCount 가 채워진다', () => {
      const data = [
        { x: 0, y: 20, o: 20 },
        { x: 1, y: 50, o: 50 },
        { x: 2, y: 80, o: 80 },
      ];
      const bar = makeBar(data);
      bar.computeGeometry(baseParam(null)); // ctx 없이도 동작(그리기 없음)

      data.forEach((p) => {
        expect(typeof p.xp).toBe('number');
        expect(typeof p.yp).toBe('number');
        expect(typeof p.w).toBe('number');
        expect(typeof p.h).toBe('number');
      });
      expect(bar.visibleStartIndex).toBe(0);
      expect(bar.filteredCount).toBe(3);
      // 값이 클수록 막대 높이(|h|)가 커진다.
      expect(Math.abs(data[2].h)).toBeGreaterThan(Math.abs(data[0].h));
    });

    it('래스터 패스(draw)는 기하를 바꾸지 않는다 — computeGeometry 결과와 동일', () => {
      const data = [
        { x: 0, y: 20, o: 20 },
        { x: 1, y: 50, o: 50 },
        { x: 2, y: 80, o: 80 },
      ];
      const geomBar = makeBar(data.map((d) => ({ ...d })));
      geomBar.computeGeometry(baseParam(null));
      const expected = geomBar.data.map(({ xp, yp, w, h }) => ({ xp, yp, w, h }));

      const drawBar = makeBar(data.map((d) => ({ ...d })));
      drawBar.draw(baseParam(makeCtx()));
      const drawn = drawBar.data.map(({ xp, yp, w, h }) => ({ xp, yp, w, h }));

      expect(drawn).toEqual(expected);
    });

    it('update→hover 일관성: 데이터 갱신 후 다시 계산하면 막대 높이가 최신 데이터로 갱신된다', () => {
      const data = [
        { x: 0, y: 20, o: 20 },
        { x: 1, y: 50, o: 50 },
      ];
      const bar = makeBar(data);
      bar.computeGeometry(baseParam(null));
      const before = data[0].h;

      data[0].y = 90;
      data[0].o = 90;
      bar.computeGeometry(baseParam(null));

      expect(data[0].h).not.toBe(before);
      expect(Math.abs(data[0].h)).toBeGreaterThan(Math.abs(before));
    });
  });

  describe('좁은 칸', () => {
    const AREA = 500;

    /** 같은 칸에 놓이는 시리즈들을 그리고, 각 시리즈의 좌표와 실제 fillRect 인자를 함께 돌려준다. */
    const drawGroup = ({
      count, isHorizontal, seriesCount, isExistGrp, thickness, cPadRatio = 0, pixelRatio,
      start = 0, area = AREA,
    }) => {
      const valueAxis = { graphMin: 0, graphMax: 100 };
      const categoryAxis = { graphMin: 0, graphMax: count - 1 };

      return Array.from({ length: seriesCount }, (_, showIndex) => {
        const bar = makeBar(
          Array.from({ length: count }, (__, ix) =>
            (isHorizontal ? { x: 50, y: ix, o: 50 } : { x: ix, y: 50, o: 50 })),
        );
        bar.isExistGrp = isExistGrp;

        const rects = [];
        bar.draw({
          ...baseParam({ ...makeCtx(), fillRect: (...rect) => rects.push(rect) }),
          chartRect: {
            x1: start, x2: start + area, y1: start, y2: start + area, chartWidth: area, chartHeight: area,
          },
          axesSteps: {
            x: [isHorizontal ? valueAxis : categoryAxis],
            y: [isHorizontal ? categoryAxis : valueAxis],
          },
          isHorizontal,
          showIndex,
          showSeriesCount: seriesCount,
          thickness,
          cPadRatio,
          pixelRatio,
        });

        return { bar, rects };
      });
    };

    // 카테고리 축 방향의 [시작, 끝]. 가로 막대는 아래에서 위로 쌓이므로 바닥 기준 거리로 바꾼다.
    const getSpan = ({ xp, yp, w, h }, isHorizontal, start = 0, area = AREA) =>
      (isHorizontal ? [start + area - yp, start + area - (yp + h)] : [xp - start, xp - start + w]);

    const getTipPosition = (bar, { count, isHorizontal }, index) => {
      const valueAxis = { graphMin: 0, graphMax: 100 };
      const categoryAxis = { graphMin: 0, graphMax: count - 1 };
      bar.minMax = { maxDomain: index, maxDomainIndex: index, maxX: 50, maxY: 50 };

      return tipModules.calculateTipInfo.call(
        {
          options: { horizontal: isHorizontal, displayOverflow: false },
          chartRect: bar.chartRect,
          labelOffset: bar.labelOffset,
          axesSteps: {
            x: [isHorizontal ? valueAxis : categoryAxis],
            y: [isHorizontal ? categoryAxis : valueAxis],
          },
          lastTip: { pos: null, value: null, label: null },
          scrollbar: { x: {}, y: {} },
        },
        bar,
        'max',
        null,
      ).dp;
    };

    const slots = [
      { count: 250, slot: '2px' },
      { count: 144, slot: '3.47px' },
      { count: 125, slot: '4px' },
      { count: 122, slot: '4.10px' },
    ];
    const layouts = [
      { layout: '누적', seriesCount: 1, isExistGrp: true },
      { layout: '비누적 3개', seriesCount: 3, isExistGrp: false },
    ];
    const cases = [false, true].flatMap((isHorizontal) =>
      layouts.flatMap((layout) =>
        slots.flatMap((slot) =>
          [0.6, 1].map((thickness) => ({
            direction: isHorizontal ? '가로' : '세로',
            isHorizontal,
            thickness,
            ...layout,
            ...slot,
          })))));

    it.each(cases)(
      '$direction $layout, 칸 $slot, thickness $thickness — 막대 묶음의 중심이 칸 중심과 1px 이내다',
      (param) => {
        const group = drawGroup(param);
        const slotSize = AREA / param.count;

        const offsets = Array.from({ length: param.count }, (_, ix) => {
          const spans = group.map(({ bar }) => getSpan(bar.data[ix], param.isHorizontal));
          const start = Math.min(...spans.map(([from]) => from));
          const end = Math.max(...spans.map(([, to]) => to));
          return Math.abs((start + end) / 2 - slotSize * (ix + 0.5));
        });

        expect(Math.max(...offsets)).toBeLessThanOrEqual(1);
      },
    );

    it.each(cases)(
      '$direction $layout, 칸 $slot, thickness $thickness — 그린 사각형이 저장한 좌표와 같다',
      (param) => {
        drawGroup(param).forEach(({ bar, rects }) => {
          expect(rects).toHaveLength(param.count);
          expect(rects).toEqual(bar.data.map(({ xp, yp, w, h }) => [xp, yp, w, h]));
        });
      },
    );

    it.each([
      { direction: '세로', isHorizontal: false },
      { direction: '가로', isHorizontal: true },
    ])('$direction 막대의 팁이 좁은 칸에서도 막대 중심과 1px 이내다', ({ isHorizontal }) => {
      const count = 144;
      const [{ bar }] = drawGroup({
        count, isHorizontal, seriesCount: 1, isExistGrp: true, thickness: 0.6,
      });
      const lastIndex = count - 1;
      const dp = getTipPosition(bar, { count, isHorizontal }, lastIndex);

      const { xp, yp, w, h } = bar.data[lastIndex];
      const barCenter = isHorizontal ? yp + h / 2 : xp + w / 2;
      expect(Math.abs(dp - barCenter)).toBeLessThanOrEqual(1);
    });

    it.each(cases)(
      '$direction $layout, 칸 $slot, thickness $thickness — 막대 위의 커서를 놓치지 않는다',
      (param) => {
        drawGroup(param).forEach(({ bar }) => {
          // 값 50 은 그림 영역의 절반이다. 막대 길이 안쪽을 고정하고 카테고리 축을 1px 씩 훑는다.
          const pointsOnBar = Array.from({ length: AREA + 1 }, (_, pos) =>
            (param.isHorizontal ? [100, pos] : [pos, 400]),
          ).filter((point) => bar.data.some((item) => bar.isPointInBar(point, item)));
          const missed = pointsOnBar.filter(
            (point) => !bar.findGraphData(point, param.isHorizontal, undefined, false).hit,
          );

          expect(pointsOnBar.length).toBeGreaterThan(0);
          expect(missed).toEqual([]);
        });
      },
    );

    describe('화면 배율', () => {
      const single = { seriesCount: 1, isExistGrp: true };
      const directions = [
        { direction: '세로', isHorizontal: false },
        { direction: '가로', isHorizontal: true },
      ];
      const getCenterOffsets = (bar, { count, isHorizontal }) =>
        bar.data.map((item, ix) => {
          const [start, end] = getSpan(item, isHorizontal);
          return Math.abs((start + end) / 2 - (AREA / count) * (ix + 0.5));
        });

      it.each(directions.flatMap((direction) => [
        { ...direction, pixelRatio: 1, limit: 0.5 },
        { ...direction, pixelRatio: 2, limit: 0.25 },
        { ...direction, pixelRatio: 3, limit: 1 / 6 },
      ]))(
        '$direction 막대, 배율 $pixelRatio — 막대 중심과 칸 중심의 차이가 화면 픽셀 반 개 이내다',
        ({ limit, ...param }) => {
          [250, 144, 125].forEach((count) => {
            const [{ bar, rects }] = drawGroup({ ...single, ...param, count, thickness: 0.6 });

            expect(Math.max(...getCenterOffsets(bar, { ...param, count })))
              .toBeLessThanOrEqual(limit + 1e-9);
            expect(rects).toEqual(bar.data.map(({ xp, yp, w, h }) => [xp, yp, w, h]));
          });
        },
      );

      it.each(directions.flatMap((direction) =>
        [1, 1.25, 1.5, 2, 2.5, 3].map((pixelRatio) => ({ ...direction, pixelRatio }))))(
        '$direction 막대, 배율 $pixelRatio — thickness 1 인 막대 사이가 벌어지지 않는다',
        (param) => {
          [250, 183, 144, 125].forEach((count) => {
            const [{ bar }] = drawGroup({ ...single, ...param, count, thickness: 1 });
            const spans = bar.data.map((item) => getSpan(item, param.isHorizontal));
            const gaps = spans.slice(1).map(([start], ix) => start - spans[ix][1]);

            expect(Math.max(...gaps)).toBeLessThanOrEqual(1e-9);
          });
        },
      );

      it.each(directions.flatMap((direction) =>
        layouts.flatMap((layout) =>
          [1, 2, 3].map((pixelRatio) => ({ ...direction, ...layout, pixelRatio })))))(
        '$direction $layout, 배율 $pixelRatio — 첫 막대와 마지막 막대가 그림 영역 안에 있다',
        (param) => {
          [250, 183, 160, 144, 135, 125].forEach((count) => {
            const group = drawGroup({ ...param, count, thickness: 1 });
            const edges = group.flatMap(({ bar }) =>
              bar.data.flatMap((item) => getSpan(item, param.isHorizontal)));

            expect(Math.min(...edges)).toBeGreaterThanOrEqual(0);
            expect(Math.max(...edges)).toBeLessThanOrEqual(AREA);
            group.forEach(({ bar, rects }) => {
              expect(rects).toEqual(bar.data.map(({ xp, yp, w, h }) => [xp, yp, w, h]));
            });
          });
        },
      );

      it.each(directions.flatMap((direction) =>
        [2, 3].map((pixelRatio) => ({ ...direction, pixelRatio }))))(
        '$direction 막대, 배율 $pixelRatio — 그림 영역의 끝이 소수 px 여도 양 끝 막대가 칸과 팁에서 벗어나지 않는다',
        (param) => {
          const start = 37.3;
          [420.45, 330.2, 500.95].forEach((area) => {
            [120, 140, 204].forEach((count) => {
              const [{ bar }] = drawGroup({
                ...single, ...param, count, thickness: 1, start, area,
              });

              [0, count - 1].forEach((index) => {
                const { xp, yp, w, h } = bar.data[index];
                const [from, to] = getSpan(bar.data[index], param.isHorizontal, start, area);
                const barCenter = param.isHorizontal ? yp + h / 2 : xp + w / 2;
                const tip = getTipPosition(bar, { ...param, count }, index);

                expect(from).toBeGreaterThanOrEqual(-1e-9);
                expect(to).toBeLessThanOrEqual(area + 1e-9);
                expect(Math.abs((from + to) / 2 - (area / count) * (index + 0.5)))
                  .toBeLessThanOrEqual(0.5 + 1e-9);
                expect(Math.abs(tip - barCenter)).toBeLessThanOrEqual(1 + 1e-9);
              });
            });
          });
        },
      );

      it.each(directions)('$direction 막대, 배율 2 — 막대 위의 커서를 놓치지 않는다', (param) => {
        const [{ bar }] = drawGroup({ ...single, ...param, count: 183, thickness: 1, pixelRatio: 2 });
        const points = Array.from({ length: AREA * 2 + 1 }, (_, pos) =>
          (param.isHorizontal ? [100, pos / 2] : [pos / 2, 400]),
        ).filter((point) => bar.data.some((item) => bar.isPointInBar(point, item)));

        expect(points.length).toBeGreaterThan(0);
        expect(points.filter(
          (point) => !bar.findGraphData(point, param.isHorizontal, undefined, false).hit,
        )).toEqual([]);
      });

      it.each(directions.flatMap((direction) => [
        { ...direction, count: 122, pixelRatio: 2, reason: '칸이 4px 를 넘으면' },
        { ...direction, count: 144, pixelRatio: 0.5, reason: '배율이 1 보다 작으면' },
        { ...direction, count: 144, pixelRatio: undefined, reason: '배율을 넘기지 않으면' },
      ]))('$direction 막대, $reason 배율 1 과 같은 자리에 놓는다', (param) => {
        const [{ rects }] = drawGroup({ ...single, ...param, thickness: 0.6 });
        const [{ rects: expected }] = drawGroup({
          ...single, ...param, thickness: 0.6, pixelRatio: 1,
        });

        expect(rects).toHaveLength(param.count);
        expect(rects).toEqual(expected);
      });
    });

    it('칸이 4px 를 넘으면 cPadRatio 로 구한 여백을 그대로 둔다', () => {
      // 칸 5px, 비율 0.9 → 한쪽 여백 2.25px, 막대 폭 0.5px.
      const [{ bar }] = drawGroup({
        count: 100, isHorizontal: false, seriesCount: 1, isExistGrp: true, thickness: 'auto', cPadRatio: 0.9,
      });

      expect(bar.data[0].xp).toBe(2);
      expect(bar.data[0].w).toBeCloseTo(0.5);
    });
  });

  describe('findItems', () => {
    // baseParam 기하에서 막대 5개의 x 구간은 [2,18] [22,38] [42,58] [62,78] [82,98] 이다.
    const makeGeometry = (data) => {
      const bar = makeBar(data);
      bar.computeGeometry(baseParam(null));
      return bar;
    };

    const linearData = () => [
      { x: 0, y: 10, o: 10 },
      { x: 1, y: 20, o: 20 },
      { x: 2, y: 30, o: 30 },
      { x: 3, y: 40, o: 40 },
      { x: 4, y: 50, o: 50 },
    ];

    it('드래그 구간에 걸치기만 한 막대도 담는다', () => {
      const bar = makeGeometry(linearData());

      // [30,50] 은 [22,38]·[42,58] 을 각각 일부만 덮는다 — 완전히 든 막대는 하나도 없다.
      const items = bar.findItems({ xsp: 30, width: 20 });

      expect(items.map((item) => item.index)).toEqual([1, 2]);
    });

    it('구간 밖 막대는 담지 않는다', () => {
      const bar = makeGeometry(linearData());

      const items = bar.findItems({ xsp: 60, width: 20 });

      expect(items.map((item) => item.index)).toEqual([3]);
    });

    it('경계에 닿기만 해도 담는다', () => {
      const bar = makeGeometry(linearData());

      // [17,18] 은 첫 막대의 우측 경계(18)에만 닿는다.
      const items = bar.findItems({ xsp: 17, width: 1 });

      expect(items.map((item) => item.index)).toEqual([0]);
    });

    it('누적 막대는 누적 합(y)과 자기 값(o)을 함께 담는다', () => {
      const bar = makeGeometry([
        { x: 0, y: 30, o: 10, b: 20 },
        { x: 1, y: 20, o: 20 },
        { x: 2, y: 30, o: 30 },
        { x: 3, y: 40, o: 40 },
        { x: 4, y: 50, o: 50 },
      ]);

      // [0,20] 은 첫 막대([2,18])를 온전히 덮는다 — 겹침 규칙과 무관하게 값 계약만 검증한다.
      const [item] = bar.findItems({ xsp: 0, width: 20 });

      expect(item.y).toBe(30);
      expect(item.o).toBe(10);
    });

    it('숨긴 시리즈는 빈 배열을 반환한다', () => {
      const bar = makeGeometry(linearData());
      bar.show = false;

      expect(bar.findItems({ xsp: 0, width: 100 })).toEqual([]);
    });

    it('가로 막대는 빈 배열을 반환한다', () => {
      const bar = makeGeometry(linearData());
      bar.isHorizontal = true;

      expect(bar.findItems({ xsp: 0, width: 100 })).toEqual([]);
    });

    it('좌표가 없는(윈도우 밖) 포인트는 담지 않는다', () => {
      const bar = makeGeometry(linearData());
      bar.data.push({ x: 5, y: 60, o: 60 });

      const items = bar.findItems({ xsp: 0, width: 100 });

      expect(items).toHaveLength(5);
    });

    /**
     * 스크롤바 이동은 lightUpdate 라 xp 를 null 로 되돌리는 createDataSet 을 건너뛴다 —
     * 윈도우 밖 항목이 직전 렌더의 좌표를 들고 있어도 담기지 않아야 한다.
     */
    describe('윈도우 이동 후 잔여 좌표', () => {
      const windowParam = (minIndex, maxIndex) => ({
        ...baseParam(null),
        axesSteps: {
          x: [{ graphMin: 0, graphMax: 9, minIndex, maxIndex }],
          y: [{ graphMin: 0, graphMax: 100 }],
        },
      });

      const makeTenBars = () =>
        makeBar(
          Array.from({ length: 10 }, (_, ix) => ({ x: ix, y: 10 * (ix + 1), o: 10 * (ix + 1) })),
        );

      it('윈도우를 옮기면 이전 윈도우의 막대는 담지 않는다', () => {
        const bar = makeTenBars();
        bar.computeGeometry(windowParam(0, 4));
        bar.computeGeometry(windowParam(5, 9));

        const items = bar.findItems({ xsp: 0, width: 100 });

        expect(items.map((item) => item.index)).toEqual([5, 6, 7, 8, 9]);
      });

      it('아무것도 그리지 않는 (0, -1) 에서는 빈 배열을 반환한다', () => {
        const bar = makeTenBars();
        bar.computeGeometry(windowParam(0, 4));
        bar.computeGeometry(windowParam(0, -1));

        expect(bar.findItems({ xsp: 0, width: 100 })).toEqual([]);
      });
    });
  });
});
