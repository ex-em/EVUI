import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, ref } from 'vue';
import EvDatePicker from './DatePicker.vue';

const mountRange = (modelValue = []) => {
  const Harness = defineComponent({
    components: { EvDatePicker },
    setup() {
      const val = ref(modelValue);
      return { val };
    },
    template:
      '<ev-date-picker v-model="val" mode="dateRange" enable-text-input />',
  });
  return mount(Harness, { global: { directives: { clickoutside: {} } } });
};

describe('EvDatePicker range text input (#2405)', () => {
  it('빈 값에서 시작일과 종료일을 차례로 입력하면 두 값이 저장된다', async () => {
    const wrapper = mountRange([]);
    const inputs = wrapper.findAll('.ev-date-picker-range-input');
    expect(inputs).toHaveLength(2);

    await inputs[0].setValue('2026-12-01');
    await inputs[0].trigger('change');
    expect(wrapper.vm.val).toEqual([]);
    expect(wrapper.findAll('.ev-date-picker-range-input')).toHaveLength(2);

    await inputs[1].setValue('2026-12-05');
    await inputs[1].trigger('change');
    expect(wrapper.vm.val).toEqual(['2026-12-01', '2026-12-05']);
  });

  it('원소가 하나인 배열은 emit하지 않는다', async () => {
    const wrapper = mountRange([]);
    const inputs = wrapper.findAll('.ev-date-picker-range-input');

    await inputs[0].setValue('2026-12-01');
    await inputs[0].trigger('change');
    expect(wrapper.vm.val).toEqual([]);

    // 잘못된 종료일을 넣어도 한 원소짜리 배열이 나가지 않는다.
    await inputs[1].setValue('2026-12-xx');
    await inputs[1].trigger('change');
    expect(wrapper.vm.val).toEqual([]);
  });

  it('종료칸을 비워도 입력칸이 남아 있고 포커스를 유지한다', async () => {
    const wrapper = mountRange(['2026-12-01', '2026-12-05']);
    let inputs = wrapper.findAll('.ev-date-picker-range-input');
    expect(inputs[1].element.value).toBe('2026-12-05');

    const beforeEndInput = inputs[1].element;
    await inputs[1].setValue('');
    await inputs[1].trigger('change');

    inputs = wrapper.findAll('.ev-date-picker-range-input');
    expect(inputs).toHaveLength(2);
    expect(wrapper.vm.val).toEqual(['2026-12-01', '2026-12-05']);
    expect(inputs[1].element).toBe(beforeEndInput);
    expect(inputs[1].element.value).toBe('');
  });
});
