import { describe, it, expect } from 'vitest';
import Scale from './scale';

const makeCtx = () => {
  const texts = [];
  const ctx = {
    texts,
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    textAlign: '',
    textBaseline: '',
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    fillRect() {},
    measureText: () => ({ width: 10 }),
    fillText(text, x, y) {
      texts.push({ text, x, y });
    },
  };
  return ctx;
};

describe('Scale tick position', () => {
  it('interval 축에서 라벨을 값의 위치에 그린다', () => {
    const ctx = makeCtx();
    const scale = new Scale(
      'y',
      { position: 'left', labelStyle: { show: true }, showGrid: false, showAxisTick: false },
      ctx,
      { axesX: [{}] },
    );
    scale.getLabelFormat = (value) => String(value);
    scale.checkFixWidth = (value) => value;

    // 축 범위 13~100, interval 20 → 눈금 값은 13, 33, 53, 73, 93
    scale.draw(
      { x1: 0, x2: 100, y1: 0, y2: 100 },
      { left: 0, right: 0, top: 0, bottom: 0 },
      { steps: 4, interval: 20, graphMin: 13, graphMax: 100 },
      {},
      {},
      [],
    );

    const expected = {
      13: 100,
      33: Math.round(100 - (100 / 87) * 20),
      53: Math.round(100 - (100 / 87) * 40),
      73: Math.round(100 - (100 / 87) * 60),
      93: Math.round(100 - (100 / 87) * 80),
    };

    expect(ctx.texts.map(({ text }) => text)).toEqual(['13', '33', '53', '73', '93']);
    ctx.texts.forEach(({ text, y }) => {
      expect(y).toBe(expected[text]);
    });
  });

  it('범위가 interval의 배수이면 기존과 같이 균등 간격으로 그린다', () => {
    const ctx = makeCtx();
    const scale = new Scale(
      'y',
      { position: 'left', labelStyle: { show: true }, showGrid: false, showAxisTick: false },
      ctx,
      { axesX: [{}] },
    );
    scale.getLabelFormat = (value) => String(value);
    scale.checkFixWidth = (value) => value;

    scale.draw(
      { x1: 0, x2: 100, y1: 0, y2: 100 },
      { left: 0, right: 0, top: 0, bottom: 0 },
      { steps: 4, interval: 25, graphMin: 0, graphMax: 100 },
      {},
      {},
      [],
    );

    expect(ctx.texts.map(({ y }) => y)).toEqual([100, 75, 50, 25, 0]);
  });
});
