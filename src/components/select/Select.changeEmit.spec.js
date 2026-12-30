import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import EvSelect from './Select.vue';

const items = [
  { name: 'a1', value: 'a1' },
  { name: 'a2', value: 'a2' },
  { name: 'b1', value: 'b1' },
];

const flush = async () => {
  await nextTick();
  await nextTick();
  await nextTick();
};

const mountSelect = (props) =>
  mount(
    {
      components: { EvSelect },
      data: () => ({ value: props.modelValue, changes: [] }),
      methods: { onChange(value) { this.changes.push(value); } },
      template: `<EvSelect v-model="value" v-bind="selectProps" @change="onChange" />`,
      computed: { selectProps: () => props },
    },
    {
      global: { directives: { clickoutside: {} } },
    },
  );

describe('EvSelect change emit', () => {
  it('emits change once when a checkable checkbox is clicked', async () => {
    const wrapper = mountSelect({ items, multiple: true, checkable: true, modelValue: [] });

    await wrapper.find('.ev-select-tag-wrapper').trigger('click');
    await flush();

    const boxes = wrapper.findAll('.ev-checkbox-input');
    expect(boxes.length).toBeGreaterThan(1);
    await boxes[1].setValue(true);
    await flush();

    expect(wrapper.vm.value).toEqual(['a1']);
    expect(wrapper.vm.changes).toEqual([['a1']]);
  });

  it('emits change when all-check is clicked', async () => {
    const wrapper = mountSelect({ items, multiple: true, checkable: true, modelValue: [] });

    await wrapper.find('.ev-select-tag-wrapper').trigger('click');
    await flush();

    await wrapper.find('.all-check').trigger('click');
    await flush();

    expect(wrapper.vm.value).toEqual(['a1', 'a2', 'b1']);
    expect(wrapper.vm.changes).toEqual([['a1', 'a2', 'b1']]);
  });

  it('emits change when the clear icon is clicked in single mode', async () => {
    const wrapper = mountSelect({ items, clearable: true, modelValue: 'a1' });

    await wrapper.find('.ev-icon-error').trigger('click');
    await flush();

    expect(wrapper.vm.value).toBe(null);
    expect(wrapper.vm.changes).toEqual([null]);
  });

  it('emits change when the clear icon is clicked in multiple mode', async () => {
    const wrapper = mountSelect({
      items,
      multiple: true,
      checkable: true,
      clearable: true,
      modelValue: ['a1'],
    });

    await wrapper.find('.ev-icon-error').trigger('click');
    await flush();

    expect(wrapper.vm.value).toEqual([]);
    expect(wrapper.vm.changes).toEqual([[]]);
  });
});
