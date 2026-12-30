import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import EvDatePicker from './datePicker/DatePicker.vue';
import EvTextField from './textField/TextField.vue';
import EvSlider from './slider/Slider.vue';
import EvCheckbox from './checkbox/Checkbox.vue';
import EvInputNumber from './inputNumber/InputNumber.vue';

describe('disabled and readonly guards (#2401)', () => {
  it('DatePicker does not clear its value when disabled', async () => {
    const wrapper = mount(EvDatePicker, {
      props: { modelValue: '2024-01-01', disabled: true, clearable: true },
    });
    const clearIcon = wrapper.find('.ev-input-suffix');
    if (clearIcon.exists()) {
      await clearIcon.trigger('click');
    }
    expect(wrapper.emitted('update:modelValue')).toBeFalsy();
  });

  it('DatePicker range text inputs are disabled and readonly', () => {
    const wrapper = mount(EvDatePicker, {
      props: { mode: 'dateRange', modelValue: [], disabled: true, enableTextInput: true },
    });
    const inputs = wrapper.findAll('.ev-date-picker-range-input');
    expect(inputs.length).toBeGreaterThan(0);
    inputs.forEach((input) => {
      expect(input.attributes('disabled')).toBeDefined();
    });
  });

  it('TextField clear icon does nothing when disabled or readonly', async () => {
    const disabledWrapper = mount(EvTextField, {
      props: { modelValue: 'abc', type: 'text', clearable: true, disabled: true },
    });
    await disabledWrapper.find('.icon-clear').trigger('click');
    expect(disabledWrapper.emitted('update:modelValue')).toBeFalsy();

    const readonlyWrapper = mount(EvTextField, {
      props: { modelValue: 'abc', type: 'text', clearable: true, readonly: true },
    });
    await readonlyWrapper.find('.icon-clear').trigger('click');
    expect(readonlyWrapper.emitted('update:modelValue')).toBeFalsy();
  });

  it('Slider passes disabled and readonly to its showInput inputs', () => {
    const wrapper = mount(EvSlider, {
      props: { modelValue: 50, showInput: true, disabled: true, readonly: true },
      global: { components: { 'ev-input-number': EvInputNumber } },
    });
    const inputNumber = wrapper.findComponent(EvInputNumber);
    expect(inputNumber.exists()).toBe(true);
    expect(inputNumber.props('disabled')).toBe(true);
    expect(inputNumber.props('readonly')).toBe(true);
  });

  it('Slider range inputs also receive disabled and readonly', () => {
    const wrapper = mount(EvSlider, {
      props: { modelValue: [20, 80], range: true, showInput: true, disabled: true, readonly: true },
      global: { components: { 'ev-input-number': EvInputNumber } },
    });
    const inputs = wrapper.findAllComponents(EvInputNumber);
    expect(inputs.length).toBe(2);
    inputs.forEach((input) => {
      expect(input.props('disabled')).toBe(true);
      expect(input.props('readonly')).toBe(true);
    });
  });

  it('Checkbox readonly blocks toggling by click and space', async () => {
    const wrapper = mount(EvCheckbox, {
      props: { modelValue: false, readonly: true },
      attachTo: document.body,
    });
    const input = wrapper.find('.ev-checkbox-input');
    input.element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted('update:modelValue')).toBeFalsy();
    expect(input.element.checked).toBe(false);

    const key = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    input.element.dispatchEvent(key);
    await wrapper.vm.$nextTick();
    expect(key.defaultPrevented).toBe(true);
    wrapper.unmount();
  });
});
