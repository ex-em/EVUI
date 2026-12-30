import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import EvWindow from './Window.vue';

const globalStubs = {
  global: {
    stubs: { teleport: true },
  },
};

const windowStyle = (wrapper) => wrapper.find('.ev-window').attributes('style');

describe('EvWindow prop changes while open (#2414)', () => {
  it('열린 상태에서 width·height를 바꾸면 바로 반영된다', async () => {
    const wrapper = mount(EvWindow, {
      props: { visible: true, width: 300, height: 200 },
      ...globalStubs,
    });

    expect(windowStyle(wrapper)).toContain('width: 300px');
    expect(windowStyle(wrapper)).toContain('height: 200px');

    await wrapper.setProps({ width: 500, height: 400 });

    expect(windowStyle(wrapper)).toContain('width: 500px');
    expect(windowStyle(wrapper)).toContain('height: 400px');
    wrapper.unmount();
  });

  it('열린 상태에서 fullscreen을 켜고 끄면 크기가 바뀐다', async () => {
    const wrapper = mount(EvWindow, {
      props: { visible: true, width: 300, height: 200 },
      ...globalStubs,
    });

    await wrapper.setProps({ fullscreen: true });
    expect(windowStyle(wrapper)).toContain('width: 100%');
    expect(windowStyle(wrapper)).toContain('height: 100%');

    await wrapper.setProps({ fullscreen: false });
    expect(windowStyle(wrapper)).toContain('width: 300px');
    expect(windowStyle(wrapper)).toContain('height: 200px');
    wrapper.unmount();
  });
});
