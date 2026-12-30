import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import EvTree from './Tree.vue';

describe('EvTree Component', () => {
  const sampleData = [
    {
      title: '루트',
      children: [{ title: '자식1' }, { title: '자식2' }],
    },
  ];

  describe('렌더링', () => {
    it('기본 트리가 렌더링된다', () => {
      const wrapper = mount(EvTree, {
        props: { data: sampleData },
      });

      expect(wrapper.find('.ev-tree-view').exists()).toBe(true);
    });

    it('데이터가 없으면 빈 텍스트가 표시된다', () => {
      const wrapper = mount(EvTree, {
        props: { data: [] },
      });

      expect(wrapper.text()).toContain('No Data');
    });

    it('커스텀 emptyText가 표시된다', () => {
      const wrapper = mount(EvTree, {
        props: { data: [], emptyText: '데이터 없음' },
      });

      expect(wrapper.text()).toContain('데이터 없음');
    });
  });

  describe('기본값', () => {
    it('컴포넌트 이름이 EvTree이다', () => {
      expect(EvTree.name).toBe('EvTree');
    });

    it('기본 data는 빈 배열이다', () => {
      expect(EvTree.props.data.default()).toEqual([]);
    });

    it('기본 useCheckbox는 false이다', () => {
      expect(EvTree.props.useCheckbox.default).toBe(false);
    });

    it('기본 emptyText는 No Data이다', () => {
      expect(EvTree.props.emptyText.default).toBe('No Data');
    });

    it('기본 searchWord는 빈 문자열이다', () => {
      expect(EvTree.props.searchWord.default).toBe('');
    });

    it('기본 searchIncludeChildren은 false이다', () => {
      expect(EvTree.props.searchIncludeChildren.default).toBe(false);
    });

    it('기본 contextMenuItems는 빈 배열이다', () => {
      expect(EvTree.props.contextMenuItems.default()).toEqual([]);
    });
  });

  describe('다중 루트 데이터 (#2321)', () => {
    const multiRootData = [
      { title: 'R1', value: 'r1', expand: true, children: [{ title: 'c1', value: 'c1' }] },
      { title: 'R2', value: 'r2', expand: true, children: [{ title: 'x1', value: 'x1' }] },
    ];

    it('두 번째 루트 노드를 클릭해도 click-node가 emit된다', async () => {
      const wrapper = mount(EvTree, { props: { data: multiRootData } });
      const titles = wrapper.findAll('.ev-tree-title');
      expect(titles.map((t) => t.text())).toEqual(['R1', 'c1', 'R2', 'x1']);
      await titles[2].trigger('click');
      expect(wrapper.emitted('click-node').at(-1)).toEqual([{ title: 'R2', value: 'r2' }]);
      await titles[3].trigger('click');
      expect(wrapper.emitted('click-node').at(-1)).toEqual([{ title: 'x1', value: 'x1' }]);
    });

    it('두 번째 루트의 자식 클릭도 이전 선택을 해제한다', async () => {
      const wrapper = mount(EvTree, { props: { data: multiRootData } });
      const titles = wrapper.findAll('.ev-tree-title');
      await titles[0].trigger('click');
      expect(wrapper.findAll('.ev-tree-title-selected').length).toBe(1);
      await titles[2].trigger('click');
      expect(wrapper.findAll('.ev-tree-title-selected').length).toBe(1);
      expect(wrapper.findAll('.ev-tree-title')[2].classes()).toContain('ev-tree-title-selected');
    });
  });
});
