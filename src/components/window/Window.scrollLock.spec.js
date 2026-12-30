import { describe, it, expect, afterEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import EvWindow from './Window.vue';

const globalStubs = {
  global: {
    stubs: { teleport: true },
  },
};

const bodyLocked = () => document.body.classList.contains('ev-window-scroll-lock');

describe('EvWindow scroll lock (#2411)', () => {
  afterEach(() => {
    document.body.className = '';
    document.body.style.removeProperty('padding-right');
  });

  it('visible=true로 마운트하면 body를 잠근다', () => {
    const wrapper = mount(EvWindow, {
      props: { visible: true },
      ...globalStubs,
    });

    expect(bodyLocked()).toBe(true);
    wrapper.unmount();
  });

  it('창을 연 채 언마운트하면 잠금이 풀린다', () => {
    const wrapper = mount(EvWindow, {
      props: { visible: true },
      ...globalStubs,
    });
    expect(bodyLocked()).toBe(true);

    wrapper.unmount();

    expect(bodyLocked()).toBe(false);
    expect(document.body.style.paddingRight).toBe('');
  });

  it('두 창을 같은 틱에 닫아도 잠금이 풀린다', async () => {
    const first = mount(EvWindow, { props: { visible: true }, ...globalStubs });
    const second = mount(EvWindow, { props: { visible: true }, ...globalStubs });
    expect(bodyLocked()).toBe(true);

    await first.setProps({ visible: false });
    await second.setProps({ visible: false });
    await flushPromises();

    expect(bodyLocked()).toBe(false);
    first.unmount();
    second.unmount();
  });

  it('여러 창 중 하나만 닫으면 잠금이 유지된다', async () => {
    const first = mount(EvWindow, { props: { visible: true }, ...globalStubs });
    const second = mount(EvWindow, { props: { visible: true }, ...globalStubs });

    await first.setProps({ visible: false });
    await flushPromises();
    expect(bodyLocked()).toBe(true);

    await second.setProps({ visible: false });
    await flushPromises();
    expect(bodyLocked()).toBe(false);
    first.unmount();
    second.unmount();
  });

  it('hideScroll이 false이면 잠그지 않는다', () => {
    const wrapper = mount(EvWindow, {
      props: { visible: true, hideScroll: false },
      ...globalStubs,
    });

    expect(bodyLocked()).toBe(false);
    wrapper.unmount();
  });
});
