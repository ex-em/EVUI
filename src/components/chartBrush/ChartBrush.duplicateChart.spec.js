import { describe, it, expect, vi, beforeEach } from 'vitest';
import { reactive, nextTick } from 'vue';
import { mount, flushPromises } from '@vue/test-utils';

const chartInstances = [];

vi.mock('../chart/chart.core', () => ({
  default: vi.fn().mockImplementation(function EvChartMock(target, data, options) {
    this.target = target;
    this.data = data;
    this.options = options;
    this.wrapper = document.createElement('div');
    this.wrapper.className = 'ev-chart-brush-wrapper';
    this.container = document.createElement('div');
    this.container.className = 'ev-chart-brush-container';
    this.wrapper.appendChild(this.container);
    target.appendChild(this.wrapper);
    this.init = vi.fn();
    this.update = vi.fn();
    this.resize = vi.fn();
    this.destroy = vi.fn(() => {
      this.wrapper.remove();
      while (target.hasChildNodes()) target.removeChild(target.firstChild);
    });
    chartInstances.push(this);
  }),
}));

vi.mock('./chartBrush.core', () => ({
  default: vi.fn().mockImplementation(function EvChartBrushMock() {
    this.init = vi.fn();
    this.destroy = vi.fn();
    this.removeBrushWrapper = vi.fn(() => {
      const wrapper = document.querySelector('.ev-chart-brush-wrapper');
      if (wrapper) wrapper.remove();
    });
    this.removeBrushCanvas = vi.fn();
  }),
}));

// eslint-disable-next-line import/first
import EvChartBrush from './ChartBrush.vue';

const makeProvide = (brushIdx) => ({
  evChartClone: reactive({
    data: [
      {
        labels: ['a', 'b', 'c'],
        series: { s1: { name: 's1' } },
        data: { s1: [1, 2, 3] },
      },
    ],
  }),
  evChartInfo: { props: { options: [{ type: 'line' }] } },
  brushIdx,
  brushSeries: { list: [], chartIdx: null },
});

describe('EvChartBrush — duplicate mini chart guard (#2418)', () => {
  beforeEach(() => {
    chartInstances.length = 0;
  });

  it('keeps a single mini chart when a new options object with the same content arrives', async () => {
    const brushIdx = reactive({ start: 0, end: 2, isUseButton: false, isUseScroll: false });
    const wrapper = mount(EvChartBrush, {
      props: { options: { chartIdx: 0, height: 100 } },
      global: {
        provide: makeProvide(brushIdx),
        directives: { resize: {} },
      },
    });

    await flushPromises();
    expect(wrapper.findAll('.ev-chart-brush-wrapper').length).toBe(1);
    expect(chartInstances.length).toBe(1);

    // 새 객체, 같은 내용
    await wrapper.setProps({ options: { chartIdx: 0, height: 100 } });
    await nextTick();
    await flushPromises();
    expect(wrapper.findAll('.ev-chart-brush-wrapper').length).toBe(1);

    await wrapper.setProps({ options: { chartIdx: 0, height: 100 } });
    await nextTick();
    await flushPromises();
    expect(wrapper.findAll('.ev-chart-brush-wrapper').length).toBe(1);
    expect(chartInstances.length).toBe(1);
  });

  it('rebuilds one chart when the brush chartIdx changes', async () => {
    const brushIdx = reactive({ start: 0, end: 2, isUseButton: false, isUseScroll: false });
    const provide = makeProvide(brushIdx);
    provide.evChartClone.data.push({
      labels: ['a', 'b'],
      series: { s2: { name: 's2' } },
      data: { s2: [4, 5] },
    });
    const wrapper = mount(EvChartBrush, {
      props: { options: { chartIdx: 0, height: 100 } },
      global: {
        provide,
        directives: { resize: {} },
      },
    });
    await flushPromises();

    await wrapper.setProps({ options: { chartIdx: 1, height: 100 } });
    await nextTick();
    await flushPromises();
    expect(wrapper.findAll('.ev-chart-brush-wrapper').length).toBe(1);
  });
});
