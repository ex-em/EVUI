import { describe, it, expect, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import EvIcon from './Icon.vue';

describe('EvIcon dbl-click', () => {
  it('emits dbl-click once on double click', async () => {
    const wrapper = mount(EvIcon, {
      props: { icon: 'ev-icon-search' },
    });

    await wrapper.trigger('dblclick');

    expect(wrapper.emitted('dbl-click')).toBeTruthy();
    expect(wrapper.emitted('dbl-click')).toHaveLength(1);
  });

  it('does not emit dbl-click on a single click', async () => {
    const wrapper = mount(EvIcon, {
      props: { icon: 'ev-icon-search' },
    });

    await wrapper.trigger('click');

    expect(wrapper.emitted('dbl-click')).toBeFalsy();
    expect(wrapper.emitted('click')).toHaveLength(1);
  });

  it('calls a native @dblclick listener once', async () => {
    const nativeHandler = vi.fn();
    const wrapper = mount(EvIcon, {
      props: { icon: 'ev-icon-search' },
      attrs: { onDblclick: nativeHandler },
    });

    await wrapper.trigger('dblclick');

    expect(nativeHandler).toHaveBeenCalledTimes(1);
  });
});
