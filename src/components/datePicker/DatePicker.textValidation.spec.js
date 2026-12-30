import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, ref } from 'vue';
import EvDatePicker from './DatePicker.vue';

const type = async (input, value) => {
  input.element.value = value;
  await input.trigger('input');
};

const mountPicker = ({ mode, modelValue, options }) => {
  const Harness = defineComponent({
    components: { EvDatePicker },
    setup() {
      const val = ref(modelValue);
      return { val, options };
    },
    template: `<ev-date-picker v-model="val" :mode="mode" :options="options" enable-text-input />`,
    props: { mode: { type: String, default: mode } },
  });
  return mount(Harness, { global: { directives: { clickoutside: {} } } });
};

describe('EvDatePicker text input disabledDate and range order (#2404)', () => {
  it('date 모드에서 disabledDate로 막은 날짜를 입력하면 이전 값으로 돌아간다', async () => {
    const wrapper = mountPicker({
      mode: 'date',
      modelValue: '2024-01-10',
      options: { disabledDate: (d) => d.getDate() === 20 },
    });
    const input = wrapper.find('.ev-input');
    await type(input, '2024-01-20');
    await input.trigger('change');
    expect(wrapper.vm.val).toBe('2024-01-10');
    expect(input.element.value).toBe('2024-01-10');
  });

  it('역전된 범위와 막힌 날짜는 저장되지 않는다', async () => {
    const wrapper = mountPicker({
      mode: 'dateRange',
      modelValue: ['2024-01-10', '2024-01-15'],
      options: { disabledDate: [(d) => d.getDate() === 25, (d) => d.getDate() === 26] },
    });
    const inputs = wrapper.findAll('.ev-date-picker-range-input');

    await type(inputs[0], '2024-01-20');
    await type(inputs[1], '2024-01-15');
    await inputs[1].trigger('change');
    expect(wrapper.vm.val).toEqual(['2024-01-10', '2024-01-15']);

    await type(inputs[0], '2024-01-25');
    await type(inputs[1], '2024-01-20');
    await inputs[1].trigger('change');
    expect(wrapper.vm.val).toEqual(['2024-01-10', '2024-01-15']);

    await type(inputs[0], '2024-01-20');
    await type(inputs[1], '2024-01-26');
    await inputs[1].trigger('change');
    expect(wrapper.vm.val).toEqual(['2024-01-10', '2024-01-15']);
  });

  it('dateTimeRange에서도 막힌 날짜는 저장되지 않는다', async () => {
    const wrapper = mountPicker({
      mode: 'dateTimeRange',
      modelValue: ['2024-01-10 09:30:00', '2024-01-15 18:00:00'],
      options: { disabledDate: (d) => d.getDate() === 20 },
    });
    const inputs = wrapper.findAll('.ev-date-picker-range-input');
    await type(inputs[0], '2024-01-20 09:30:00');
    await type(inputs[1], '2024-01-25 18:00:00');
    await inputs[1].trigger('change');
    expect(wrapper.vm.val).toEqual(['2024-01-10 09:30:00', '2024-01-15 18:00:00']);
  });
});
