import { describe, it, expect } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { defineComponent, ref, shallowRef, h, nextTick } from 'vue';
import EvTabs from './Tabs.vue';

const globalConfig = {
  global: {
    directives: {
      resize: {},
      observeVisibility: {},
    },
  },
};

const panels = [
  { text: '탭1', value: 'tab1' },
  { text: '탭2', value: 'tab2' },
  { text: '탭3', value: 'tab3' },
];

describe('EvTabs close emits update:panels (#2422)', () => {
  it('탭을 닫으면 update:panels 를 새 배열로 emit 한다', async () => {
    const localPanels = panels.map((p) => ({ ...p }));
    const wrapper = mount(EvTabs, {
      props: { modelValue: 'tab1', panels: localPanels, closable: true },
      ...globalConfig,
    });

    await wrapper.findAll('.close-icon')[1].trigger('click');

    const emitted = wrapper.emitted('update:panels');
    expect(emitted).toBeTruthy();
    expect(emitted[0][0].map((p) => p.value)).toEqual(['tab1', 'tab3']);
  });

  it('v-model:panels 와 shallowRef 에서 닫은 탭이 화면에서 사라진다', async () => {
    const Parent = defineComponent({
      setup() {
        const list = shallowRef(panels.map((p) => ({ ...p })));
        const active = ref('tab1');
        return () =>
          h(EvTabs, {
            modelValue: active.value,
            'onUpdate:modelValue': (v) => {
              active.value = v;
            },
            panels: list.value,
            'onUpdate:panels': (v) => {
              list.value = v;
            },
            closable: true,
          });
      },
    });

    const wrapper = mount(Parent, globalConfig);
    expect(wrapper.findAll('.ev-tabs-title')).toHaveLength(3);

    await wrapper.findAll('.close-icon')[1].trigger('click');
    await flushPromises();

    const titles = wrapper.findAll('.ev-tabs-title').map((t) => t.text());
    expect(titles).toHaveLength(2);
    expect(titles.join(' ')).not.toContain('탭2');
  });

  it('v-model:panels 와 ref 에서 활성 탭을 닫으면 이웃 탭이 선택된다', async () => {
    const Parent = defineComponent({
      setup() {
        const list = ref(panels.map((p) => ({ ...p })));
        const active = ref('tab2');
        return () =>
          h(EvTabs, {
            modelValue: active.value,
            'onUpdate:modelValue': (v) => {
              active.value = v;
            },
            panels: list.value,
            'onUpdate:panels': (v) => {
              list.value = v;
            },
            closable: true,
          });
      },
    });

    const wrapper = mount(Parent, globalConfig);
    await wrapper.findAll('.close-icon')[1].trigger('click');
    await nextTick();
    await flushPromises();

    const titles = wrapper.findAll('.ev-tabs-title');
    expect(titles).toHaveLength(2);
    expect(titles.some((t) => t.classes().includes('active'))).toBe(true);
  });

  it(':panels 만 넘기는 경우에도 닫기가 동작한다', async () => {
    const list = ref(panels.map((p) => ({ ...p })));
    const Parent = defineComponent({
      setup() {
        return () =>
          h(EvTabs, {
            modelValue: 'tab1',
            panels: list.value,
            closable: true,
          });
      },
    });
    const wrapper = mount(Parent, globalConfig);

    await wrapper.findAll('.close-icon')[1].trigger('click');
    await nextTick();
    await flushPromises();

    expect(wrapper.findAll('.ev-tabs-title')).toHaveLength(2);
  });
});
