import { describe, it, expect, vi, afterEach } from 'vitest';
import { mount } from '@vue/test-utils';
import EvWindow from './Window.vue';
import EvMessageBox from '@/components/messageBox/MessageBox.vue';
import EvMessage from '@/components/message/Message.vue';

const stubs = { global: { stubs: { teleport: true } } };

const pressEscape = () => {
  document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 27, code: 'Escape' }));
};

const wrappers = [];
const mountTracked = (component, options) => {
  const wrapper = mount(component, options);
  wrappers.push(wrapper);
  return wrapper;
};

afterEach(() => {
  while (wrappers.length) wrappers.pop().unmount();
});

describe('Escape closes only the topmost overlay', () => {
  it('closes the message box above a window but keeps the window open', () => {
    const win = mountTracked(EvWindow, {
      props: { visible: true, escClose: true },
      ...stubs,
    });
    const onClose = vi.fn();
    mountTracked(EvMessageBox, {
      props: { message: '확인', onClose },
      ...stubs,
    });

    pressEscape();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(win.emitted('update:visible')).toBeUndefined();
  });

  it('does not close the window once the message box is closed', () => {
    const win = mountTracked(EvWindow, {
      props: { visible: true, escClose: true },
      ...stubs,
    });
    const onClose = vi.fn();
    mountTracked(EvMessageBox, {
      props: { message: '확인', onClose },
      ...stubs,
    });

    pressEscape();
    pressEscape();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(win.emitted('update:visible')).toBeTruthy();
    expect(win.emitted('update:visible')[0]).toEqual([false]);
  });

  it('with two message boxes, Escape closes them one at a time from the top', () => {
    mountTracked(EvWindow, {
      props: { visible: true, escClose: true },
      ...stubs,
    });
    const firstClose = vi.fn();
    const secondClose = vi.fn();
    mountTracked(EvMessageBox, {
      props: { message: 'first', onClose: firstClose },
      ...stubs,
    });
    mountTracked(EvMessageBox, {
      props: { message: 'second', onClose: secondClose },
      ...stubs,
    });

    pressEscape();
    expect(secondClose).toHaveBeenCalledTimes(1);
    expect(firstClose).not.toHaveBeenCalled();

    pressEscape();
    expect(firstClose).toHaveBeenCalledTimes(1);
  });

  it('closes a $message above a window without closing the window', () => {
    const win = mountTracked(EvWindow, {
      props: { visible: true, escClose: true },
      ...stubs,
    });
    const onClose = vi.fn();
    mountTracked(EvMessage, {
      props: { message: 'hello', onClose },
      ...stubs,
    });

    pressEscape();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(win.emitted('update:visible')).toBeUndefined();
  });
});
