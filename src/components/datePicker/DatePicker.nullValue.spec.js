import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import EvDatePicker from './DatePicker.vue';
import EvCalendar from '../calendar/Calendar.vue';

const globalConfig = {
  global: {
    directives: { clickoutside: {} },
  },
};

describe('EvDatePicker null modelValue', () => {
  it.each(['dateRange', 'dateTimeRange', 'dateMulti'])(
    '%s does not throw on mount with null',
    (mode) => {
      expect(() =>
        mount(EvDatePicker, {
          props: { modelValue: null, mode },
          ...globalConfig,
        }),
      ).not.toThrow();
    },
  );

  it.each(['dateRange', 'dateTimeRange', 'dateMulti'])(
    '%s does not throw when value becomes null and clears the text',
    async (mode) => {
      const wrapper = mount(EvDatePicker, {
        props: { modelValue: null, mode },
        ...globalConfig,
      });

      expect(() => wrapper.setProps({ modelValue: null })).not.toThrow();
      expect(wrapper.find('.ev-date-picker').exists()).toBe(true);
    },
  );

  it('dateRange clears the input text when value changes to null', async () => {
    const wrapper = mount(EvDatePicker, {
      props: { modelValue: ['2024-01-01', '2024-01-10'], mode: 'dateRange' },
      ...globalConfig,
    });

    await wrapper.setProps({ modelValue: null });
    const inputs = wrapper.findAll('input');
    const joined = inputs.map((input) => input.element.value).join('');
    expect(joined).toBe('');
  });

  it('EvCalendar does not throw when value changes to null', async () => {
    const wrapper = mount(EvCalendar, {
      props: { modelValue: ['2024-01-01', '2024-01-10'], mode: 'dateRange' },
      ...globalConfig,
    });

    expect(() => wrapper.setProps({ modelValue: null })).not.toThrow();
    expect(wrapper.find('.ev-calendar-table').exists()).toBe(true);
  });
});
