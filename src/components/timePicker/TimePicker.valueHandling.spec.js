import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import EvTimePicker from './TimePicker.vue';

const setInput = async (input, value) => {
  await input.setValue(value);
  await input.trigger('change');
};

describe('EvTimePicker value handling (#2408)', () => {
  it('works with default props without throwing and saves the typed value', async () => {
    const wrapper = mount(EvTimePicker);
    const inputs = wrapper.findAll('.ev-input');

    await setInput(inputs[0], '09:00');

    expect(wrapper.emitted('update:modelValue')).toBeTruthy();
    expect(wrapper.emitted('update:modelValue').at(-1)[0]).toEqual(['09:00', '']);
    expect(inputs[0].element.value).toBe('09:00');
  });

  it('does not store the string "undefined" for an invalid range value on []', async () => {
    const wrapper = mount(EvTimePicker, { props: { modelValue: [], type: 'range' } });
    const inputs = wrapper.findAll('.ev-input');

    await setInput(inputs[0], '9:00');

    const update = wrapper.emitted('update:modelValue');
    const change = wrapper.emitted('change');
    const values = [...(update || []).map((e) => e[0]), ...(change || []).map((e) => e[1])];
    expect(JSON.stringify(values)).not.toContain('undefined');
  });

  it('emits a new array for range input instead of mutating the prop', async () => {
    const model = Object.freeze(['09:00', '18:00']);
    const wrapper = mount(EvTimePicker, { props: { modelValue: model, type: 'range' } });
    const inputs = wrapper.findAll('.ev-input');

    await setInput(inputs[0], '10:00');

    expect(wrapper.emitted('update:modelValue').at(-1)[0]).toEqual(['10:00', '18:00']);
    expect(model).toEqual(['09:00', '18:00']);
  });

  it('reverts single invalid input to the latest parent value without an error border', async () => {
    const wrapper = mount(EvTimePicker, { props: { modelValue: '09:00', type: 'single' } });
    const input = wrapper.find('.ev-input');

    await wrapper.setProps({ modelValue: '13:00' });
    await setInput(input, 'abc');

    expect(input.element.value).toBe('13:00');
    expect(wrapper.find('.ev-time-picker-wrapper.error').exists()).toBe(false);
    expect(wrapper.emitted('change').at(-1)[1]).toBe('13:00');
  });

  it('single mode emits update:modelValue for a valid value', async () => {
    const wrapper = mount(EvTimePicker, { props: { modelValue: '09:00', type: 'single' } });
    const input = wrapper.find('.ev-input');

    await setInput(input, '10:30');

    expect(wrapper.emitted('update:modelValue').at(-1)[0]).toBe('10:30');
    expect(wrapper.emitted('change').at(-1)[1]).toBe('10:30');
  });

  it('reverts a range start later than the end to the previous start', async () => {
    const wrapper = mount(EvTimePicker, {
      props: { modelValue: ['09:00', '18:00'], type: 'range' },
    });
    const inputs = wrapper.findAll('.ev-input');

    await setInput(inputs[0], '19:00');

    expect(inputs[0].element.value).toBe('09:00');
    expect(wrapper.emitted('change').at(-1)[1]).toEqual(['09:00', '18:00']);
  });

  it('allows clearing a single value to an empty string', async () => {
    const wrapper = mount(EvTimePicker, { props: { modelValue: '', type: 'single' } });
    const input = wrapper.find('.ev-input');

    await setInput(input, '09:00');
    expect(wrapper.emitted('update:modelValue').at(-1)[0]).toBe('09:00');

    await wrapper.setProps({ modelValue: '09:00' });
    await setInput(input, '');
    expect(wrapper.emitted('update:modelValue').at(-1)[0]).toBe('');
  });
});
