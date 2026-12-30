import { describe, it, expect } from 'vitest';
import { nextTick } from 'vue';
import { mount } from '@vue/test-utils';
import EvTree from './Tree.vue';
import TreeNode from './TreeNode.vue';

describe('EvTree data initialization (#2419)', () => {
  it('asynchronously loaded data checks parents and emits check', async () => {
    const wrapper = mount(EvTree, {
      props: { data: [], useCheckbox: true },
      global: { stubs: { 'ev-checkbox': true, 'ev-icon': true, 'ev-context-menu': true } },
    });

    const loaded = [
      {
        title: 'root',
        children: [
          { title: 'a', checked: true },
          { title: 'b', checked: true },
        ],
      },
    ];
    await wrapper.setProps({ data: loaded });
    await nextTick();

    expect(loaded[0].checked).toBe(true);
    const checkEvents = wrapper.emitted('check');
    expect(checkEvents).toBeTruthy();
    expect(checkEvents[checkEvents.length - 1][0].some((n) => n.title === 'root')).toBe(true);
  });

  it('does not emit check when replaced data has no checked nodes', async () => {
    const wrapper = mount(EvTree, {
      props: { data: [{ title: 'a', checked: true }], useCheckbox: true },
      global: { stubs: { 'ev-checkbox': true, 'ev-icon': true, 'ev-context-menu': true } },
    });
    const before = wrapper.emitted('check')?.length ?? 0;

    await wrapper.setProps({ data: [{ title: 'b' }] });
    await nextTick();

    expect(wrapper.emitted('check')?.length ?? 0).toBe(before);
  });

  it('applies searchWord given at mount and keeps it when data is replaced', async () => {
    const wrapper = mount(EvTree, {
      props: {
        data: [{ title: 'apple' }, { title: 'banana' }],
        searchWord: 'apple',
      },
      global: { stubs: { 'ev-checkbox': true, 'ev-icon': true, 'ev-context-menu': true } },
    });

    const rows = () => wrapper.findAll('.ev-tree-children');
    expect(rows()[0].isVisible()).toBe(true);
    expect(rows()[1].isVisible()).toBe(false);

    await wrapper.setProps({ data: [{ title: 'apple2' }, { title: 'banana2' }] });
    await nextTick();

    expect(rows()[0].isVisible()).toBe(true);
    expect(rows()[1].isVisible()).toBe(false);
  });

  it('keeps parent check state in sync when a child is checked after data loads', async () => {
    const data = [
      {
        title: 'root',
        children: [{ title: 'a', checked: true }, { title: 'b' }],
      },
    ];
    const wrapper = mount(EvTree, {
      props: { data: [], useCheckbox: true },
      global: { stubs: { 'ev-checkbox': true, 'ev-icon': true, 'ev-context-menu': true } },
    });

    await wrapper.setProps({ data });
    await nextTick();

    const treeNode = wrapper.findComponent(TreeNode);
    treeNode.vm.$emit('update-checked-info', { nodeKey: 2, isChecked: true });
    await nextTick();

    expect(data[0].checked).toBe(true);
    const events = wrapper.emitted('check');
    const last = events[events.length - 1][0];
    expect(last.some((n) => n.title === 'root')).toBe(true);
  });
});
