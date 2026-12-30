import { describe, it, expect, vi, afterEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import EvMessageBox from './MessageBox.vue';
import EvMessage from '../message/Message.vue';
import EvNotification from '../notification/Notification.vue';

const globalStubs = {
  global: {
    stubs: { teleport: true },
  },
};

const pressEsc = async () => {
  const event = new KeyboardEvent('keydown', { key: 'Escape' });
  Object.defineProperty(event, 'keyCode', { value: 27 });
  document.dispatchEvent(event);
  await flushPromises();
};

describe('닫기 콜백은 한 번만 호출된다 (#2413)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('MessageBox OK 버튼을 두 번 누르면 onClose("ok")가 한 번만 호출된다', async () => {
    const onClose = vi.fn();
    const wrapper = mount(EvMessageBox, {
      props: { message: '확인', onClose },
      ...globalStubs,
    });

    await wrapper.find('.ev-message-box-confirm').trigger('click');
    await wrapper.find('.ev-message-box-confirm').trigger('click');

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledWith('ok');
  });

  it('MessageBox를 ESC로 닫으면 onClose("cancel")가 호출된다', async () => {
    const onClose = vi.fn();
    mount(EvMessageBox, {
      props: { message: '확인', onClose },
      ...globalStubs,
    });
    await flushPromises();

    await pressEsc();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledWith('cancel');
  });

  it('MessageBox를 연속으로 닫아도 onClose는 한 번만 호출된다', async () => {
    const onClose = vi.fn();
    const wrapper = mount(EvMessageBox, {
      props: { message: '확인', onClose, showClose: true },
      ...globalStubs,
    });

    await wrapper.find('.ev-message-box-confirm').trigger('click');
    await wrapper.find('.ev-message-box-cancel').trigger('click');

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Message X 버튼을 두 번 누르면 onClose가 한 번만 호출된다', async () => {
    const onClose = vi.fn();
    const wrapper = mount(EvMessage, {
      props: { message: '알림', onClose, showClose: true },
      ...globalStubs,
    });

    await wrapper.find('.ev-message-close').trigger('click');
    await wrapper.find('.ev-message-close').trigger('click');

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Notification X 버튼을 두 번 누르면 onClose가 한 번만 호출된다', async () => {
    const onClose = vi.fn();
    const wrapper = mount(EvNotification, {
      props: { message: '알림', onClose, showClose: true },
      ...globalStubs,
    });

    await wrapper.find('.ev-notification-close').trigger('click');
    await wrapper.find('.ev-notification-close').trigger('click');

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
