import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import EvWindow from './Window.vue';

describe('EvWindow without a header', () => {
  const globalStubs = {
    global: {
      stubs: { teleport: true },
    },
  };

  const mountWindow = (props) =>
    mount(EvWindow, {
      props: { visible: true, ...props },
      slots: { default: 'body content' },
      ...globalStubs,
    });

  it('does not throw on mousemove when draggable has no header', async () => {
    const wrapper = mountWindow({ draggable: true });
    expect(wrapper.find('.ev-window-header').exists()).toBe(false);

    await wrapper.find('.ev-window').trigger('mousemove', { clientX: 10, clientY: 10 });
  });

  it('does not throw on mousedown when resizable has no header', async () => {
    const wrapper = mountWindow({ resizable: true });

    await wrapper.find('.ev-window-content').trigger('mousedown', {
      clientX: 10,
      clientY: 10,
      button: 0,
    });
  });
});
