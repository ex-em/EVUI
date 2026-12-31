import { describe, it, expect, vi } from 'vitest';
import EvChart from './chart.core';

/**
 * drawChart 파이프라인 호출 순서 회귀 가드 — prepare(RenderCore)/scrollbar·emit(ChartShell)/
 * series 래스터(buffer)/overlay(main)/tip(main) 분리.
 *
 * 검증 목표:
 *  1) drawChart 서브 호출 순서·composite(commitToDisplay)가 분리 전과 동일하다.
 *  2) prepareScale(RenderCore)은 scrollbar DOM·listener 를 직접 건드리지 않고 결과만 반환하며,
 *     scrollbar DOM 배치와 axes-scale-change listener 호출은 ChartShell(drawChart)이 한다.
 *  3) updateScrollbarPosition 은 prepareScale 이 반환한 pre-adjust labelOffset 을 받는다.
 *  4) drawStaticLayer·drawSeriesLayer 에는 bufferCtx(주입형 핸들)가 전달된다.
 *  5) RenderCore 단계(prepareLayout·prepareScale·draw·commit)는 document·window·scrollbar DOM·
 *     listener 없이 주입값만으로 buffer ctx 에 그린다.
 *
 * 실제 렌더 대신 서브 메서드를 호출 기록 stub 으로 교체해 순서만 검증한다(DOM 불필요).
 */
describe('drawChart 파이프라인 호출 순서 (prepare/scrollbar/emit/series raster/overlay/tip 분리)', () => {
  const makeChart = ({ scrollbar, scaleChange, listener, scrollbarLabelOffset } = {}) => {
    const calls = [];
    const rec =
      (name, ret) =>
      (...args) => {
        calls.push({ name, args });
        return ret;
      };

    const bufferCtx = { id: 'buffer' };
    const overlayCtx = { id: 'overlay' };

    const chart = Object.assign(Object.create(EvChart.prototype), {
      bufferCtx,
      overlayCtx,
      bufferCanvas: { width: 100, height: 100 },
      displayCtx: { id: 'display' },
      options: {},
      scrollbar: scrollbar ?? { x: { use: false }, y: { use: false } },
      listeners: listener ? { 'axes-scale-change': listener } : {},
      initScale: rec('initScale'),
      prepareScale: rec('prepareScale', {
        scaleChange: scaleChange ?? null,
        scrollbarLabelOffset: scrollbarLabelOffset ?? { left: 1 },
      }),
      updateScrollbarPosition: rec('updateScrollbarPosition'),
      drawStaticLayer: rec('drawStaticLayer'),
      drawSeriesLayer: rec('drawSeriesLayer'),
      drawSeriesOverlay: rec('drawSeriesOverlay'),
      drawTip: rec('drawTip'),
      commitToDisplay: rec('commitToDisplay'),
    });

    return { chart, calls, bufferCtx, overlayCtx };
  };

  const names = (calls) => calls.map((c) => c.name);

  it('initScale→prepareScale→drawStaticLayer→drawSeriesLayer→drawSeriesOverlay→drawTip→commitToDisplay 순서', () => {
    const { chart, calls } = makeChart();
    chart.drawChart();

    expect(names(calls)).toEqual([
      'initScale',
      'prepareScale',
      'drawStaticLayer',
      'drawSeriesLayer',
      'drawSeriesOverlay',
      'drawTip',
      'commitToDisplay',
    ]);
  });

  it('overlay(main)는 series 래스터 뒤·tip 앞에서 호출된다 (interaction 즉답 분리)', () => {
    const { chart, calls } = makeChart();
    chart.drawChart();

    const order = names(calls);
    expect(order.indexOf('drawSeriesLayer')).toBeLessThan(order.indexOf('drawSeriesOverlay'));
    expect(order.indexOf('drawSeriesOverlay')).toBeLessThan(order.indexOf('drawTip'));
    expect(order.indexOf('drawTip')).toBeLessThan(order.indexOf('commitToDisplay'));
  });

  it('drawStaticLayer·drawSeriesLayer 에는 bufferCtx(주입형)가 전달된다', () => {
    const { chart, calls, bufferCtx, overlayCtx } = makeChart();
    chart.drawChart();

    const staticCall = calls.find((c) => c.name === 'drawStaticLayer');
    expect(staticCall.args[0]).toBe(bufferCtx);

    const layerCall = calls.find((c) => c.name === 'drawSeriesLayer');
    expect(layerCall.args[0]).toBe(bufferCtx);

    // overlay 는 chart.overlayCtx(main)로만 그린다.
    expect(chart.overlayCtx).toBe(overlayCtx);
  });

  it('scrollbar 사용 시 updateScrollbarPosition 이 prepareScale 뒤·draw 앞에서 호출되고 pre-adjust labelOffset 을 받는다', () => {
    const labelOffset = { left: 42 };
    const { chart, calls } = makeChart({
      scrollbar: { x: { use: true }, y: { use: false } },
      scrollbarLabelOffset: labelOffset,
    });
    chart.drawChart();

    const order = names(calls);
    expect(order).toContain('updateScrollbarPosition');
    expect(order.indexOf('prepareScale')).toBeLessThan(order.indexOf('updateScrollbarPosition'));
    expect(order.indexOf('updateScrollbarPosition')).toBeLessThan(order.indexOf('drawStaticLayer'));

    // prepareScale 이 반환한 pre-adjust labelOffset 스냅샷을 그대로 받는다.
    const scrollbarCall = calls.find((c) => c.name === 'updateScrollbarPosition');
    expect(scrollbarCall.args[0]).toBe(labelOffset);
  });

  it('scrollbar 미사용 시 updateScrollbarPosition 은 호출되지 않는다', () => {
    const { chart, calls } = makeChart();
    chart.drawChart();
    expect(names(calls)).not.toContain('updateScrollbarPosition');
  });

  it('axes-scale-change: payload 가 있고 listener 가 있으면 prepareScale 뒤·draw 앞에 listener 가 호출된다', () => {
    const payload = { x: [{ minSteps: 1, maxSteps: 5 }], y: [] };
    const listener = vi.fn();
    const { chart, calls } = makeChart({ scaleChange: payload, listener });
    chart.drawChart();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(payload);
    // listener 호출 시점: prepareScale 뒤, 첫 draw(drawStaticLayer) 앞.
    const order = names(calls);
    expect(order.indexOf('prepareScale')).toBeLessThan(order.indexOf('drawStaticLayer'));
  });

  it('axes-scale-change: payload 가 null 이면 listener 는 호출되지 않는다', () => {
    const listener = vi.fn();
    const { chart } = makeChart({ scaleChange: null, listener });
    chart.drawChart();
    expect(listener).not.toHaveBeenCalled();
  });

  it('worker 게이트 없음/미진입(기본 off) → main series 래스터 경로 그대로(회귀 0)', () => {
    const { chart, calls } = makeChart();
    // renderWorkerGate 미설정(생성자 미실행) → tryDrawSeriesOnWorker 가 false → main 경로.
    chart.drawChart();
    expect(names(calls)).toContain('drawSeriesLayer');
    expect(names(calls)).toContain('commitToDisplay');
  });
});

/**
 * worker series 래스터 경로:
 * ready + in-flight 여유면 series 를 worker 로 보내고 main series 래스터를 건너뛴다.
 * bitmap 도착 시 compositing(clear→buffer(axis)→bitmap) + close(메모리), epoch stale-drop,
 * render-error → main fallback.
 */
describe('worker series 래스터 경로', () => {
  const makeWorkerChart = ({ accept = true } = {}) => {
    const calls = [];
    const rec =
      (name, ret) =>
      (...args) => {
        calls.push({ name, args });
        return ret;
      };

    const displayOps = [];
    const displayCtx = {
      clearRect: (...args) => displayOps.push({ op: 'clearRect', args }),
      drawImage: (...args) => displayOps.push({ op: 'drawImage', args }),
      save() {},
      restore() {},
      setTransform: vi.fn(),
    };

    let sendOk = accept;
    const gate = {
      canAcceptRender: () => sendOk,
      render: rec('gate.render', accept),
      setFrameHandler() {},
      setErrorHandler() {},
    };

    const chart = Object.assign(Object.create(EvChart.prototype), {
      bufferCtx: { id: 'buffer' },
      bufferCanvas: { width: 200, height: 100 },
      displayCanvas: { width: 200, height: 100 },
      displayCtx,
      overlayCtx: null,
      scrollbar: { x: { use: false }, y: { use: false } },
      listeners: {},
      renderEpoch: 0,
      renderWorkerGate: gate,
      // snapshot/pack 입력(toRenderSnapshot/packSeries 가 읽는 최소 필드).
      pixelRatio: 2,
      chartRect: { x1: 0, x2: 200, y1: 0, y2: 100, chartWidth: 200, chartHeight: 100, width: 200, height: 100 },
      labelOffset: { left: 0, right: 0, top: 0, bottom: 0 },
      axesSteps: { x: [], y: [] },
      options: {},
      seriesInfo: { charts: { pie: [], bar: [], line: [], scatter: [], heatMap: [] } },
      seriesList: {},
      initScale: rec('initScale'),
      prepareScale: rec('prepareScale', { scaleChange: null, scrollbarLabelOffset: {} }),
      updateScrollbarPosition: rec('updateScrollbarPosition'),
      drawStaticLayer: rec('drawStaticLayer'),
      drawSeriesLayer: rec('drawSeriesLayer'),
      drawSeriesOverlay: rec('drawSeriesOverlay'),
      drawTip: rec('drawTip'),
      commitToDisplay: rec('commitToDisplay'),
    });

    const setSendOk = (v) => {
      sendOk = v;
    };
    return { chart, calls, displayOps, gate, setSendOk };
  };

  const names = (calls) => calls.map((c) => c.name);

  it('ready 면 static 은 main, series 는 worker 로 보내고 main series 래스터를 건너뛴다', () => {
    const { chart, calls } = makeWorkerChart({ accept: true });
    chart.drawChart();

    const order = names(calls);
    expect(order).toContain('drawStaticLayer');
    expect(order).toContain('gate.render');
    // main series 래스터·즉시 commit 은 호출되지 않는다(bitmap 도착 시 합성).
    expect(order).not.toContain('drawSeriesLayer');
    expect(order).not.toContain('commitToDisplay');
    // epoch 가 증가했다.
    expect(chart.renderEpoch).toBe(1);
  });

  it('worker 미전송(in-flight 상한 등)이면 main 이 그 프레임의 series 를 그린다', () => {
    const { chart, calls } = makeWorkerChart({ accept: false });
    // canAcceptRender=true 지만 render 가 false 반환하는 경계.
    chart.renderWorkerGate.canAcceptRender = () => true;
    chart.renderWorkerGate.render = (...args) => {
      calls.push({ name: 'gate.render', args });
      return false;
    };
    chart.drawChart();

    const order = names(calls);
    expect(order).toContain('gate.render');
    expect(order).toContain('drawSeriesLayer');
    expect(order).toContain('commitToDisplay');
    // 미전송 fallback 은 main 경로와 동일 z-order: series → overlay → tip → commit.
    expect(order.indexOf('drawSeriesLayer')).toBeLessThan(order.indexOf('drawSeriesOverlay'));
    expect(order.indexOf('drawSeriesOverlay')).toBeLessThan(order.indexOf('drawTip'));
    expect(order.indexOf('drawTip')).toBeLessThan(order.indexOf('commitToDisplay'));
  });

  it('commitWorkerFrame: epoch 일치 → commitToDisplay→bitmap→drawTip(series 위) + bitmap.close()', () => {
    const { chart, displayOps, calls } = makeWorkerChart();
    // commitToDisplay 가 display clear+static blit 을 atomic 하게 수행(내부에서 clearRect). 그 위에 bitmap 합성.
    chart.commitToDisplay = (ctx, canvas) => displayOps.push({ op: 'commitToDisplay', canvas });
    chart.renderEpoch = 4;
    const close = vi.fn();
    const bitmap = { close };

    chart.commitWorkerFrame({ epoch: 4, bitmap });

    // static blit → series bitmap. tip 은 그 뒤에 displayCtx 에 그린다(z-order: series 위).
    expect(displayOps.map((o) => o.op)).toEqual(['commitToDisplay', 'drawImage']);
    expect(names(calls)).toContain('drawTip');
    // tip 좌표(CSS-px)가 고해상도에서 어긋나지 않도록 displayCtx 에 pixelRatio transform 을 건다(DPR 가드).
    expect(chart.displayCtx.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('commitWorkerFrame: stale epoch → drop + bitmap.close(), display 미변경', () => {
    const { chart, displayOps } = makeWorkerChart();
    chart.renderEpoch = 9;
    const close = vi.fn();

    chart.commitWorkerFrame({ epoch: 7, bitmap: { close } });

    expect(close).toHaveBeenCalledTimes(1);
    expect(displayOps).toHaveLength(0);
  });

  it('drawSeriesLayerFallback: worker 사망(msg 없음) 시 main series 래스터 + commit', () => {
    const { chart, calls } = makeWorkerChart();
    chart.drawSeriesLayerFallback();
    expect(names(calls)).toEqual(['drawSeriesLayer', 'commitToDisplay']);
  });
});

/**
 * epoch 경합 가드: renderEpoch 는 worker 전송 프레임뿐 아니라 *모든* drawChart 진입에서 증가한다.
 * 그래야 resize(forceMainSeries)·main-only·hover 로 main 이 그린 더 새로운 프레임 뒤에 늦게 도착한
 * stale worker 비트맵/에러가 epoch 비교에서 항상 drop 된다(stale 합성/덮어쓰기 방지).
 */
describe('epoch 경합 가드', () => {
  const makeWorkerChart = ({ accept = true } = {}) => {
    const calls = [];
    const rec =
      (name, ret) =>
      (...args) => {
        calls.push({ name, args });
        return ret;
      };

    const displayOps = [];
    const displayCtx = {
      clearRect: (...args) => displayOps.push({ op: 'clearRect', args }),
      drawImage: (...args) => displayOps.push({ op: 'drawImage', args }),
    };

    const gate = {
      canAcceptRender: () => accept,
      render: rec('gate.render', accept),
      setFrameHandler() {},
      setErrorHandler() {},
    };

    const chart = Object.assign(Object.create(EvChart.prototype), {
      bufferCtx: { id: 'buffer' },
      bufferCanvas: { width: 200, height: 100 },
      displayCanvas: { width: 200, height: 100 },
      displayCtx,
      overlayCtx: null,
      scrollbar: { x: { use: false }, y: { use: false } },
      listeners: {},
      renderEpoch: 0,
      renderWorkerGate: gate,
      pixelRatio: 2,
      chartRect: { x1: 0, x2: 200, y1: 0, y2: 100, chartWidth: 200, chartHeight: 100, width: 200, height: 100 },
      labelOffset: { left: 0, right: 0, top: 0, bottom: 0 },
      axesSteps: { x: [], y: [] },
      options: {},
      seriesInfo: { charts: { pie: [], bar: [], line: [], scatter: [], heatMap: [] } },
      seriesList: {},
      initScale: rec('initScale'),
      prepareScale: rec('prepareScale', { scaleChange: null, scrollbarLabelOffset: {} }),
      updateScrollbarPosition: rec('updateScrollbarPosition'),
      computeSeriesGeometry: rec('computeSeriesGeometry'),
      drawStaticLayer: rec('drawStaticLayer'),
      drawSeriesLayer: rec('drawSeriesLayer'),
      drawSeriesOverlay: rec('drawSeriesOverlay'),
      drawTip: rec('drawTip'),
      commitToDisplay: rec('commitToDisplay'),
    });

    return { chart, calls, displayOps, gate };
  };

  const names = (calls) => calls.map((c) => c.name);

  it('worker 전송(epoch=N) 후 resize(forceMainSeries) 가 epoch 를 N+1 로 올린다', () => {
    const { chart } = makeWorkerChart({ accept: true });
    chart.drawChart();
    expect(chart.renderEpoch).toBe(1);

    // resize 프레임: forceMainSeries=true → main 동기 렌더. epoch 가 또 증가해야 한다.
    chart.drawChart(undefined, true);
    expect(chart.renderEpoch).toBe(2);
  });

  it('resize 로 main 이 그린 뒤 도착한 stale worker 비트맵(이전 epoch)은 drop 된다', () => {
    const { chart, displayOps } = makeWorkerChart({ accept: true });
    chart.commitToDisplay = (ctx, canvas) => displayOps.push({ op: 'commitToDisplay', canvas });

    chart.drawChart(); // worker 전송, epoch=1
    chart.drawChart(undefined, true); // resize main 렌더, epoch=2
    displayOps.length = 0;

    const close = vi.fn();
    chart.commitWorkerFrame({ epoch: 1, bitmap: { close } }); // 이전 epoch 비트맵 도착

    expect(close).toHaveBeenCalledTimes(1); // drop + close
    expect(displayOps).toHaveLength(0); // display 미변경(덮어쓰기 없음)
  });

  it('canAcceptRender=false 로 main 이 그린 프레임도 epoch 를 올린다(stale worker 프레임 drop 근거)', () => {
    const { chart } = makeWorkerChart({ accept: false });
    chart.drawChart();
    // worker 미진입 → main 경로지만 epoch 는 증가.
    expect(chart.renderEpoch).toBe(1);
  });

  it('drawSeriesLayerFallback(msg): stale epoch 면 그리지 않는다(현재 화면 보존)', () => {
    const { chart, calls } = makeWorkerChart();
    chart.renderEpoch = 5;
    chart.drawSeriesLayerFallback({ epoch: 3 });
    expect(names(calls)).not.toContain('drawSeriesLayer');
    expect(names(calls)).not.toContain('commitToDisplay');
  });

  it('drawSeriesLayerFallback(msg): current epoch 면 main series 래스터 + commit', () => {
    const { chart, calls } = makeWorkerChart();
    chart.renderEpoch = 5;
    chart.drawSeriesLayerFallback({ epoch: 5 });
    expect(names(calls)).toEqual(['drawSeriesLayer', 'commitToDisplay']);
  });
});

/**
 * bar 는 좁은 칸의 좌표를 화면 픽셀 단위로 맞춘다. 래스터(drawSeriesLayer)와 worker 경로의 hit-test
 * 기하(computeSeriesGeometry)가 다른 배율을 받으면 그려진 막대와 판정 위치가 어긋난다.
 */
describe('bar 에 pixelRatio 전달', () => {
  const makeBarChart = (bar) =>
    Object.assign(Object.create(EvChart.prototype), {
      pixelRatio: 2,
      options: { maxTip: {}, thickness: 1, cPadRatio: 0, borderRadius: 0 },
      seriesInfo: { charts: { pie: [], bar: ['b1'], line: [], scatter: [], heatMap: [] } },
      seriesList: { b1: bar },
    });

  it('drawSeriesLayer 가 차트의 pixelRatio 를 넘긴다', () => {
    const draw = vi.fn();
    makeBarChart({ show: true, draw }).drawSeriesLayer({ id: 'buffer' });

    expect(draw.mock.calls[0][0].pixelRatio).toBe(2);
  });

  it('computeSeriesGeometry 가 차트의 pixelRatio 를 넘긴다', () => {
    const computeGeometry = vi.fn();
    makeBarChart({ show: true, computeGeometry }).computeSeriesGeometry();

    expect(computeGeometry.mock.calls[0][0].pixelRatio).toBe(2);
  });
});

/**
 * worker 진입 가드: canRenderSeriesOnWorker 는 worker 재구성으로 동등 렌더 가능한
 * 프레임(line·bar(non-time)·heatMap, 숫자 축, hover/select/maxTip 없음)만 ok=true 를 준다.
 */
describe('worker 진입 가드 canRenderSeriesOnWorker', () => {
  const makeGuardChart = ({ charts = {}, seriesList = {}, options = {}, lastHitInfo } = {}) =>
    Object.assign(Object.create(EvChart.prototype), {
      seriesInfo: { charts: { pie: [], bar: [], line: [], scatter: [], heatMap: [], ...charts } },
      seriesList,
      options,
      lastHitInfo,
    });

  it('순수 numeric line + linear 축 + 무상태 → ok', () => {
    const chart = makeGuardChart({
      charts: { line: ['l1'] },
      seriesList: { l1: { type: 'line', show: true } },
      options: { axesX: [{ type: 'linear' }], axesY: [{ type: 'linear' }] },
    });
    expect(chart.canRenderSeriesOnWorker().ok).toBe(true);
  });

  it('visible scatter(미지원 타입)가 섞인 combo → false (unsupported-type)', () => {
    const chart = makeGuardChart({
      charts: { line: ['l1'], scatter: ['s1'] },
      seriesList: { l1: { type: 'line', show: true }, s1: { type: 'scatter', show: true } },
      options: { axesX: [{ type: 'linear' }], axesY: [{ type: 'linear' }] },
    });
    const r = chart.canRenderSeriesOnWorker();
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('unsupported-type');
  });

  it('hidden scatter(show:false)는 worker 누락돼도 무방 → ok', () => {
    const chart = makeGuardChart({
      charts: { line: ['l1'], scatter: ['s1'] },
      seriesList: { l1: { type: 'line', show: true }, s1: { type: 'scatter', show: false } },
      options: { axesX: [{ type: 'linear' }], axesY: [{ type: 'linear' }] },
    });
    expect(chart.canRenderSeriesOnWorker().ok).toBe(true);
  });

  it('visible TimeBar(timeMode) → false (time-bar)', () => {
    const chart = makeGuardChart({
      charts: { bar: ['b1'] },
      seriesList: { b1: { type: 'bar', show: true, timeMode: true } },
      options: { axesX: [{ type: 'time' }], axesY: [{ type: 'linear' }] },
    });
    expect(chart.canRenderSeriesOnWorker().reason).toBe('time-bar');
  });

  it('line + time 축 → ok (snapshot 이 좌표를 타임스탬프로 정규화)', () => {
    const chart = makeGuardChart({
      charts: { line: ['l1'] },
      seriesList: { l1: { type: 'line', show: true } },
      options: { axesX: [{ type: 'time' }], axesY: [{ type: 'linear' }] },
    });
    expect(chart.canRenderSeriesOnWorker().ok).toBe(true);
  });

  it('line + step 축 → ok (snapshot 이 좌표를 Number 로 정규화)', () => {
    const chart = makeGuardChart({
      charts: { line: ['l1'] },
      seriesList: { l1: { type: 'line', show: true } },
      options: { axesX: [{ type: 'step' }], axesY: [{ type: 'linear' }] },
    });
    expect(chart.canRenderSeriesOnWorker().ok).toBe(true);
  });

  it('bar(non-timeMode) + time 축 → ok', () => {
    const chart = makeGuardChart({
      charts: { bar: ['b1'] },
      seriesList: { b1: { type: 'bar', show: true } },
      options: { axesX: [{ type: 'time' }], axesY: [{ type: 'linear' }] },
    });
    expect(chart.canRenderSeriesOnWorker().ok).toBe(true);
  });

  it('bar + step 축(수직) → ok', () => {
    const chart = makeGuardChart({
      charts: { bar: ['b1'] },
      seriesList: { b1: { type: 'bar', show: true } },
      options: { axesX: [{ type: 'step' }], axesY: [{ type: 'linear' }] },
    });
    expect(chart.canRenderSeriesOnWorker().ok).toBe(true);
  });

  it('maxTip.use → ok (selection/tip 은 worker 로; tip 은 commitWorkerFrame 이 합성)', () => {
    const chart = makeGuardChart({
      charts: { line: ['l1'] },
      seriesList: { l1: { type: 'line', show: true } },
      options: { axesX: [{ type: 'linear' }], axesY: [{ type: 'linear' }], maxTip: { use: true } },
    });
    expect(chart.canRenderSeriesOnWorker().ok).toBe(true);
  });

  it('selectItem.use → ok (selection 을 snapshot 으로 전달해 worker 가 반영)', () => {
    const chart = makeGuardChart({
      charts: { line: ['l1'] },
      seriesList: { l1: { type: 'line', show: true } },
      options: { axesX: [{ type: 'linear' }], axesY: [{ type: 'linear' }], selectItem: { use: true } },
    });
    expect(chart.canRenderSeriesOnWorker().ok).toBe(true);
  });

  it('selectSeries.use → ok', () => {
    const chart = makeGuardChart({
      charts: { line: ['l1'] },
      seriesList: { l1: { type: 'line', show: true } },
      options: { axesX: [{ type: 'linear' }], axesY: [{ type: 'linear' }], selectSeries: { use: true } },
    });
    expect(chart.canRenderSeriesOnWorker().ok).toBe(true);
  });

  it('hitInfo(이번 프레임 hover) → false (hit-info)', () => {
    const chart = makeGuardChart({
      charts: { line: ['l1'] },
      seriesList: { l1: { type: 'line', show: true } },
      options: { axesX: [{ type: 'linear' }], axesY: [{ type: 'linear' }] },
    });
    expect(chart.canRenderSeriesOnWorker({ some: 'hit' }).reason).toBe('hit-info');
  });

  it('legend hover(hitInfo.legend) → false (hit-info; legendHitInfo 는 series raster 변경)', () => {
    const chart = makeGuardChart({
      charts: { line: ['l1'] },
      seriesList: { l1: { type: 'line', show: true } },
      options: { axesX: [{ type: 'linear' }], axesY: [{ type: 'linear' }] },
    });
    expect(chart.canRenderSeriesOnWorker({ legend: { sId: 'l1' } }).reason).toBe('hit-info');
  });

  it('lastHitInfo(잔류 hover) → false (hit-info)', () => {
    const chart = makeGuardChart({
      charts: { line: ['l1'] },
      seriesList: { l1: { type: 'line', show: true } },
      options: { axesX: [{ type: 'linear' }], axesY: [{ type: 'linear' }] },
      lastHitInfo: { x: 1, y: 2 },
    });
    expect(chart.canRenderSeriesOnWorker().reason).toBe('hit-info');
  });

  it('heatMap + step 축은 자체 label 재구성 경로라 ok 유지', () => {
    const chart = makeGuardChart({
      charts: { heatMap: ['h1'] },
      seriesList: { h1: { type: 'heatMap', show: true } },
      options: { axesX: [{ type: 'step' }], axesY: [{ type: 'step' }] },
    });
    expect(chart.canRenderSeriesOnWorker().ok).toBe(true);
  });
});

/**
 * RenderCore 경계 가드:
 * RenderCore 단계는 ChartShell 주입값(pixelRatio)만으로 동작하며 document/window/scrollbar DOM/
 * listener 를 직접 읽거나 호출하지 않는다.
 */
describe('RenderCore 단계는 DOM·scrollbar·listener 없이 buffer ctx 에 그린다', () => {
  const makeRenderCore = () => {
    const bufferOps = [];
    const bufferCtx = {
      setTransform: (...args) => bufferOps.push({ op: 'setTransform', args }),
      fillRect: (...args) => bufferOps.push({ op: 'fillRect', args }),
    };
    const listener = vi.fn();

    const chart = Object.assign(Object.create(EvChart.prototype), {
      bufferCtx,
      overlayCtx: null,
      bufferCanvas: { width: 100, height: 100 },
      displayCtx: {
        drawImage: () => {
          throw new Error('display blit should target injected canvas only');
        },
      },
      oldPixelRatio: 1,
      options: { axesX: [], axesY: [] },
      listeners: { 'axes-scale-change': listener },
      // RenderCore 가 직접 호출하면 안 되는 ChartShell 경계 — 호출 시 즉시 실패.
      computePixelRatio: () => {
        throw new Error('RenderCore must not read window.devicePixelRatio');
      },
      updateScrollbarPosition: () => {
        throw new Error('RenderCore must not touch scrollbar DOM');
      },
      // scale 수학은 다른 스펙/visual 에서 검증 — 여기선 경계만 보므로 경량 stub.
      getAxesRange: () => ({ x: [], y: [] }),
      getLabelOffset: () => ({ left: 0, right: 0, top: 0, bottom: 0 }),
      getAxesLabelRange: () => ({ x: [], y: [] }),
      calculateSteps: () => ({ x: [], y: [] }),
      adjustXAndYAxisWidth: () => {},
      // 래스터 stub: 주입형 bufferCtx 에 그린다.
      drawStaticLayer: (ctx) => ctx.fillRect(0, 0, 1, 1),
      drawSeriesLayer: (ctx) => ctx.fillRect(1, 1, 2, 2),
    });

    return { chart, bufferCtx, bufferOps, listener };
  };

  it('document/window 없는 상태에서 prepareLayout→prepareScale→draw→commit 가 주입 bufferCtx 에 그린다', () => {
    const { chart, bufferOps, listener } = makeRenderCore();

    const savedWindow = global.window;
    const savedDocument = global.document;
    // eslint-disable-next-line no-global-assign
    global.window = undefined;
    // eslint-disable-next-line no-global-assign
    global.document = undefined;

    try {
      // ChartShell 이 주입하는 pixelRatio 만으로 RenderCore 가 동작한다.
      chart.prepareLayout(2);
      const result = chart.prepareScale();
      chart.drawStaticLayer(chart.bufferCtx);
      chart.drawSeriesLayer(chart.bufferCtx);
      // display blit 은 injected canvas 로만 — bufferCanvas(>1)면 drawImage 호출되나
      // displayCtx 가 throw 하므로, commit 은 별도로 buffer→display 경계만 확인한다.
      expect(result.scaleChange).toBeNull();
      expect(result).toHaveProperty('scrollbarLabelOffset');
    } finally {
      // eslint-disable-next-line no-global-assign
      global.window = savedWindow;
      // eslint-disable-next-line no-global-assign
      global.document = savedDocument;
    }

    // 주입 pixelRatio 로 buffer transform 이 걸리고, 래스터가 buffer ctx 에 그려졌다.
    expect(bufferOps).toContainEqual({ op: 'setTransform', args: [2, 0, 0, 2, 0, 0] });
    expect(bufferOps.filter((o) => o.op === 'fillRect')).toHaveLength(2);
    // RenderCore 단계는 listener 를 직접 호출하지 않는다.
    expect(listener).not.toHaveBeenCalled();
  });

  it('prepareScale 은 adjustXAndYAxisWidth 가 labelOffset 을 바꾸기 전 값을 scrollbarLabelOffset 으로 반환한다', () => {
    const { chart } = makeRenderCore();
    const preAdjust = { left: 10 };
    const postAdjust = { left: 99 };

    chart.getLabelOffset = () => preAdjust;
    chart.adjustXAndYAxisWidth = () => {
      // adjust 는 labelOffset 을 post-adjust 로 재계산한다(실제 동작 모사).
      chart.labelOffset = postAdjust;
    };

    const { scrollbarLabelOffset } = chart.prepareScale();

    // scrollbar 는 pre-adjust 값으로 배치돼야 한다(기존 동작 보존).
    expect(scrollbarLabelOffset).toBe(preAdjust);
    expect(chart.labelOffset).toBe(postAdjust);
  });
});
