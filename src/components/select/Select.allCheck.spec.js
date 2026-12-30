import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, ref, nextTick } from 'vue';
import EvSelect from './Select.vue';

const ITEMS = [
  { name: 'a1', value: 'a1' },
  { name: 'a2', value: 'a2' },
  { name: 'b1', value: 'b1' },
  { name: 'b2', value: 'b2' },
];

const mountSelect = ({ items = ITEMS, modelValue = [], props = {} } = {}) => {
  const Harness = defineComponent({
    components: { EvSelect },
    setup() {
      const val = ref(modelValue);
      const itemList = ref(items);
      return { val, itemList };
    },
    template: `<ev-select v-model="val" :items="itemList" multiple checkable filterable all-check-label="Select All" :prop="props" />`,
    props: { props: { type: Object, default: () => props } },
  });
  const wrapper = mount(Harness, {
    global: { directives: { clickoutside: {} } },
  });
  return wrapper;
};

const open = async (wrapper) => {
  await wrapper.find('.ev-select-tag-wrapper').trigger('click');
  await nextTick();
};

const allChecked = (wrapper) => {
  const row = wrapper.find('.all-check');
  return row.classes().includes('selected');
};

const search = async (wrapper, text) => {
  const input = wrapper.find('.ev-input-query');
  await input.setValue(text);
  await nextTick();
};

const clickAllCheck = async (wrapper) => {
  await wrapper.find('.all-check input').setValue(true);
  await nextTick();
  await nextTick();
};

describe('EvSelect allCheck 판정 (#2407)', () => {
  it('처음부터 모두 선택된 값으로 마운트하면 전체선택이 켜져 있다', async () => {
    const wrapper = mountSelect({ modelValue: ['a1', 'a2', 'b1', 'b2'] });
    await open(wrapper);
    expect(allChecked(wrapper)).toBe(true);

    await wrapper.find('.all-check input').setValue(false);
    await nextTick();
    await nextTick();
    expect(allChecked(wrapper)).toBe(false);
    expect(wrapper.vm.val).toEqual([]);
  });

  it('일부만 선택하고 검색 결과를 모두 골라도 전체선택은 꺼져 있다', async () => {
    const wrapper = mountSelect({ modelValue: ['b1'] });
    await open(wrapper);
    await search(wrapper, 'a');
    await wrapper.findAll('.ev-select-dropbox-ul .ev-select-dropbox-item')[0].trigger('click');
    await nextTick();
    expect(wrapper.vm.val).toEqual(['b1', 'a1']);
    expect(allChecked(wrapper)).toBe(false);
  });

  it('검색 중 전체선택 후 검색어를 지우면 4개 중 2개만 선택이라 꺼져 있다', async () => {
    const wrapper = mountSelect();
    await open(wrapper);
    await search(wrapper, 'a');
    await clickAllCheck(wrapper);
    expect(wrapper.vm.val).toEqual(['a1', 'a2']);
    expect(allChecked(wrapper)).toBe(true);

    await search(wrapper, '');
    expect(allChecked(wrapper)).toBe(false);
  });

  it('전체선택 뒤 items가 늘어나면 꺼져 있다', async () => {
    const wrapper = mountSelect();
    await open(wrapper);
    await clickAllCheck(wrapper);
    expect(allChecked(wrapper)).toBe(true);

    wrapper.vm.itemList = [...ITEMS, { name: 'c1', value: 'c1' }];
    await nextTick();
    expect(allChecked(wrapper)).toBe(false);
  });

  it('disabled 항목은 판정에서 제외한다', async () => {
    const items = [
      { name: 'a', value: 'a', disabled: true },
      { name: 'b', value: 'b' },
      { name: 'c', value: 'c' },
    ];
    const wrapper = mountSelect({ items, modelValue: ['a'] });
    await open(wrapper);
    expect(allChecked(wrapper)).toBe(false);

    await clickAllCheck(wrapper);
    expect(wrapper.vm.val).toEqual(['b', 'c']);
    expect(allChecked(wrapper)).toBe(true);
  });
});
