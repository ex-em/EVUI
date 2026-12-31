import { describe, it, expect, vi, afterEach } from 'vitest';
import modules from './model.store';
import Util from '../helpers/helpers.util';

/**
 * model.store의 메서드들은 차트 인스턴스의 this에 바인딩되어 사용됨.
 * 테스트에서는 필요한 속성만 주입한 가짜 컨텍스트를 만들어 메서드를 직접 호출한다.
 */
const createStore = (seriesList, options = {}) =>
  Object.assign(Object.create(modules), {
    seriesList,
    options: { horizontal: false, ...options },
  });

/**
 * findGraphData mock을 만드는 헬퍼.
 * 실제 Bar/Line 클래스 대신 필요한 필드만 가진 객체를 리턴한다.
 */
const mockSeries = ({ type, data, hit = false, directHit = false, stackIndex = null }) => ({
  type,
  stackIndex,
  findGraphData: () => ({
    data,
    hit,
    directHit,
    index: data?.index ?? 0,
  }),
});

/**
 * dataIndex 인자에 반응하는 findGraphData mock.
 * 인덱스별 데이터 포인트 배열을 받아, dataIndex 가 주어지면 그 인덱스 포인트를,
 * 주어지지 않으면 "가장 가까운 non-null 포인트" (line binary-search 경로 근사) 를 반환한다.
 * show/data 속성을 포함해 로컬 nearest label 계산에 참여할 수 있다.
 */
const mockLineWithIndexedData = ({ points, hitIndex = null, directHitIndex = null }) => ({
  type: 'line',
  show: true,
  data: points,
  stackIndex: null,
  findGraphData: (offset, isHorizontal, dataIndex) => {
    if (typeof dataIndex === 'number') {
      const data = points[dataIndex] ?? null;
      return {
        data,
        hit: data && dataIndex === hitIndex,
        directHit: data && dataIndex === directHitIndex,
        index: dataIndex,
      };
    }
    const firstNonNullIdx = points.findIndex((p) => p && p.o !== null);
    if (firstNonNullIdx === -1) {
      return { data: null, hit: false, directHit: false, index: 0 };
    }
    return {
      data: points[firstNonNullIdx],
      hit: firstNonNullIdx === hitIndex,
      directHit: firstNonNullIdx === directHitIndex,
      index: firstNonNullIdx,
    };
  },
});

describe('model.store getHitItemByPosition', () => {
  describe('directHit 우선순위', () => {
    it('bar 박스 내부 클릭(directHit=true)은 좌표가 더 가까운 line(hit=true)보다 우선 선택된다', () => {
      // bar 시리즈: 클릭 좌표 [50, 100]에서 좀 떨어진 xp=10, yp=90 (박스 꼭짓점 기준)
      // line 시리즈: 클릭 좌표에 아주 가까운 xp=51, yp=101 (포인트 기준)
      // 기존 로직이면 line이 거리 기준 승자였음. directHit 도입 후 bar가 선택되어야 한다.
      const barSeries = mockSeries({
        type: 'bar',
        data: { x: 0, y: 10, xp: 10, yp: 90, o: 10, index: 0 },
        hit: true,
        directHit: true,
      });
      const lineSeries = mockSeries({
        type: 'line',
        data: { x: 0, y: 100, xp: 51, yp: 101, o: 100, index: 0 },
        hit: true,
        directHit: false,
      });

      const store = createStore({ bar1: barSeries, line1: lineSeries });
      const result = store.getHitItemByPosition([50, 100]);

      expect(result.sId).toBe('bar1');
      expect(result.type).toBe('bar');
    });

    it('여러 bar에 directHit가 겹치면 클릭 좌표에 가장 가까운 bar가 선택된다', () => {
      // 두 bar 모두 directHit=true. 거리 기준으로 더 가까운 쪽이 승자.
      const barFar = mockSeries({
        type: 'bar',
        data: { x: 0, y: 10, xp: 10, yp: 20, o: 10, index: 0 },
        hit: true,
        directHit: true,
      });
      const barNear = mockSeries({
        type: 'bar',
        data: { x: 0, y: 20, xp: 48, yp: 52, o: 20, index: 0 },
        hit: true,
        directHit: true,
      });

      const store = createStore({ far: barFar, near: barNear });
      const result = store.getHitItemByPosition([50, 50]);

      expect(result.sId).toBe('near');
    });

    it('같은 좌표에서 line 포인트 directHit는 bar 박스 directHit를 거리로 이긴다', () => {
      // combo 차트에서 line 포인트가 bar 박스 내부에 있어 둘 다 directHit인 경우.
      // bar.(xp,yp)는 박스 꼭짓점이라 클릭 좌표와 거리가 크고,
      // line.(xp,yp)는 포인트 중심이라 거의 0. 따라서 line이 이겨야 한다.
      const bar = mockSeries({
        type: 'bar',
        data: { x: 0, y: 10, xp: 30, yp: 20, o: 10, index: 0 },
        hit: true,
        directHit: true,
      });
      const line = mockSeries({
        type: 'line',
        data: { x: 0, y: 50, xp: 50, yp: 50, o: 50, index: 0 },
        hit: true,
        directHit: true,
      });

      const store = createStore({ bar, line });
      const result = store.getHitItemByPosition([50, 50]);

      expect(result.sId).toBe('line');
    });
  });

  describe('hit 없음 + directHit 없음', () => {
    it('값이 있는 hit=false 시리즈는 거리 기반 fallback 으로 선택된다', () => {
      // 클릭에 더 가까운 s1이 fallback 으로 잡히는지 확인.
      const s1 = mockSeries({
        type: 'bar',
        data: { x: 0, y: 10, xp: 990, yp: 990, o: 10, index: 0 },
        hit: false,
        directHit: false,
      });
      const s2 = mockSeries({
        type: 'line',
        data: { x: 0, y: 20, xp: 30, yp: 40, o: 20, index: 0 },
        hit: false,
      });

      const store = createStore({ s1, s2 });
      const result = store.getHitItemByPosition([1000, 1000]);

      expect(result.sId).toBe('s1');
    });
  });

  describe('일반 line 차트 회귀 방지', () => {
    it('directHit가 하나도 없는 경우 거리 기반으로 가장 가까운 hit 시리즈가 선택된다', () => {
      const lineFar = mockSeries({
        type: 'line',
        data: { x: 0, y: 10, xp: 10, yp: 10, o: 10, index: 0 },
        hit: true,
        directHit: false,
      });
      const lineNear = mockSeries({
        type: 'line',
        data: { x: 0, y: 20, xp: 49, yp: 51, o: 20, index: 0 },
        hit: true,
        directHit: false,
      });

      const store = createStore({ far: lineFar, near: lineNear });
      const result = store.getHitItemByPosition([50, 50]);

      expect(result.sId).toBe('near');
    });
  });

  describe('리턴 객체 형태', () => {
    it('dataIndex 키로 데이터 인덱스를 반환한다 (기존 maxIndex → dataIndex)', () => {
      const barSeries = mockSeries({
        type: 'bar',
        data: { x: 0, y: 10, xp: 10, yp: 20, o: 10, index: 3 },
        hit: true,
        directHit: true,
      });

      const store = createStore({ bar1: barSeries });
      const result = store.getHitItemByPosition([10, 20]);

      expect(result.dataIndex).toBe(3);
      expect(result.maxIndex).toBeUndefined();
    });
  });

  describe('fallback 등록 조건 — null 값 제외', () => {
    it('값(data.o)이 null인 첫 시리즈는 fallback 후보가 아니다', () => {
      // 같은 라벨에서 A는 값 없고 B만 값 있음. 어느 시리즈도 hit=false 인 빈 영역 클릭.
      // 기대: fallback 은 값이 존재하는 B.
      const noValueSeries = mockSeries({
        type: 'line',
        data: { x: '2026-01-01', y: null, o: null, xp: 100, yp: null, index: 2 },
        hit: false,
      });
      const valueSeries = mockSeries({
        type: 'line',
        data: { x: '2026-01-01', y: 50, o: 50, xp: 100, yp: 80, index: 2 },
        hit: false,
      });

      const store = createStore({ A: noValueSeries, B: valueSeries });
      const result = store.getHitItemByPosition([100, 200]);

      expect(result.sId).toBe('B');
      expect(result.value).toBe(50);
      expect(result.dataIndex).toBe(2);
    });

    it('두 시리즈 모두 값이 null이면 sId는 빈 문자열로 fallback도 없다', () => {
      const a = mockSeries({
        type: 'line',
        data: { x: '2026-01-01', y: null, o: null, xp: 100, yp: null, index: 1 },
        hit: false,
      });
      const b = mockSeries({
        type: 'line',
        data: { x: '2026-01-01', y: null, o: null, xp: 100, yp: null, index: 1 },
        hit: false,
      });

      const store = createStore({ A: a, B: b });
      const result = store.getHitItemByPosition([100, 200]);

      expect(result.sId).toBe('');
      expect(result.dataIndex).toBe(null);
    });

    it('값이 0인 시리즈도 fallback 후보에 포함된다 (0은 의미 있는 값)', () => {
      const zeroSeries = mockSeries({
        type: 'line',
        data: { x: '2026-01-01', y: 0, o: 0, xp: 100, yp: 250, index: 0 },
        hit: false,
      });
      const nullSeries = mockSeries({
        type: 'line',
        data: { x: '2026-01-01', y: null, o: null, xp: 100, yp: null, index: 0 },
        hit: false,
      });

      // nullSeries 가 먼저이지만 값이 없으니 fallback 은 zeroSeries.
      const store = createStore({ null1: nullSeries, zero1: zeroSeries });
      const result = store.getHitItemByPosition([100, 200]);

      expect(result.sId).toBe('zero1');
      expect(result.value).toBe(0);
    });
  });

  describe('fallback 거리 기반 선택', () => {
    it('두 시리즈 모두 값이 있고 hit=false일 때, 클릭 좌표에 더 가까운 시리즈가 선택된다', () => {
      const farSeries = mockSeries({
        type: 'line',
        data: { x: 'L1', y: 10, o: 10, xp: 50, yp: 100, index: 1 },
        hit: false,
      });
      const nearSeries = mockSeries({
        type: 'line',
        data: { x: 'L1', y: 50, o: 50, xp: 50, yp: 200, index: 1 },
        hit: false,
      });

      // 클릭 (50, 210) — near(거리 10) vs far(거리 110). 정의 순서상 far 가 먼저지만
      // 거리 기반이라 near 가 선택되어야 한다.
      const store = createStore({ far: farSeries, near: nearSeries });
      const result = store.getHitItemByPosition([50, 210]);

      expect(result.sId).toBe('near');
      expect(result.value).toBe(50);
    });

    it('bar+line combo: bar 위쪽 빈 영역 클릭 시, 박스 거리 기준으로 bar가 선택된다', () => {
      // line 포인트 yp=200, bar 박스 xp=40, yp=300, w=20, h=-200 → 박스 y [100, 300].
      // 클릭 (50, 50) — 바 상단 위쪽 빈 영역. 어느 쪽도 hit 아님.
      // 단순 (xp,yp) 거리로 재면 line 이 이김 (line 22500, bar 62600).
      // 박스 거리로 재면 bar 가 이김 (bar 2500, line 22500).
      const lineSeries = mockSeries({
        type: 'line',
        data: { x: 'L1', y: 30, o: 30, xp: 50, yp: 200, w: null, h: null, index: 1 },
        hit: false,
      });
      const barSeries = mockSeries({
        type: 'bar',
        data: { x: 'L1', y: 50, o: 50, xp: 40, yp: 300, w: 20, h: -200, index: 1 },
        hit: false,
      });

      const store = createStore({ series1: lineSeries, series2: barSeries });
      const result = store.getHitItemByPosition([50, 50]);

      expect(result.sId).toBe('series2');
      expect(result.type).toBe('bar');
    });

    it('null인 시리즈는 더 가까워도 fallback에서 제외된다 (값 가드 우선)', () => {
      const nullSeries = mockSeries({
        type: 'line',
        data: { x: 'L1', y: null, o: null, xp: 50, yp: 205, index: 1 },
        hit: false,
      });
      const valueSeries = mockSeries({
        type: 'line',
        data: { x: 'L1', y: 50, o: 50, xp: 50, yp: 100, index: 1 },
        hit: false,
      });

      const store = createStore({ nullOne: nullSeries, valueOne: valueSeries });
      const result = store.getHitItemByPosition([50, 210]);

      expect(result.sId).toBe('valueOne');
    });
  });

  describe('dataIndex 미지정 시 로컬 nearest 라벨 계산', () => {
    it('클릭 라벨에서 값이 null인 시리즈는 이웃 라벨의 값으로 잘못 선택되지 않는다', () => {
      // series1 의 index 1 만 null, series2 는 index 1 에 값 있음.
      // 클릭 좌표가 index 1 근처. 로컬 nearest 가 index 1 을 리턴 →
      // series1 은 null 로 제외 → series2 선택.
      const series1Points = [
        { x: 'L0', y: 20, o: 20, xp: 10, yp: 180, index: 0 },
        { x: 'L1', y: null, o: null, xp: 50, yp: null, index: 1 },
        { x: 'L2', y: 80, o: 80, xp: 90, yp: 120, index: 2 },
      ];
      const series2Points = [
        { x: 'L0', y: 10, o: 10, xp: 10, yp: 190, index: 0 },
        { x: 'L1', y: 30, o: 30, xp: 50, yp: 170, index: 1 },
        { x: 'L2', y: 50, o: 50, xp: 90, yp: 150, index: 2 },
      ];

      const store = createStore({
        series1: mockLineWithIndexedData({ points: series1Points }),
        series2: mockLineWithIndexedData({ points: series2Points }),
      });
      const result = store.getHitItemByPosition([50, 300]);

      expect(result.sId).toBe('series2');
      expect(result.value).toBe(30);
      expect(result.dataIndex).toBe(1);
    });

    it('두 시리즈 모두 null 인 라벨 클릭 시 nearest valid 라벨(이웃)을 반환한다 (hover/dblclick 일관성)', () => {
      // index 1 에서 두 시리즈 모두 null, 이웃 라벨 (0, 2) 에는 값 존재.
      // hasValidData 필터로 index 1 을 건너뛰고 nearest valid(index 0 또는 2)를 resolvedDataIndex 로 사용.
      // hover/dblclick 이 findClosestDataIndex 로 이웃 라벨을 반환하는 것과 동일한 동작.
      const points1 = [
        { x: 'L0', y: 20, o: 20, xp: 10, yp: 180, index: 0 },
        { x: 'L1', y: null, o: null, xp: 50, yp: null, index: 1 },
        { x: 'L2', y: 80, o: 80, xp: 90, yp: 120, index: 2 },
      ];
      const points2 = [
        { x: 'L0', y: 30, o: 30, xp: 10, yp: 170, index: 0 },
        { x: 'L1', y: null, o: null, xp: 50, yp: null, index: 1 },
        { x: 'L2', y: 70, o: 70, xp: 90, yp: 130, index: 2 },
      ];

      const store = createStore({
        series1: mockLineWithIndexedData({ points: points1 }),
        series2: mockLineWithIndexedData({ points: points2 }),
      });
      // 클릭 xp=50 → index 0(xp=10, dist=40)과 index 2(xp=90, dist=40) 동거리 → index 0 선택.
      // index 0 에서 series1(yp=180, dist²=6500)이 series2(yp=170, dist²=8000)보다 가까움.
      const result = store.getHitItemByPosition([50, 250]);

      expect(result.sId).not.toBe('');
      expect(result.dataIndex).not.toBe(null);
    });

    it('disableNullLabelSnap=true 면 모든 시리즈가 null 인 라벨도 그대로 반환한다', () => {
      // index 1 에서 두 시리즈 모두 null. 클릭 좌표는 xp=50 → index 1 이 가장 가깝다.
      // 기본 동작이라면 index 1 을 건너뛰고 nearest valid 로 snap 하지만,
      // disableNullLabelSnap=true 이면 index 1 그대로 반환 (sId='', value=0).
      const points1 = [
        { x: 'L0', y: 20, o: 20, xp: 10, yp: 180, index: 0 },
        { x: 'L1', y: null, o: null, xp: 50, yp: null, index: 1 },
        { x: 'L2', y: 80, o: 80, xp: 90, yp: 120, index: 2 },
      ];
      const points2 = [
        { x: 'L0', y: 30, o: 30, xp: 10, yp: 170, index: 0 },
        { x: 'L1', y: null, o: null, xp: 50, yp: null, index: 1 },
        { x: 'L2', y: 70, o: 70, xp: 90, yp: 130, index: 2 },
      ];

      const store = createStore({
        series1: mockLineWithIndexedData({ points: points1 }),
        series2: mockLineWithIndexedData({ points: points2 }),
      });
      const result = store.getHitItemByPosition([50, 250], false, undefined, false, true);

      expect(result.sId).toBe('');
      expect(result.value).toBeNull();
      expect(result.label).toBe('L1');
      expect(result.dataIndex).toBe(1);
    });

    it('차트 전체 데이터가 null 이면 empty 를 반환한다', () => {
      // 모든 라벨에서 모든 시리즈가 null → hasValidData 항상 false → resolvedDataIndex 미정 → empty.
      const points1 = [
        { x: 'L0', y: null, o: null, xp: 10, yp: null, index: 0 },
        { x: 'L1', y: null, o: null, xp: 50, yp: null, index: 1 },
      ];
      const points2 = [
        { x: 'L0', y: null, o: null, xp: 10, yp: null, index: 0 },
        { x: 'L1', y: null, o: null, xp: 50, yp: null, index: 1 },
      ];

      const store = createStore({
        series1: mockLineWithIndexedData({ points: points1 }),
        series2: mockLineWithIndexedData({ points: points2 }),
      });
      const result = store.getHitItemByPosition([50, 250]);

      expect(result.sId).toBe('');
      expect(result.dataIndex).toBe(null);
    });
  });

  describe('Fill(with null) 8라벨 × 2시리즈 — onClick 경로 회귀', () => {
    // FillWithNull.vue 데이터 모사. onClick 경로 인자로 호출.
    const buildSeries1Points = () => [
      { x: '01/01', y: 20, o: 20, xp: 0, yp: 160, index: 0 },
      { x: '01/02', y: 45, o: 45, xp: 20, yp: 110, index: 1 },
      { x: '01/03', y: null, o: null, xp: 40, yp: null, index: 2 },
      { x: '01/04', y: null, o: null, xp: 60, yp: null, index: 3 },
      { x: '01/05', y: 80, o: 80, xp: 80, yp: 40, index: 4 },
      { x: '01/06', y: 55, o: 55, xp: 100, yp: 90, index: 5 },
      { x: '01/07', y: null, o: null, xp: 120, yp: null, index: 6 },
      { x: '01/08', y: 50, o: 50, xp: 140, yp: 100, index: 7 },
    ];
    const buildSeries2Points = () => [
      { x: '01/01', y: 55, o: 55, xp: 0, yp: 90, index: 0 },
      { x: '01/02', y: 30, o: 30, xp: 20, yp: 140, index: 1 },
      { x: '01/03', y: 40, o: 40, xp: 40, yp: 120, index: 2 },
      { x: '01/04', y: null, o: null, xp: 60, yp: null, index: 3 },
      { x: '01/05', y: 45, o: 45, xp: 80, yp: 110, index: 4 },
      { x: '01/06', y: 25, o: 25, xp: 100, yp: 150, index: 5 },
      { x: '01/07', y: 65, o: 65, xp: 120, yp: 70, index: 6 },
      { x: '01/08', y: 40, o: 40, xp: 140, yp: 120, index: 7 },
    ];

    const createFillStore = () =>
      createStore({
        series1: mockLineWithIndexedData({ points: buildSeries1Points() }),
        series2: mockLineWithIndexedData({ points: buildSeries2Points() }),
      });

    it('01/03 (series1 만 null) 위쪽 빈 영역 클릭 → series2 선택, value=40', () => {
      const store = createFillStore();
      const result = store.getHitItemByPosition([40, 10], false, undefined, false, true);

      expect(result.sId).toBe('series2');
      expect(result.value).toBe(40);
      expect(result.dataIndex).toBe(2);
    });

    it('01/04 (둘 다 null) 위쪽 빈 영역 클릭 → sId="", label="01/04", dataIndex=3', () => {
      const store = createFillStore();
      const result = store.getHitItemByPosition([60, 10], false, undefined, false, true);

      expect(result.sId).toBe('');
      expect(result.label).toBe('01/04');
      expect(result.dataIndex).toBe(3);
    });

    it('01/04 (둘 다 null) 클릭 시 value 는 null 로 emit 된다', () => {
      // 0 강제 변환 시 "값이 0" 과 "값이 없음" 구분 불가.
      const store = createFillStore();
      const result = store.getHitItemByPosition([60, 10], false, undefined, false, true);

      expect(result.value).toBeNull();
    });

    it('01/07 (series1 만 null) 위쪽 빈 영역 클릭 → series2 선택, value=65', () => {
      const store = createFillStore();
      const result = store.getHitItemByPosition([120, 10], false, undefined, false, true);

      expect(result.sId).toBe('series2');
      expect(result.value).toBe(65);
      expect(result.dataIndex).toBe(6);
    });

    it('01/01 (둘 다 값) 위쪽 빈 영역 클릭 → 클릭 좌표에 가까운 쪽이 선택된다', () => {
      const store = createFillStore();
      const result = store.getHitItemByPosition([0, 85], false, undefined, false, true);

      expect(result.sId).toBe('series2');
      expect(result.value).toBe(55);
      expect(result.dataIndex).toBe(0);
    });
  });

  describe('area 차트 — null 시리즈는 후보에서 제외', () => {
    // area 차트(line + fill) 의 null 데이터 처리. hit detection 흐름은 동일하지만,
    // isExistGrp + linear interpolation 시 element.line.draw 가 null 데이터의 yp 를
    // baseline 으로 채우는 케이스가 있다. 그래도 o=null 이면 후보에서 제외되어야 한다.

    it('o=null 시리즈는 yp 가 baseline 으로 채워져도 fallback 후보에서 제외된다', () => {
      // isExistGrp + linear interpolation 모방: yp=100 (baseline) 으로 set 되었지만 o=null.
      // hasMeaningfulValue 체크(g = data.o || data.y)가 모두 null 이라 후보 미등록.
      const nullSeries = mockSeries({
        type: 'line',
        isExistGrp: true,
        interpolation: 'linear',
        data: { x: 'L0', y: null, o: null, xp: 50, yp: 100, index: 0 },
        hit: false,
      });
      const valueSeries = mockSeries({
        type: 'line',
        data: { x: 'L0', y: 50, o: 50, xp: 50, yp: 80, index: 0 },
        hit: false,
      });

      const store = createStore({ nullOne: nullSeries, valueOne: valueSeries });
      const result = store.getHitItemByPosition([50, 100]);

      expect(result.sId).toBe('valueOne');
      expect(result.value).toBe(50);
    });

    it('o=null 시리즈가 클릭 좌표에 더 가까워도(yp 직격) 값 있는 시리즈가 선택된다', () => {
      // 클릭 (50, 100). nullOne.yp=100 정확히 직격(거리 0), valueOne.yp=80 (거리 20).
      // 거리만 보면 nullOne 이 이기지만 hasMeaningfulValue=false 라 후보 미등록.
      const nullSeries = mockSeries({
        type: 'line',
        data: { x: 'L0', y: null, o: null, xp: 50, yp: 100, index: 0 },
        hit: false,
      });
      const valueSeries = mockSeries({
        type: 'line',
        data: { x: 'L0', y: 50, o: 50, xp: 50, yp: 80, index: 0 },
        hit: false,
      });

      const store = createStore({ nullOne: nullSeries, valueOne: valueSeries });
      const result = store.getHitItemByPosition([50, 100]);

      expect(result.sId).toBe('valueOne');
      expect(result.value).toBe(50);
    });
  });
});

describe('model.store getItem (selectLabel indicator 용)', () => {
  // selectLabel 시 chart.core.drawTip → getItem 결과가 element.tip 에 전달된다.
  // 모두 null 라벨에서 sId='' 이면 indicator 그리기가 skip 되므로 sId 를 보정해야 한다.

  const buildSeries = (points) => ({
    type: 'line',
    show: true,
    data: points,
    stackIndex: null,
    findGraphData: (offset, isHorizontal, dataIndex) => {
      if (typeof dataIndex === 'number') {
        const data = points[dataIndex] ?? null;
        return { data, hit: false, directHit: false, index: dataIndex };
      }
      return { data: null, hit: false, directHit: false, index: 0 };
    },
  });

  const buildFillStore = () => {
    const points1 = [
      { x: '01/01', y: 20, o: 20, xp: 0, yp: 160, index: 0 },
      { x: '01/02', y: 45, o: 45, xp: 20, yp: 110, index: 1 },
      { x: '01/03', y: null, o: null, xp: 40, yp: null, index: 2 },
      { x: '01/04', y: null, o: null, xp: 60, yp: null, index: 3 },
    ];
    const points2 = [
      { x: '01/01', y: 55, o: 55, xp: 0, yp: 90, index: 0 },
      { x: '01/02', y: 30, o: 30, xp: 20, yp: 140, index: 1 },
      { x: '01/03', y: 40, o: 40, xp: 40, yp: 120, index: 2 },
      { x: '01/04', y: null, o: null, xp: 60, yp: null, index: 3 },
    ];
    const store = createStore({
      series1: buildSeries(points1),
      series2: buildSeries(points2),
    });
    store.data = { labels: ['01/01', '01/02', '01/03', '01/04'] };
    return store;
  };

  it('모두 null 인 라벨(01/04) selectLabel → 첫 visible series 의 sId/label/dataIndex 가 보정된다', () => {
    const store = buildFillStore();
    const result = store.getItem({ dataIndex: [3] });

    expect(result).toHaveLength(1);
    expect(result[0]).not.toBeNull();
    expect(result[0].sId).toBe('series1');
    expect(result[0].label).toBe('01/04');
    expect(result[0].dataIndex).toBe(3);
  });

  it('일부 null 라벨(01/03) selectLabel → hit detection fallback 으로 series2 가 선택된다', () => {
    const store = buildFillStore();
    const result = store.getItem({ dataIndex: [2] });

    expect(result[0].sId).toBe('series2');
    expect(result[0].dataIndex).toBe(2);
  });
});

/**
 * createRealTimeScatterDataSet 의 시리즈 내부 (x,y) dedupe 회귀 테스트.
 * 같은 dataGroup 슬롯에 동일 (x,y) 가 두 번 들어오면 한 번만 push 되어야 한다.
 */
describe('model.store createRealTimeScatterDataSet (x,y) dedupe', () => {
  const SECOND = 1000;

  const buildRealTimeStore = (range = 5, options = {}, scatterIds = ['series1']) => {
    const store = Object.create(modules);
    Object.assign(store, {
      isInit: false,
      updateSeries: false,
      dataSet: {},
      options: { realTimeScatter: { range }, ...options },
      seriesInfo: { charts: { scatter: scatterIds } },
      seriesList: Object.fromEntries(scatterIds.map((id) => [id, {}])),
    });
    return store;
  };

  it('한 배치에 동일 (x,y) 가 N개 있어도 dataGroup 에는 한 번만 push 된다', () => {
    const store = buildRealTimeStore();
    const t = Math.floor(Date.now() / SECOND) * SECOND;

    store.createRealTimeScatterDataSet({
      series1: [
        { x: t, y: 10 },
        { x: t, y: 10 },
        { x: t, y: 10 },
        { x: t, y: 20 },
      ],
    });

    const groups = store.dataSet.series1.dataGroup;
    const totalPoints = groups.reduce((acc, g) => acc + g.data.length, 0);
    expect(totalPoints).toBe(2);
  });

  it('서로 다른 (x,y) 는 모두 push 된다', () => {
    const store = buildRealTimeStore();
    const t = Math.floor(Date.now() / SECOND) * SECOND;

    store.createRealTimeScatterDataSet({
      series1: [
        { x: t, y: 10 },
        { x: t, y: 20 },
        { x: t, y: 30 },
      ],
    });

    const groups = store.dataSet.series1.dataGroup;
    const totalPoints = groups.reduce((acc, g) => acc + g.data.length, 0);
    expect(totalPoints).toBe(3);
  });

  it('dataKeys Set 이 슬롯마다 생성되고 push 된 좌표를 보관한다', () => {
    const store = buildRealTimeStore();
    const t = Math.floor(Date.now() / SECOND) * SECOND;

    store.createRealTimeScatterDataSet({
      series1: [{ x: t, y: 10 }],
    });

    const groups = store.dataSet.series1.dataGroup;
    const slotWithData = groups.find((g) => g.data.length > 0);
    expect(slotWithData.dataKeys).toBeInstanceOf(Set);
    expect(slotWithData.dataKeys.has(`${t}|10`)).toBe(true);
  });

  it('윈도우 밖으로 밀려난 슬롯이 reset 되면 dataKeys 도 비워져 같은 좌표를 재 push 할 수 있다', () => {
    const store = buildRealTimeStore(3);
    const t0 = Math.floor(Date.now() / SECOND) * SECOND;

    // 1차 batch: (t0, 10) push
    store.createRealTimeScatterDataSet({ series1: [{ x: t0, y: 10 }] });
    const firstTotal = store.dataSet.series1.dataGroup.reduce((acc, g) => acc + g.data.length, 0);
    expect(firstTotal).toBe(1);

    // 2차 batch: 같은 (x,y) 재 push → 이미 슬롯에 있으니 무시
    store.createRealTimeScatterDataSet({ series1: [{ x: t0, y: 10 }] });
    const secondTotal = store.dataSet.series1.dataGroup.reduce((acc, g) => acc + g.data.length, 0);
    expect(secondTotal).toBe(1);

    // 3차 batch: 시간이 length 초 이상 지나 모든 슬롯 reset → 같은 (x,y) 재 push 가능
    const t1 = t0 + 10 * SECOND;
    store.createRealTimeScatterDataSet({ series1: [{ x: t1, y: 10 }] });
    const slotsAfterReset = store.dataSet.series1.dataGroup;
    const containsKey = slotsAfterReset.some((g) => g.dataKeys?.has(`${t1}|10`));
    expect(containsKey).toBe(true);
  });

  it('coordinateDedupe=false 일 때 동일 (x,y) 가 N개여도 모두 push 된다 (#2011 opt-out 보존)', () => {
    const store = buildRealTimeStore(5, { coordinateDedupe: false });
    const t = Math.floor(Date.now() / SECOND) * SECOND;

    store.createRealTimeScatterDataSet({
      series1: [
        { x: t, y: 10 },
        { x: t, y: 10 },
        { x: t, y: 10 },
        { x: t, y: 20 },
      ],
    });

    const groups = store.dataSet.series1.dataGroup;
    const totalPoints = groups.reduce((acc, g) => acc + g.data.length, 0);
    expect(totalPoints).toBe(4);
  });

  it('multi-series 면 push 된 point 에 좌표 키(k)를 캐시한다 (렌더 단계 재계산 제거)', () => {
    // configured scatter series 2개 이상이어야 cross-series dedupe 가 살아 element 가 k 를 읽는다.
    const store = buildRealTimeStore(5, {}, ['series1', 'series2']);
    const t = Math.floor(Date.now() / SECOND) * SECOND;

    store.createRealTimeScatterDataSet({ series1: [{ x: t, y: 10 }] });

    const groups = store.dataSet.series1.dataGroup;
    const point = groups.flatMap((g) => g.data).find((p) => p.y === 10);
    // 캐시 키는 draw 폴백이 쓰는 Util.coordinateKey 와 동일 포맷이어야 한다(lockstep 보장).
    expect(point.k).toBe(Util.coordinateKey(point.x, point.y));
  });

  it('단일 scatter series 면 dedupe on 이어도 k 를 저장하지 않는다 (canSkip → element 가 k 미사용)', () => {
    const store = buildRealTimeStore(5, {}, ['series1']);
    const t = Math.floor(Date.now() / SECOND) * SECOND;

    store.createRealTimeScatterDataSet({ series1: [{ x: t, y: 10 }] });

    const groups = store.dataSet.series1.dataGroup;
    const point = groups.flatMap((g) => g.data).find((p) => p.y === 10);
    expect(point.k).toBeUndefined();
  });

  it('coordinateDedupe=false 면 키를 캐시하지 않는다 (draw 가 키를 보지 않음)', () => {
    // multi-series 라 k 저장 게이트(series>1)는 통과 — 캐시 생략 사유는 오직 dedupe off.
    const store = buildRealTimeStore(5, { coordinateDedupe: false }, ['series1', 'series2']);
    const t = Math.floor(Date.now() / SECOND) * SECOND;

    store.createRealTimeScatterDataSet({ series1: [{ x: t, y: 10 }] });

    const groups = store.dataSet.series1.dataGroup;
    const point = groups.flatMap((g) => g.data).find((p) => p.y === 10);
    expect(point.k).toBeUndefined();
  });
});

/**
 * createRealTimeScatterDataSet 의 개별 series 만료 제거 회귀 테스트.
 * realTimeScatter 의 기본 동작으로(별도 옵션 없이) 가시 윈도우 밖으로 완전히 밀려나고 신규 점도 없는
 * series 를 즉시(grace 없음) 누적 저장소에서 제거하고, 나머지는 보존한다.
 * 데이터 레이어만 검증한다(seriesList 인스턴스 부활은 통합/문서 레벨).
 */
describe('model.store createRealTimeScatterDataSet 개별 series 만료 제거', () => {
  const SECOND = 1000;

  const buildStore = ({ range = 5, scatterIds = ['a', 'b', 'c'] }) => {
    const store = Object.create(modules);
    Object.assign(store, {
      isInit: false,
      updateSeries: false,
      dataSet: {},
      options: {
        realTimeScatter: { range },
        legend: {},
      },
      seriesInfo: { charts: { scatter: [...scatterIds] } },
      seriesList: Object.fromEntries(scatterIds.map((id) => [id, { show: true }])),
    });
    return store;
  };

  it('(a)범위 밖 + (b)신규 점 없음을 만족하는 즉시 해당 series 만 제거된다', () => {
    const store = buildStore({ range: 5 });
    const t0 = Math.floor(Date.now() / SECOND) * SECOND;

    // tick1: a,b,c 모두 점 → 3개 모두 보존
    store.createRealTimeScatterDataSet({
      a: [{ x: t0, y: 1 }],
      b: [{ x: t0, y: 2 }],
      c: [{ x: t0, y: 3 }],
    });
    expect(Object.keys(store.dataSet).sort()).toEqual(['a', 'b', 'c']);

    // tick2: a,b 만 6초 뒤로 전진(c 의 점은 윈도우 밖) / c 는 빈 배열 → (a)+(b) 즉시 만족 → c 제거
    store.createRealTimeScatterDataSet({
      a: [{ x: t0 + 6 * SECOND, y: 1 }],
      b: [{ x: t0 + 6 * SECOND, y: 2 }],
      c: [],
    });

    expect(store.dataSet.c).toBeUndefined();
    expect(store.dataSet.a).toBeDefined();
    expect(store.dataSet.b).toBeDefined();
    expect(store.seriesList.c).toBeUndefined();
    expect(store.seriesList.a).toBeDefined();
    expect(store.seriesInfo.charts.scatter).toEqual(['a', 'b']);
    expect(store.prunedRealTimeScatterSeries.has('c')).toBe(true);
  });

  it('데이터 틱에 키가 아예 없어도(빈 배열 아님) 동일하게 제거된다', () => {
    const store = buildStore({ range: 5 });
    const t0 = Math.floor(Date.now() / SECOND) * SECOND;

    store.createRealTimeScatterDataSet({
      a: [{ x: t0, y: 1 }],
      b: [{ x: t0, y: 2 }],
      c: [{ x: t0, y: 3 }],
    });
    // 이후 틱은 c 키 자체를 보내지 않는다 — (b) 는 !datas[c]?.length 로 판정하므로 동일하게 만료.
    store.createRealTimeScatterDataSet({
      a: [{ x: t0 + 6 * SECOND, y: 1 }],
      b: [{ x: t0 + 6 * SECOND, y: 2 }],
    });

    expect(store.dataSet.c).toBeUndefined();
    expect(store.dataSet.a).toBeDefined();
  });

  it('가시 범위 안에 점이 하나라도 있으면(=최근 점) 신규 점이 없어도 제거하지 않는다', () => {
    const store = buildStore({ range: 10 });
    const t0 = Math.floor(Date.now() / SECOND) * SECOND;

    store.createRealTimeScatterDataSet({
      a: [{ x: t0, y: 1 }],
      b: [{ x: t0, y: 2 }],
      c: [{ x: t0, y: 3 }],
    });

    // a,b 를 range(10s) 안에서만 전진 → c 의 t0 점이 여전히 윈도우 안 → (a) false → 보존
    for (let s = 1; s <= 5; s++) {
      store.createRealTimeScatterDataSet({
        a: [{ x: t0 + s * SECOND, y: 1 }],
        b: [{ x: t0 + s * SECOND, y: 2 }],
        c: [],
      });
    }

    expect(store.dataSet.c).toBeDefined();
    expect(store.seriesInfo.charts.scatter).toContain('c');
  });

  it('범위 밖이라도 이번 틱에 (오래된) 신규 점을 보내면(b=false) 제거하지 않는다', () => {
    const store = buildStore({ range: 5 });
    const t0 = Math.floor(Date.now() / SECOND) * SECOND;

    store.createRealTimeScatterDataSet({
      a: [{ x: t0, y: 1 }],
      b: [{ x: t0, y: 2 }],
      c: [{ x: t0, y: 3 }],
    });

    // a,b 는 전진하여 c 의 점이 윈도우 밖((a) true)이 되지만, c 는 같은 틱에 (오래된) 점을 보낸다.
    // 활성 series 로 보고 보존해야 한다((b) false).
    store.createRealTimeScatterDataSet({
      a: [{ x: t0 + 6 * SECOND, y: 1 }],
      b: [{ x: t0 + 6 * SECOND, y: 2 }],
      c: [{ x: t0, y: 3 }],
    });

    expect(store.dataSet.c).toBeDefined();
    expect(store.seriesInfo.charts.scatter).toContain('c');
  });

  it('별도 옵션(expire) 없이 realTimeScatter 기본 동작으로 만료 제거된다', () => {
    // options.realTimeScatter 에 range 만 있고 expire 설정이 전혀 없어도 제거되어야 한다.
    const store = buildStore({ range: 5 });
    expect(store.options.realTimeScatter.expire).toBeUndefined();
    const t0 = Math.floor(Date.now() / SECOND) * SECOND;

    store.createRealTimeScatterDataSet({
      a: [{ x: t0, y: 1 }],
      b: [{ x: t0, y: 2 }],
      c: [{ x: t0, y: 3 }],
    });
    store.createRealTimeScatterDataSet({
      a: [{ x: t0 + 6 * SECOND, y: 1 }],
      b: [{ x: t0 + 6 * SECOND, y: 2 }],
      c: [],
    });

    expect(store.dataSet.c).toBeUndefined();
    expect(store.prunedRealTimeScatterSeries.has('c')).toBe(true);
  });

  it('제거된 series 는 가드 때문에 신규 점이 와도 데이터 레이어에서 재생성되지 않는다', () => {
    const store = buildStore({ range: 5 });
    const t0 = Math.floor(Date.now() / SECOND) * SECOND;

    store.createRealTimeScatterDataSet({
      a: [{ x: t0, y: 1 }],
      b: [{ x: t0, y: 2 }],
      c: [{ x: t0, y: 3 }],
    });
    store.createRealTimeScatterDataSet({
      a: [{ x: t0 + 6 * SECOND, y: 1 }],
      b: [{ x: t0 + 6 * SECOND, y: 2 }],
      c: [],
    });
    expect(store.dataSet.c).toBeUndefined();

    // c 키에 신규 점이 와도 prunedRealTimeScatterSeries 가드가 메인 루프에서 skip → 재생성 안 됨.
    store.createRealTimeScatterDataSet({
      a: [{ x: t0 + 8 * SECOND, y: 1 }],
      b: [{ x: t0 + 8 * SECOND, y: 2 }],
      c: [{ x: t0 + 8 * SECOND, y: 3 }],
    });
    expect(store.dataSet.c).toBeUndefined();

    // 부활(가드 해제, reconcileSeriesSet 가 하는 일)을 시뮬레이션하면 다시 누적된다.
    store.prunedRealTimeScatterSeries.delete('c');
    store.createRealTimeScatterDataSet({
      a: [{ x: t0 + 9 * SECOND, y: 1 }],
      b: [{ x: t0 + 9 * SECOND, y: 2 }],
      c: [{ x: t0 + 9 * SECOND, y: 3 }],
    });
    expect(store.dataSet.c).toBeDefined();
  });

  // 렌더 좌단은 fromTime + 1000(= 링이 보유하는 가장 오래된 버킷)이다. 가시 점이 0개가 된 그 틱에
  // 제거해야 외부 범례(대시보드 범례 등)와 차트 범례가 같은 틱에 비워진다.
  // 회귀: 조건이 `ds.toTime < windowStart` 면 마지막 점이 좌단 왼쪽으로 나간 뒤에도 한 틱 더 남는다.
  it('마지막 값이 렌더 좌단 밖으로 밀려난 그 틱에 제거된다(경계, 한 틱 지연 없음)', () => {
    const store = buildStore({ range: 10 });
    const t0 = Math.floor(Date.now() / SECOND) * SECOND;

    store.createRealTimeScatterDataSet({
      a: [{ x: t0, y: 1 }],
      b: [{ x: t0, y: 2 }],
      c: [{ x: t0, y: 3 }],
    });

    // +9s: 좌단이 t0 라 c 의 점이 아직 가시 → 보존
    for (let s = 1; s <= 9; s++) {
      store.createRealTimeScatterDataSet({
        a: [{ x: t0 + s * SECOND, y: 1 }],
        b: [{ x: t0 + s * SECOND, y: 2 }],
        c: [],
      });
    }
    expect(store.dataSet.c).toBeDefined();

    // +10s: 좌단이 t0+1s 로 이동해 c 의 점이 밖 → 같은 틱에 제거
    store.createRealTimeScatterDataSet({
      a: [{ x: t0 + 10 * SECOND, y: 1 }],
      b: [{ x: t0 + 10 * SECOND, y: 2 }],
      c: [],
    });
    expect(store.dataSet.c).toBeUndefined();
    expect(store.seriesInfo.charts.scatter).toEqual(['a', 'b']);
  });

  // (b)는 "이번 틱에 점을 보냈는가"만 본다 — y 값 유무는 보지 않는다. 축 우측단 유지용으로 y=null 만
  // 보내는 소비자가 있어서다(SPEC.md "y=null 경계 패딩은 활성 신호다").
  // 회귀: 만료 판정을 "값 있는 점(finite y)" 기준(lastValueTime)으로 되돌리면 패딩 series 가 제거된다.
  it('y=null 축 패딩만 보내는 series 는 range 를 넘겨도 보존된다', () => {
    const store = buildStore({ range: 5, scatterIds: ['a', 'pad'] });
    const t0 = Math.floor(Date.now() / SECOND) * SECOND;

    store.createRealTimeScatterDataSet({
      a: [{ x: t0, y: 1 }],
      pad: [{ x: t0, y: 2 }],
    });

    // pad 는 이후 값 없이 축 패딩만 보낸다 → range(5s) 를 넘겨도 (b) 가 false 라 보존.
    for (let s = 1; s <= 8; s++) {
      store.createRealTimeScatterDataSet({
        a: [{ x: t0 + s * SECOND, y: 1 }],
        pad: [{ x: t0 + s * SECOND, y: null }],
      });
    }

    expect(store.dataSet.pad).toBeDefined();
    expect(store.seriesInfo.charts.scatter).toContain('pad');
  });

  // 렌더 윈도우(series.minMax.maxX)는 prune 윈도우(globalToTime = max toTime)와 같은 기준이어야 한다.
  // 회귀: minMaxValues.toTime 이 마지막 처리 키의 toTime 으로 덮어써지면(last-write-wins), 죽은(stale)
  // series 가 마지막 키이고 아직 prune 전이면, 살아있는 series 의 maxX 가 그 stale 시각에 묶여 축이 freeze 된다.
  it('생존 series 의 maxX 는 stale 마지막 키가 아니라 전역 max toTime 을 따른다', () => {
    const store = buildStore({ range: 10 });
    const t0 = Math.floor(Date.now() / SECOND) * SECOND;

    store.createRealTimeScatterDataSet({
      a: [{ x: t0, y: 1 }],
      b: [{ x: t0, y: 2 }],
      c: [{ x: t0, y: 3 }],
    });

    // a,b 만 +3s 전진(range 10 안이라 c 는 아직 prune 안 됨), c 는 빈 배열이면서 마지막 키.
    store.createRealTimeScatterDataSet({
      a: [{ x: t0 + 3 * SECOND, y: 1 }],
      b: [{ x: t0 + 3 * SECOND, y: 2 }],
      c: [],
    });

    // c 는 아직 누적 저장소에 남아 있다(prune 전).
    expect(store.dataSet.c).toBeDefined();
    // 축 우측단은 전역 max(t0+3s)여야 한다 — c 의 stale toTime(t0)이 아니라.
    expect(store.seriesList.a.minMax.maxX.valueOf()).toBe(t0 + 3 * SECOND);
    expect(store.seriesList.b.minMax.maxX.valueOf()).toBe(t0 + 3 * SECOND);
  });
});

/**
 * realTimeScatter 기준 시각(toTime)은 실제 점이 준 최신 시각 아래로 되돌아가지 않는다(#2346).
 * 늦게 도착한 옛 배치가 toTime 을 되돌리면 다음 배치의 gap 이 그만큼 부풀어 좌단 버킷이 일찍 비워진다.
 * 리셋은 그 하한을 풀어, 시각이 정당하게 뒤로 가는 경우에도 차트가 멈추지 않게 한다.
 */
describe('model.store createRealTimeScatterDataSet 기준 시각 역행 방지 · 리셋 재설정', () => {
  const SECOND = 1000;
  const T = 1_700_000_000_000;

  const buildStore = ({ range = 300, scatterIds = ['s1'] } = {}) => {
    const store = Object.create(modules);
    Object.assign(store, {
      isInit: false,
      updateSeries: false,
      dataSet: {},
      options: { realTimeScatter: { range }, legend: {} },
      seriesInfo: { charts: { scatter: [...scatterIds] } },
      seriesList: Object.fromEntries(scatterIds.map((id) => [id, { show: true }])),
    });
    return store;
  };

  const pointXs = (store, sId) =>
    store.dataSet[sId].dataGroup.flatMap((g) => g.data).map((p) => p.x);
  const maxX = (store, sId) => store.seriesList[sId].minMax.maxX.valueOf();

  afterEach(() => {
    vi.useRealTimers();
  });

  it('옛 배치가 와도 축 우측단이 되돌아가지 않고, 이후 배치에서 창 안의 점이 보존된다', () => {
    const store = buildStore();

    store.createRealTimeScatterDataSet({
      s1: [
        { x: T + 41 * SECOND, y: 1 },
        { x: T + 100 * SECOND, y: 2 },
      ],
    });
    store.createRealTimeScatterDataSet({ s1: [{ x: T + 40 * SECOND, y: 3 }] });
    expect(maxX(store, 's1')).toBe(T + 100 * SECOND);

    // 창(range 300)은 T+41 ~ T+340 — T+41·T+100 은 남고 T+40 만 밀려나야 한다.
    store.createRealTimeScatterDataSet({ s1: [{ x: T + 340 * SECOND, y: 4 }] });
    expect(pointXs(store, 's1').sort((a, b) => a - b)).toEqual([
      T + 41 * SECOND,
      T + 100 * SECOND,
      T + 340 * SECOND,
    ]);
  });

  it('창에 하나도 못 들어갈 만큼 과거인 배치는 시각 이동으로 보고 기준을 다시 잡는다(미래 이상치 회복)', () => {
    const store = buildStore();

    store.createRealTimeScatterDataSet({ s1: [{ x: T + 100 * SECOND, y: 1 }] });
    store.createRealTimeScatterDataSet({ s1: [{ x: T + 100000 * SECOND, y: 2 }] });
    store.createRealTimeScatterDataSet({ s1: [{ x: T + 101 * SECOND, y: 3 }] });
    store.createRealTimeScatterDataSet({ s1: [{ x: T + 102 * SECOND, y: 4 }] });

    expect(maxX(store, 's1')).toBe(T + 102 * SECOND);
    expect(pointXs(store, 's1')).toEqual(
      expect.arrayContaining([T + 101 * SECOND, T + 102 * SECOND]),
    );
  });

  it('점 없는 배치가 채운 fallback 시각(Date.now)은 하한이 되지 않는다', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T + 3600 * SECOND);
    const store = buildStore();

    store.createRealTimeScatterDataSet({ s1: [] });
    store.createRealTimeScatterDataSet({ s1: [{ x: T + 10 * SECOND, y: 1 }] });

    expect(maxX(store, 's1')).toBe(T + 10 * SECOND);
    expect(pointXs(store, 's1')).toEqual([T + 10 * SECOND]);
  });

  it('빈 문자열 키에 창보다 오래된 배치가 와도 같은 틱의 다른 series 는 반영된다', () => {
    const store = buildStore({ range: 10, scatterIds: ['', 'a'] });

    store.createRealTimeScatterDataSet({
      '': [{ x: T + 100 * SECOND, y: 1 }],
      a: [{ x: T + 100 * SECOND, y: 1 }],
    });
    store.createRealTimeScatterDataSet({
      '': [{ x: T + 50 * SECOND, y: 2 }],
      a: [{ x: T + 101 * SECOND, y: 2 }],
    });

    expect(pointXs(store, 'a').sort((x, y) => x - y)).toEqual([T + 100 * SECOND, T + 101 * SECOND]);
    expect(maxX(store, 'a')).toBe(T + 101 * SECOND);
  });

  it('리셋 후에는 이전보다 과거 시각의 배치가 새 기준이 되고, 리셋 전 점은 남지 않는다', () => {
    const store = buildStore();

    store.createRealTimeScatterDataSet({ s1: [{ x: T + 100 * SECOND, y: 1 }] });
    store.resetRealTimeScatterDataSet();
    store.createRealTimeScatterDataSet({ s1: [{ x: T - 500 * SECOND, y: 2 }] });

    expect(maxX(store, 's1')).toBe(T - 500 * SECOND);
    expect(pointXs(store, 's1')).toEqual([T - 500 * SECOND]);
  });

  it('리셋 뒤 점 없이 키만 남은 series 가 있어도 축 우측단은 점을 받은 series 를 따른다', () => {
    const store = buildStore({ scatterIds: ['s1', 's2'] });

    store.createRealTimeScatterDataSet({
      s1: [{ x: T + 100 * SECOND, y: 1 }],
      s2: [{ x: T + 100 * SECOND, y: 1 }],
    });
    store.resetRealTimeScatterDataSet();
    store.createRealTimeScatterDataSet({ s1: [{ x: T - 500 * SECOND, y: 2 }], s2: [] });

    expect(maxX(store, 's1')).toBe(T - 500 * SECOND);
  });

  it('만료 판정도 같은 우측단을 써서, 그 창 안의 series 는 신규 점이 없어도 남는다', () => {
    const store = buildStore({ scatterIds: ['s1', 's2'] });

    store.createRealTimeScatterDataSet({
      s1: [{ x: T + 100 * SECOND, y: 1 }],
      s2: [{ x: T + 100 * SECOND, y: 1 }],
    });
    store.resetRealTimeScatterDataSet();
    store.createRealTimeScatterDataSet({ s1: [{ x: T - 500 * SECOND, y: 2 }], s2: [] });
    store.createRealTimeScatterDataSet({ s1: [], s2: [] });

    expect(store.dataSet.s1).toBeDefined();
  });

  it('처리한 키가 없는 배치(data: {})면 누적 저장소 전체로 우측단을 잡는다', () => {
    const store = buildStore();

    store.createRealTimeScatterDataSet({ s1: [{ x: T + 100 * SECOND, y: 1 }] });
    store.createRealTimeScatterDataSet({});

    expect(maxX(store, 's1')).toBe(T + 100 * SECOND);
    expect(store.seriesList.s1.minMax.minX.valueOf()).toBe(T - 199 * SECOND);
  });

  it('처리한 키가 없는 배치(data: {})도 Y 범위를 링 기준으로 유지한다', () => {
    const store = buildStore();

    store.createRealTimeScatterDataSet({ s1: [{ x: T + 100 * SECOND, y: 50 }] });
    store.createRealTimeScatterDataSet({});

    expect(store.seriesList.s1.minMax.minY).toBe(50);
    expect(store.seriesList.s1.minMax.maxY).toBe(50);
  });

  it('점을 받은 series 가 하나도 없으면 만료 판정도 전 series 기준이다(종전 동작)', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T);
    const store = buildStore({ scatterIds: ['a', 'b'] });

    store.createRealTimeScatterDataSet({ a: [] });
    vi.setSystemTime(T + 400 * SECOND);
    store.createRealTimeScatterDataSet({ a: [], b: [] });

    expect(store.dataSet.a).toBeUndefined();
    expect(store.dataSet.b).toBeDefined();
  });

  it('점을 받은 series 가 하나도 없으면(리셋 직후) 우측단은 전 series 기준을 유지한다', () => {
    const store = buildStore();

    store.createRealTimeScatterDataSet({ s1: [{ x: T + 100 * SECOND, y: 1 }] });
    store.resetRealTimeScatterDataSet();
    store.createRealTimeScatterDataSet({ s1: [] });

    expect(maxX(store, 's1')).toBe(T + 100 * SECOND);
  });

  it('리셋 직후 첫 배치에 빠진 series 를 즉시 만료 제거하지 않는다(리셋 전과 동일)', () => {
    const store = buildStore({ scatterIds: ['a', 'b'] });

    store.createRealTimeScatterDataSet({
      a: [{ x: T, y: 1 }],
      b: [{ x: T, y: 2 }],
    });
    store.resetRealTimeScatterDataSet();
    store.createRealTimeScatterDataSet({ a: [{ x: T + SECOND, y: 1 }] });

    expect(store.dataSet.b).toBeDefined();
  });
});

describe('model.store createDataSet stack (누적 top 기반)', () => {
  /**
   * 세로 스택 막대 그룹 컨텍스트를 만든다.
   * series: [{ id, data, show?, passingValue? }] (스택 순서대로 = bottom→top)
   */
  const buildStackStore = (series, options = {}) => {
    const seriesList = {};
    const rawData = {};
    series.forEach((s, idx) => {
      seriesList[s.id] = {
        data: [],
        passingValue: s.passingValue ?? null,
        interpolation: null,
        isExistGrp: true,
        isOverlapping: false,
        groupIndex: 0,
        stackIndex: idx, // bottom(0) → addSeriesDS, 그 위는 addSeriesStackDS
        show: s.show ?? true,
        xAxisIndex: 0,
        yAxisIndex: 0,
      };
      rawData[s.id] = s.data;
    });

    const store = Object.assign(Object.create(modules), {
      seriesList,
      options: { horizontal: false, sunburst: false, ...options },
      seriesInfo: { charts: { bar: series.map((s) => s.id) } },
    });

    return { store, seriesList, rawData };
  };

  const ys = (series) => series.data.map((p) => p.y);
  const bs = (series) => series.data.map((p) => p.b);

  it('정상 값은 아래 시리즈의 누적 top 위에 쌓인다', () => {
    const { store, seriesList, rawData } = buildStackStore([
      { id: 's0', data: [10, 1, 5] },
      { id: 's1', data: [20, 30, 2] },
      { id: 's2', data: [5, 5, 5] },
    ]);

    store.createDataSet(rawData, [0, 1, 2]);

    expect(ys(seriesList.s0)).toEqual([10, 1, 5]);
    expect(ys(seriesList.s1)).toEqual([30, 31, 7]); // base + 값
    expect(ys(seriesList.s2)).toEqual([35, 36, 12]);
    expect(bs(seriesList.s2)).toEqual([30, 31, 7]); // 각 포인트의 base = 아래 누적 top
  });

  it('아래 시리즈가 null 인 라벨에서는 그 자리를 건너뛰고 다음 유효 base 위에 쌓인다', () => {
    const { store, seriesList, rawData } = buildStackStore([
      { id: 's0', data: [10, null, 5] }, // i1 null
      { id: 's1', data: [20, 30, null] }, // i2 null
      { id: 's2', data: [5, 5, 5] },
    ]);

    store.createDataSet(rawData, [0, 1, 2]);

    // s1 i1: s0 가 null → baseline(0) 위에 쌓임
    expect(seriesList.s1.data[1].b).toBe(0);
    expect(seriesList.s1.data[1].y).toBe(30);
    // s2 i2: s1 이 null → s0(=5) 위에 쌓임 (s1 자리를 건너뜀)
    expect(seriesList.s2.data[2].b).toBe(5);
    expect(seriesList.s2.data[2].y).toBe(10);
  });

  describe.each([
    { direction: '세로', horizontal: false, valueAxis: 'y', labelAxis: 'x' },
    { direction: '가로', horizontal: true, valueAxis: 'x', labelAxis: 'y' },
  ])('$direction 막대의 누적 객체 값', ({ horizontal, valueAxis, labelAxis }) => {
    const positions = (series) => series.data.map((point) => point[valueAxis]);

    it('위층의 객체 값이 숫자처럼 쌓이고 축 최댓값에도 반영된다', () => {
      const { store, seriesList, rawData } = buildStackStore(
        [
          { id: 's0', data: [3, 4] },
          { id: 's1', data: [5, { value: 6, color: '#f00' }] },
        ],
        { horizontal },
      );

      store.createDataSet(rawData, [0, 1]);

      expect(positions(seriesList.s1)).toEqual([8, 10]);
      expect(bs(seriesList.s1)).toEqual([3, 4]);
      expect(seriesList.s1.data[1]).toMatchObject({ [labelAxis]: 1, o: 6, dataColor: '#f00' });
      expect(store.getStoreMinMax()[valueAxis][0].max).toBe(10);

      rawData.s1[1] = 6;
      store.createDataSet(rawData, [0, 1]);

      expect(positions(seriesList.s1)).toEqual([8, 10]);
      expect(bs(seriesList.s1)).toEqual([3, 4]);
      expect(store.getStoreMinMax()[valueAxis][0].max).toBe(10);
    });

    it('가운데 층의 객체 값을 그 위 시리즈도 이어서 쌓는다', () => {
      const { store, seriesList, rawData } = buildStackStore(
        [
          { id: 's0', data: [3, 4] },
          { id: 's1', data: [5, { value: 6 }] },
          { id: 's2', data: [2, 2] },
        ],
        { horizontal },
      );

      store.createDataSet(rawData, [0, 1]);

      expect(positions(seriesList.s1)).toEqual([8, 10]);
      expect(positions(seriesList.s2)).toEqual([10, 12]);
      expect(bs(seriesList.s2)).toEqual([8, 10]);
    });

    it('양수, 음수, 0을 객체 값의 부호에 맞춰 쌓는다', () => {
      const { store, seriesList, rawData } = buildStackStore(
        [
          { id: 's0', data: [-4, 3, -2, { value: 4 }] },
          { id: 's1', data: [{ value: 6 }, { value: -2 }, { value: -3 }, { value: 0 }] },
          { id: 's2', data: [1, 1, 1, 1] },
        ],
        { horizontal },
      );

      store.createDataSet(rawData, [0, 1, 2, 3]);

      expect(positions(seriesList.s1)).toEqual([6, -2, -5, 4]);
      expect(bs(seriesList.s1)).toEqual([0, 0, -2, 4]);
      expect(positions(seriesList.s2)).toEqual([7, 4, 1, 5]);
    });

    it('{ value: null }은 null처럼 처리하고 위층 누적값에 영향을 주지 않는다', () => {
      const { store, seriesList, rawData } = buildStackStore(
        [
          { id: 's0', data: [3, 4] },
          { id: 's1', data: [5, null] },
          { id: 's2', data: [2, 2] },
        ],
        { horizontal },
      );
      store.createDataSet(rawData, [0, 1]);
      const missing = { ...seriesList.s1.data[1] };

      rawData.s1[1] = { value: null };
      store.createDataSet(rawData, [0, 1]);

      expect(seriesList.s1.data[1]).toEqual(missing);
      expect(positions(seriesList.s1)).toEqual([8, null]);
      expect(positions(seriesList.s2)).toEqual([10, 6]);
      expect(bs(seriesList.s2)).toEqual([8, 4]);
    });

    it('좌표 객체도 값 축의 부호를 따르고 라벨은 좌표에서 가져온다', () => {
      const { store, seriesList, rawData } = buildStackStore(
        [
          { id: 's0', data: [4] },
          { id: 's1', data: [{ [valueAxis]: 6, [labelAxis]: 17 }] },
        ],
        { horizontal },
      );

      store.createDataSet(rawData, [0]);

      expect(seriesList.s1.data[0]).toMatchObject({
        [valueAxis]: 10,
        [labelAxis]: 17,
        o: 6,
        b: 4,
      });
    });
  });

  it('위층의 텍스트 색상을 보존하고 같은 점에 숫자가 오면 색상을 초기화한다', () => {
    const { store, seriesList, rawData } = buildStackStore([
      { id: 's0', data: [3, { value: -4, textColor: '#00f' }] },
      { id: 's1', data: [5, { value: -6, color: '#f00', textColor: '#0f0' }] },
    ]);

    store.createDataSet(rawData, [0, 1]);
    const point = seriesList.s1.data[1];

    expect(seriesList.s0.data[1].dataTextColor).toBe('#00f');
    expect(point).toMatchObject({ y: -10, b: -4, dataColor: '#f00', dataTextColor: '#0f0' });

    rawData.s1[1] = -6;
    store.createDataSet(rawData, [0, 1]);

    expect(seriesList.s1.data[1]).toBe(point);
    expect(point).toMatchObject({ y: -10, b: -4, dataColor: null, dataTextColor: null });
  });

  it('부호가 다른 base 는 건너뛰고 같은 부호의 누적 top 위에 쌓인다', () => {
    const { store, seriesList, rawData } = buildStackStore([
      { id: 's0', data: [10] }, // +
      { id: 's1', data: [-5] }, // -
      { id: 's2', data: [-3] }, // -
      { id: 's3', data: [4] }, // + → s0(=10) 위에
    ]);

    store.createDataSet(rawData, [0]);

    expect(seriesList.s1.data[0].b).toBe(0); // 첫 음수 → baseline
    expect(seriesList.s2.data[0].b).toBe(-5); // 음수 누적 top
    expect(seriesList.s2.data[0].y).toBe(-8);
    expect(seriesList.s3.data[0].b).toBe(10); // 양수 base(s0) 위 — s1/s2(음수) 건너뜀
    expect(seriesList.s3.data[0].y).toBe(14);
  });

  it('숨겨진(show=false) 시리즈는 누적 top 에 기여하지 않는다', () => {
    const { store, seriesList, rawData } = buildStackStore([
      { id: 's0', data: [10] },
      { id: 's1', data: [100], show: false }, // 숨김 → base 에서 제외
      { id: 's2', data: [5] },
    ]);

    store.createDataSet(rawData, [0]);

    // s2 는 숨겨진 s1(=100)이 아니라 s0(=10) 위에 쌓여야 한다
    expect(seriesList.s2.data[0].b).toBe(10);
    expect(seriesList.s2.data[0].y).toBe(15);
  });

  it('passingValue 인 base 는 건너뛴다', () => {
    const { store, seriesList, rawData } = buildStackStore([
      { id: 's0', data: [10] },
      { id: 's1', data: [-1], passingValue: -1 }, // passingValue → base 제외
      { id: 's2', data: [5] },
    ]);

    store.createDataSet(rawData, [0]);

    expect(seriesList.s2.data[0].b).toBe(10); // s1(passing) 건너뛰고 s0 위
    expect(seriesList.s2.data[0].y).toBe(15);
  });
});

// ────────────────────────────────────────────────
// getVisibleWindowMaxSeries
// axis range로 가시 인덱스 윈도우가 좁혀졌을 때, 윈도우 안의 max를
// { sId, value, index, domain }으로 반환. maxTip이 윈도우 밖 전역 max를 가리키지 않도록
// 보정하는 헬퍼. bar/line/scatter 모든 타입을 후보로 스캔한다.
// ────────────────────────────────────────────────
describe('getVisibleWindowMaxSeries', () => {
  const buildStore = (seriesList, options = {}) =>
    Object.assign(Object.create(modules), {
      seriesList,
      options: { horizontal: false, ...options },
    });

  const barSeries = (sId, ys) => ({
    sId,
    type: 'bar',
    show: true,
    data: ys.map((y, i) => ({ x: i, y })),
  });

  it('윈도우 안의 최댓값 시리즈/인덱스/값을 반환한다', () => {
    const store = buildStore({
      a: barSeries('a', [10, 20, 100, 30, 40]), // 전역 max 100 at idx=2
      b: barSeries('b', [5, 50, 25, 60, 15]), // 전역 max 60 at idx=3
    });
    // window [3, 4]: a는 30,40 / b는 60,15 → b의 idx=3, value=60이 윈도우 max
    expect(store.getVisibleWindowMaxSeries(3, 4)).toEqual({
      sId: 'b',
      value: 60,
      index: 3,
      domain: 3,
    });
  });

  it('전역 max가 윈도우 안이면 그대로 그 시리즈를 반환한다', () => {
    const store = buildStore({
      a: barSeries('a', [10, 20, 100, 30, 40]),
    });
    expect(store.getVisibleWindowMaxSeries(1, 3)).toEqual({
      sId: 'a',
      value: 100,
      index: 2,
      domain: 2,
    });
  });

  it('horizontal 차트는 p.x를 비교하고 domain은 p.y가 된다', () => {
    const store = Object.assign(Object.create(modules), {
      seriesList: {
        a: {
          sId: 'a',
          type: 'bar',
          show: true,
          data: [
            { x: 5, y: 0 },
            { x: 99, y: 1 },
            { x: 7, y: 2 },
          ],
        },
      },
      options: { horizontal: true },
    });
    expect(store.getVisibleWindowMaxSeries(0, 2)).toEqual({
      sId: 'a',
      value: 99,
      index: 1,
      domain: 1,
    });
  });

  it('show=false 시리즈는 무시한다', () => {
    const store = buildStore({
      a: { ...barSeries('a', [10, 20, 30]), show: false },
      b: barSeries('b', [5, 50, 15]),
    });
    expect(store.getVisibleWindowMaxSeries(0, 2)).toEqual({
      sId: 'b',
      value: 50,
      index: 1,
      domain: 1,
    });
  });

  // 회귀 가드(시나리오 2 — combo line+bar): line이 윈도우 max면 line을 반환해야 한다.
  // bar로 제한하던 기존 동작이면 bar(50)에 잘못 anchor → RED.
  it('combo: line이 윈도우 max면 line 시리즈를 반환한다', () => {
    const store = buildStore({
      bar: barSeries('bar', [5, 50, 15]),
      line: { ...barSeries('line', [10, 80, 20]), type: 'line' },
    });
    expect(store.getVisibleWindowMaxSeries(0, 2)).toEqual({
      sId: 'line',
      value: 80,
      index: 1,
      domain: 1,
    });
  });

  // 회귀 가드(시나리오 1 — line-only 카테고리 축): bar가 없어도 null이 아니라
  // line의 윈도우 max를 반환해야 maxTip이 사라지지 않는다.
  it('line-only 차트도 윈도우 max를 반환한다', () => {
    const store = buildStore({
      a: { ...barSeries('a', [10, 70, 30]), type: 'line' },
      b: { ...barSeries('b', [5, 40, 60]), type: 'line' },
    });
    expect(store.getVisibleWindowMaxSeries(0, 2)).toEqual({
      sId: 'a',
      value: 70,
      index: 1,
      domain: 1,
    });
  });

  it('윈도우가 data 길이 밖으로 넘어가도 안전하게 clamp 한다', () => {
    const store = buildStore({
      a: barSeries('a', [10, 20, 30]),
    });
    expect(store.getVisibleWindowMaxSeries(0, 100)).toEqual({
      sId: 'a',
      value: 30,
      index: 2,
      domain: 2,
    });
  });

  it('윈도우 안 모든 값이 null/undefined면 null을 반환한다', () => {
    const store = buildStore({
      a: {
        sId: 'a',
        type: 'bar',
        show: true,
        data: [
          { x: 0, y: null },
          { x: 1, y: null },
        ],
      },
    });
    expect(store.getVisibleWindowMaxSeries(0, 1)).toBeNull();
  });

  // NaN/Infinity는 best로 뽑히면 안 된다(calculateTipInfo의 Number.isFinite 가드에서
  // 탈락해 윈도우와 무관한 전역 max로 조용히 폴백). 유한한 실제 윈도우 max를 골라야 한다.
  it('NaN/Infinity 값은 후보에서 제외하고 유한한 max를 반환한다', () => {
    const store = buildStore({
      a: {
        sId: 'a',
        type: 'bar',
        show: true,
        data: [
          { x: 0, y: NaN },
          { x: 1, y: Infinity },
          { x: 2, y: 42 },
        ],
      },
    });
    expect(store.getVisibleWindowMaxSeries(0, 2)).toEqual({
      sId: 'a',
      value: 42,
      index: 2,
      domain: 2,
    });
  });

  it('윈도우 안 값이 NaN/Infinity뿐이면 null을 반환한다', () => {
    const store = buildStore({
      a: {
        sId: 'a',
        type: 'bar',
        show: true,
        data: [
          { x: 0, y: NaN },
          { x: 1, y: Infinity },
        ],
      },
    });
    expect(store.getVisibleWindowMaxSeries(0, 1)).toBeNull();
  });

  // 0도 정상적인 max 값이다. 검사를 `if (v)`처럼 바꾸면 0을 "값이 없다"로 보고 건너뛰므로,
  // 0이 제대로 max로 뽑히는지 막아두는 테스트.
  it('value 0도 유효한 max로 선정한다(음수만 있는 윈도우)', () => {
    const store = buildStore({
      a: {
        sId: 'a',
        type: 'bar',
        show: true,
        data: [
          { x: 0, y: -5 },
          { x: 1, y: 0 },
          { x: 2, y: -3 },
        ],
      },
    });
    expect(store.getVisibleWindowMaxSeries(0, 2)).toEqual({
      sId: 'a',
      value: 0,
      index: 1,
      domain: 1,
    });
  });

  it('minIndex/maxIndex가 비유한이면 null을 반환한다 (가드)', () => {
    const store = buildStore({ a: barSeries('a', [1, 2, 3]) });
    expect(store.getVisibleWindowMaxSeries(NaN, 2)).toBeNull();
    expect(store.getVisibleWindowMaxSeries(0, undefined)).toBeNull();
  });

  it('maxIndex < minIndex (빈 윈도우)이면 null을 반환한다', () => {
    const store = buildStore({ a: barSeries('a', [1, 2, 3]) });
    expect(store.getVisibleWindowMaxSeries(2, 0)).toBeNull();
  });

  // addSeriesStackDS는 각 시리즈의 p.y에 stack 누적값을 저장하므로,
  // (양수 stack 기준) index i에서 max p.y는 top 시리즈의 값(=stack 총합)이 된다.
  // (음수 stack은 누적될수록 p.y가 더 음수 → top이 max가 아니므로 이 단정은 양수 한정.)
  // 별도 분기 없이 일반 max 스캔만으로 양수 stack 차트가 자동 지원됨을 가드한다.
  it('stack 차트(양수): top 시리즈가 stack 총합으로 윈도우 max를 결정한다', () => {
    const store = buildStore({
      base: {
        sId: 'base',
        type: 'bar',
        show: true,
        data: [
          { x: 0, y: 10, o: 10, b: 0 },
          { x: 1, y: 20, o: 20, b: 0 },
        ],
      },
      mid: {
        sId: 'mid',
        type: 'bar',
        show: true,
        data: [
          { x: 0, y: 15, o: 5, b: 10 },
          { x: 1, y: 30, o: 10, b: 20 },
        ],
      },
      top: {
        sId: 'top',
        type: 'bar',
        show: true,
        data: [
          { x: 0, y: 18, o: 3, b: 15 },
          { x: 1, y: 35, o: 5, b: 30 },
        ],
      },
    });
    // 윈도우 [0, 1]: idx=1 stack 총합 35가 max, top 시리즈가 그 값을 보유.
    expect(store.getVisibleWindowMaxSeries(0, 1)).toEqual({
      sId: 'top',
      value: 35,
      index: 1,
      domain: 1,
    });
  });
});
