import { describe, it, expect, afterEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import EvWindow from './Window.vue';

const stub = { global: { stubs: { teleport: true } } };
const wait = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));
const z = (wrapper) => parseInt(wrapper.find('.ev-window').element.style.zIndex, 10);
const dimZ = (wrapper) => parseInt(wrapper.find('.ev-window-dim-layer').element.style.zIndex, 10);

describe('EvWindow z-index reassignment (#2421)', () => {
  const wrappers = [];
  const open = (props) => {
    const wrapper = mount(EvWindow, { props: { visible: true, ...props }, ...stub });
    wrappers.push(wrapper);
    return wrapper;
  };

  afterEach(() => {
    wrappers.splice(0).forEach((w) => w.unmount());
    document.body.innerHTML = '';
  });

  it('does not touch dim layers of other windows and keeps modal above non-modal', async () => {
    const plain = open({ isModal: false });
    await wait(20);

    const modal = open({ isModal: true });
    await wait(20);
    await flushPromises();

    expect(z(modal)).toBeGreaterThan(z(plain));
    expect(dimZ(modal)).toBe(z(modal));
    expect(plain.find('.ev-window-dim-layer').exists()).toBe(false);
  });

  it('gives a modal its own dim z-index equal to its window after many opens', async () => {
    const plain = open({ isModal: false });
    await wait(20);
    for (let i = 0; i < 55; i += 1) {
      const m = open({ isModal: true });
      // eslint-disable-next-line no-await-in-loop
      await wait(2);
      m.unmount();
      wrappers.pop();
    }
    const last = open({ isModal: true });
    await wait(30);

    expect(dimZ(last)).toBe(z(last));
    expect(z(last)).toBeGreaterThan(z(plain));
  });
});
