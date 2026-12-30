import { describe, it, expect } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { nextTick } from 'vue';
import EvContextMenu from './ContextMenu.vue';

const globalStubs = {
  global: {
    stubs: { teleport: true },
    directives: { clickoutside: {} },
  },
};

const items = [
  {
    text: 'A',
    children: [
      {
        text: 'A1',
        children: [{ text: 'A1a' }, { text: 'A1b' }],
      },
    ],
  },
  {
    text: 'B',
    children: [{ text: 'B1', children: [{ text: 'B1a' }] }, { text: 'B2' }],
  },
];

const visibleTexts = (wrapper) =>
  wrapper
    .findAll('.ev-menu-li')
    .filter((li) => li.element.style.display !== 'none')
    .map((li) => li.text());

const hoverItem = async (wrapper, text) => {
  const li = wrapper
    .findAll('.ev-menu-li')
    .find((item) => item.element.style.display !== 'none' && item.find('.ev-menu-li-text').text() === text);
  await li.trigger('mouseenter');
  await nextTick();
  await flushPromises();
};

describe('EvContextMenu submenu state when moving to another item (#2420)', () => {
  it('다른 1단계 항목으로 옮기면 이전 3단계 메뉴가 남지 않는다', async () => {
    const wrapper = mount(EvContextMenu, { props: { items }, ...globalStubs });
    await wrapper.vm.show({ pageX: 0, pageY: 0, clientX: 0, clientY: 0 });
    await nextTick();

    await hoverItem(wrapper, 'A');
    await hoverItem(wrapper, 'A1');
    expect(visibleTexts(wrapper)).toContain('A1a');

    await hoverItem(wrapper, 'B');
    const texts = visibleTexts(wrapper);
    expect(texts).toContain('B1');
    expect(texts).not.toContain('A1a');
    expect(texts).not.toContain('A1b');
  });

  it('A로 되돌아왔을 때 3단계 메뉴가 자동으로 열리지 않는다', async () => {
    const wrapper = mount(EvContextMenu, { props: { items }, ...globalStubs });
    await wrapper.vm.show({ pageX: 0, pageY: 0, clientX: 0, clientY: 0 });
    await nextTick();

    await hoverItem(wrapper, 'A');
    await hoverItem(wrapper, 'A1');
    await hoverItem(wrapper, 'B');
    await hoverItem(wrapper, 'A');

    expect(visibleTexts(wrapper)).not.toContain('A1a');
  });
});
