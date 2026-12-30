import { describe, it, expect } from 'vitest';
import modules from './model.store';

const createStore = (seriesList, options = {}) =>
  Object.assign(Object.create(modules), {
    seriesList,
    options: { horizontal: false, ...options },
  });

const series = (minMax, extra = {}) => ({
  show: true,
  minMax,
  xAxisIndex: 0,
  yAxisIndex: 0,
  ...extra,
});

describe('model.store getStoreMinMax', () => {
  it('keeps max 0 and maxSID when a negative series follows a series with null or 0', () => {
    // A has a null cell -> getSeriesMinMax reports maxY 0; B reports -5.
    const a = series({ minX: 1, maxX: 5, minY: -3, maxY: 0 });
    const b = series({ minX: 1, maxX: 5, minY: -8, maxY: -5 });

    const ab = createStore({ A: a, B: b }).getStoreMinMax();
    const ba = createStore({ B: b, A: a }).getStoreMinMax();

    expect(ab.y[0].max).toBe(0);
    expect(ba.y[0].max).toBe(0);
    expect(ab.y[0].maxSID).toBe('A');
    expect(ba.y[0].maxSID).toBe('A');
  });

  it('does not let a later negative stacked series replace a larger negative max', () => {
    const a = series({ minX: 1, maxX: 5, minY: -4, maxY: -2 }, { isExistGrp: true });
    const b = series({ minX: 1, maxX: 5, minY: -10, maxY: -5 }, { isExistGrp: true });

    const ab = createStore({ A: a, B: b }).getStoreMinMax();
    const ba = createStore({ B: b, A: a }).getStoreMinMax();

    expect(ab.y[0].max).toBe(-2);
    expect(ba.y[0].max).toBe(-2);
    expect(ab.y[0].maxSID).toBe('A');
    expect(ba.y[0].maxSID).toBe('A');
    expect(ab.y[0].min).toBe(-10);
    expect(ba.y[0].min).toBe(-10);
  });

  it('keeps the negative max when an empty series follows', () => {
    const a = series({ minX: 1, maxX: 5, minY: -4, maxY: -1 });
    const empty = series({ minX: null, maxX: null, minY: null, maxY: null });

    const ae = createStore({ A: a, B: empty }).getStoreMinMax();
    const ea = createStore({ B: empty, A: a }).getStoreMinMax();

    expect(ae.y[0].max).toBe(-1);
    expect(ea.y[0].max).toBe(-1);
    expect(ae.y[0].maxSID).toBe('A');
    expect(ea.y[0].maxSID).toBe('A');
  });

  it('does not change positive cumulative ranges', () => {
    const a = series({ minX: 0, maxX: 2, minY: 5, maxY: 10 }, { isExistGrp: true });
    const b = series({ minX: 0, maxX: 2, minY: 2, maxY: 7 }, { isExistGrp: true });

    expect(createStore({ A: a, B: b }).getStoreMinMax().y[0]).toMatchObject({
      min: 2,
      max: 10,
    });
  });
});
