import { describe, it, expect, vi } from 'vitest';
import StepScale from './scale.step';

const createScale = (overrides = {}) => {
  const scale = Object.create(StepScale.prototype);
  scale.labels = [];
  scale.interval = null;
  Object.assign(scale, overrides);
  return scale;
};

describe('StepScale', () => {
  describe('drawPlots 가시 윈도우·라벨 숨김', () => {
    const createCtx = () => {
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
    const chartRect = { x1: 50, x2: 450, y1: 20, y2: 320, chartWidth: 500, chartHeight: 400 };
    const labelOffset = { left: 50, right: 50, top: 20, bottom: 80 };
    const labels = Array.from({ length: 12 }, (_, i) => String(i));

    const makeScale = (axisOpt, plotLines, plotBands) => {
      const scale = new StepScale('x', axisOpt, createCtx(), labels, { axesX: [{}] });
      scale.plotLines = plotLines;
      scale.plotBands = plotBands;
      return scale;
    };

    it('range 로 일부만 보일 때 plotLine과 plotBand가 보이는 칸에 맞춰 그려진다', () => {
      const scale = makeScale({}, [{ value: 5 }], [{ from: 4, to: 5 }]);
      scale.draw(
        chartRect,
        labelOffset,
        { steps: 4, oriSteps: 4, minIndex: 4, maxIndex: 7, interval: 1, graphMin: '4', graphMax: '7' },
        {},
        null,
      );
      const lines = [];
      const bands = [];
      scale.drawXPlotLine = vi.fn((...a) => lines.push(a));
      scale.drawXPlotBand = vi.fn((...a) => bands.push(a));
      scale.drawPlots();

      // aPos x 100~400, 보이는 4칸 → 칸 폭 75. value 5 는 두 번째 칸(인덱스 1) 중앙
      expect(lines).toHaveLength(1);
      expect(lines[0][0]).toBe(Math.round(100 + 75 * 1) + 37.5);
      // from 4 ~ to 5 는 첫 칸 전체: 100 ~ 175
      expect(bands).toHaveLength(1);
      expect(bands[0][0]).toBe(100);
      expect(bands[0][1]).toBe(175);
    });

    it('화면 밖 plotLine 은 그리지 않고 일부 걸친 plotBand 는 보이는 부분만 그린다', () => {
      const scale = makeScale({}, [{ value: 1 }], [{ from: 0, to: 6 }]);
      scale.draw(
        chartRect,
        labelOffset,
        { steps: 4, oriSteps: 4, minIndex: 4, maxIndex: 7, interval: 1, graphMin: '4', graphMax: '7' },
        {},
        null,
      );
      const lines = [];
      const bands = [];
      scale.drawXPlotLine = vi.fn((...a) => lines.push(a));
      scale.drawXPlotBand = vi.fn((...a) => bands.push(a));
      scale.drawPlots();

      expect(lines).toHaveLength(0);
      expect(bands).toHaveLength(1);
      // from 은 4 로 잘리고 to 6 까지: 100 ~ 100 + 75*2
      expect(bands[0][0]).toBe(100);
      expect(bands[0][1]).toBe(250);
    });

    it('labelStyle.show: false 여도 전체 라벨 수로 칸 폭을 나눠 그린다', () => {
      const scale = makeScale({ labelStyle: { show: false } }, [{ value: 5 }], [{ from: 0, to: 1 }]);
      scale.draw(
        chartRect,
        labelOffset,
        { steps: 12, oriSteps: 12, interval: 1, graphMin: '0', graphMax: '11' },
        {},
        null,
      );
      const lines = [];
      const bands = [];
      scale.drawXPlotLine = vi.fn((...a) => lines.push(a));
      scale.drawXPlotBand = vi.fn((...a) => bands.push(a));
      scale.drawPlots();

      // aPos x 100~400, 12칸 → 칸 폭 25. value 5 는 인덱스 5 칸 중앙
      expect(lines).toHaveLength(1);
      expect(lines[0][0]).toBe(Math.round(100 + 25 * 5) + 12.5);
      // from 0 ~ to 1 은 첫 칸: 100 ~ 125 (그림 영역 전체가 아님)
      expect(bands).toHaveLength(1);
      expect(bands[0][0]).toBe(100);
      expect(bands[0][1]).toBe(125);
    });
  });

  describe('getIndexInterval', () => {
    it('labels 수를 step으로 나눈 인터벌을 반환한다', () => {
      const scale = createScale({
        labels: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'],
      });
      const result = scale.getIndexInterval({ maxSteps: 5 });
      expect(result).toBe(2);
    });

    it('사용자 지정 interval이 있으면 그대로 반환한다', () => {
      const scale = createScale({
        labels: ['a', 'b', 'c', 'd', 'e'],
        interval: 3,
      });
      expect(scale.getIndexInterval({ maxSteps: 5 })).toBe(3);
    });

    it('labels가 step보다 적으면 1을 반환한다', () => {
      const scale = createScale({
        labels: ['a', 'b'],
      });
      expect(scale.getIndexInterval({ maxSteps: 5 })).toBe(1);
    });

    it('labels가 비어있으면 0을 반환한다', () => {
      const scale = createScale({ labels: [] });
      expect(scale.getIndexInterval({ maxSteps: 5 })).toBe(0);
    });
  });
});
