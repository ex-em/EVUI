import { describe, it, expect, vi, afterEach } from 'vitest';
import EvChartBrush from './chartBrush.core';

const createCanvas = () => {
  const calls = { fillRect: [], setTransform: [] };
  const ctx = {
    clearRect: vi.fn(),
    fillRect: vi.fn((...args) => calls.fillRect.push(args)),
    setTransform: vi.fn((...args) => calls.setTransform.push(args)),
    fillStyle: '',
    globalAlpha: 1,
  };
  return {
    canvas: {
      style: {},
      width: 0,
      height: 0,
      getContext: () => ctx,
    },
    calls,
  };
};

const createBrush = (pixelRatio) => {
  window.devicePixelRatio = pixelRatio;
  const brushIdx = { start: 0, end: 100 };
  const options = {
    value: {
      height: 200,
      useDebounce: true,
      useWheelMove: false,
      selection: { fillColor: '#000000', opacity: 0.5 },
    },
  };
  const evChart = {
    chartRect: { x1: 0, x2: 1100, y1: 0, y2: 300 },
    labelOffset: { left: 0, right: 0, top: 0, bottom: 0 },
  };
  const evChartData = { value: { labels: Array.from({ length: 101 }, (_, i) => i) } };
  const brush = new EvChartBrush(evChart, evChartData, options, brushIdx, null);
  return { brush, brushIdx, options };
};

describe('EvChartBrush high DPI coordinates (#2412)', () => {
  afterEach(() => {
    window.devicePixelRatio = 1;
  });

  it('selects the same index range at 1, 1.25 and 2 for a left-handle drag', () => {
    const results = [1, 1.25, 2].map((ratio) => {
      const { brush, brushIdx } = createBrush(ratio);
      const { canvas } = createCanvas();
      brush.drawBrushRect({ brushCanvas: canvas });
      brush.curBrushButtonType = 'leftX';
      brush.beforeBrushRectWidth = brush.brushRectWidth;
      brush.drawBrushRect({ brushCanvas: canvas, mode: 'INCREASE', offsetX: 220 });
      brush.debounceBrushIdx = { ...brushIdx };
      brush.updateBrushIdxUseXPos();
      return {
        start: brushIdx.start,
        end: brushIdx.end,
        leftX: brush.brushPosInfo.leftX,
        rightX: brush.brushPosInfo.rightX,
      };
    });

    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toEqual(results[0]);
    expect(results[2].leftX).toBe(220);
  });

  it('selects the same index range for a right-handle drag at every ratio', () => {
    const results = [1, 1.25, 2].map((ratio) => {
      const { brush, brushIdx } = createBrush(ratio);
      const { canvas } = createCanvas();
      brush.drawBrushRect({ brushCanvas: canvas });
      brush.curBrushButtonType = 'rightX';
      brush.drawBrushRect({ brushCanvas: canvas, mode: 'INCREASE', offsetX: 825 });
      brush.debounceBrushIdx = { ...brushIdx };
      brush.updateBrushIdxUseXPos();
      return { start: brushIdx.start, end: brushIdx.end, rightX: brush.brushPosInfo.rightX };
    });

    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toEqual(results[0]);
    expect(results[2].rightX).toBe(825);
  });

  it('keeps the CSS px offset during a grab move at ratio 2', () => {
    const { brush } = createBrush(2);
    const { canvas } = createCanvas();
    brush.drawBrushRect({ brushCanvas: canvas });
    brush.curBrushButtonType = 'rightX';
    brush.drawBrushRect({ brushCanvas: canvas, mode: 'INCREASE', offsetX: 880 });
    brush.offsetXAndRectXInterval = null;
    brush.drawBrushRect({ brushCanvas: canvas, mode: 'MOVEUP_GRAB', offsetX: 330 });
    brush.drawBrushRect({ brushCanvas: canvas, mode: 'MOVEUP_GRAB', offsetX: 430 });
    expect(brush.brushRectX).toBe(100);
    expect(brush.brushRectWidth).toBe(880);
  });

  it('draws the full height in CSS px scaled by devicePixelRatio', () => {
    const { brush } = createBrush(2);
    const { canvas, calls } = createCanvas();
    brush.drawBrushRect({ brushCanvas: canvas });
    expect(canvas.width).toBe(Math.floor(1106 * 2));
    expect(calls.setTransform).toContainEqual([2, 0, 0, 2, 0, 0]);
    expect(calls.fillRect[0]).toEqual([0, 0, 1106, 200]);
  });
});
