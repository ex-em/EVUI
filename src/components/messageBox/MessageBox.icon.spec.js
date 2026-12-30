import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import EvMessageBox from './MessageBox.vue';

describe('EvMessageBox type icon', () => {
  const globalStubs = {
    global: {
      stubs: { teleport: true },
    },
  };

  const mountBox = (props) =>
    mount(EvMessageBox, {
      props: { message: 'hello', ...props },
      ...globalStubs,
    });

  it('shows an icon for each type when iconClass is not set', () => {
    const expected = {
      success: 'ev-icon-arrow-check',
      warning: 'ev-icon-warning2',
      error: 'ev-icon-warning3',
      info: 'ev-icon-info2',
    };

    Object.entries(expected).forEach(([type, icon]) => {
      const wrapper = mountBox({ type });
      expect(wrapper.find('.ev-message-box-icon').exists()).toBe(true);
      expect(wrapper.find('.ev-message-box-icon i').classes()).toContain(icon);
      expect(wrapper.find('.ev-message-box').classes()).toContain('has-icon');
    });
  });

  it('does not show an icon when neither type nor iconClass is set', () => {
    const wrapper = mountBox({});
    expect(wrapper.find('.ev-message-box-icon').exists()).toBe(false);
    expect(wrapper.find('.ev-message-box').classes()).not.toContain('has-icon');
  });

  it('prefers iconClass over the type icon', () => {
    const wrapper = mountBox({ type: 'success', iconClass: 'ev-icon-custom' });
    expect(wrapper.find('.ev-message-box-icon i').classes()).toContain('ev-icon-custom');
    expect(wrapper.find('.ev-message-box-icon i').classes()).not.toContain('ev-icon-arrow-check');
  });
});
