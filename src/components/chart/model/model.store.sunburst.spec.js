import { describe, it, expect } from 'vitest';
import modules from './model.store';

describe('model.store calculateAngle dummy depth removal', () => {
  const pieStore = (pieDataSet, options = {}) =>
    Object.assign(Object.create(modules), {
      pieDataSet,
      options,
    });

  it('removes the dummy depth 1 and keeps the real root and leaf depths', () => {
    const store = pieStore([
      { data: [{ id: 'root', value: 10 }], total: 10 },
      { data: [{ id: 'dummy', value: 10, parent: 'root' }], total: 10 },
      { data: [{ id: 'leaf', value: 4, parent: 'dummy' }], total: 4 },
    ]);

    store.calculateAngle();

    expect(store.pieDataSet.map((pie) => pie.data[0].id)).toEqual(['root', 'leaf']);
  });

  it('removes several dummy depths at once without touching earlier depths', () => {
    const store = pieStore([
      { data: [{ id: 'root', value: 10 }], total: 10 },
      { data: [{ id: 'dummy', value: 10, parent: 'root' }], total: 10 },
      { data: [{ id: 'dummy', value: 10, parent: 'dummy' }], total: 10 },
      { data: [{ id: 'leaf', value: 4, parent: 'dummy' }], total: 4 },
    ]);

    store.calculateAngle();

    expect(store.pieDataSet.map((pie) => pie.data[0].id)).toEqual(['root', 'leaf']);
  });
});
