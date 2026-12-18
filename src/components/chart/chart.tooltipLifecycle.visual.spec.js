import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-vue';
import { h, KeepAlive, nextTick, ref } from 'vue';
import EvChart from './Chart.vue';

const data = {
  series: { sql: { name: 'SQL' } },
  labels: Array.from({ length: 5 }, (_, i) => new Date(2026, 0, 1, 0, i)),
  data: { sql: [10, 20, 30, 20, 10] },
};

const options = {
  type: 'line',
  width: '400px',
  height: '240px',
  legend: { show: false },
  axesX: [{ type: 'time', interval: 'minute', timeFormat: 'HH:mm' }],
  axesY: [{ type: 'linear' }],
};

afterEach(() => {
  vi.useRealTimers();
});

const hoverTwice = (container) => {
  const canvas = container.querySelector('canvas.overlay-canvas');
  const { left, top, width, height } = canvas.getBoundingClientRect();
  const hover = (x) => {
    const clientX = left + width * x;
    const clientY = top + height / 2;
    canvas.dispatchEvent(new MouseEvent('mousemove', { clientX, clientY }));
  };

  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  hover(0.5);
  hover(0.7);
  const tooltip = document.querySelector('.ev-chart-tooltip');
  expect(tooltip.style.display).toBe('block');
  return { hover, tooltip };
};

it('KeepAlive로 차트를 숨기면 대기 중인 마우스 이동이 툴팁을 다시 띄우지 않는다', async () => {
  const active = ref(true);
  const { container } = render({
    render: () => h(KeepAlive, null, () => (active.value ? h(EvChart, { data, options }) : null)),
  });
  await new Promise((resolve) => requestAnimationFrame(resolve));
  const { hover, tooltip } = hoverTwice(container);

  active.value = false;
  await nextTick();
  expect(tooltip.style.display).toBe('none');
  vi.advanceTimersByTime(50);
  expect(tooltip.style.display).toBe('none');

  active.value = true;
  await nextTick();
  hover(0.5);
  expect(tooltip.style.display).toBe('block');
});

it('차트를 언마운트하면 대기 중인 마우스 이동이 파괴된 캔버스를 참조하지 않는다', async () => {
  const { container, unmount } = render(EvChart, { props: { data, options } });
  await new Promise((resolve) => requestAnimationFrame(resolve));
  const { tooltip } = hoverTwice(container);

  unmount();
  expect(tooltip.isConnected).toBe(false);
  expect(() => vi.advanceTimersByTime(50)).not.toThrow();
});
