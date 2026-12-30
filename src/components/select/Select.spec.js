import { describe, it, expect, vi, afterEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import EvSelect from './Select.vue';

const SELECT_SFC_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'Select.vue');
const SELECT_SFC_SOURCE = readFileSync(SELECT_SFC_PATH, 'utf-8');

describe('EvSelect Component', () => {
  const defaultProps = {
    items: [
      { name: '옵션1', value: 'opt1' },
      { name: '옵션2', value: 'opt2' },
      { name: '옵션3', value: 'opt3' },
    ],
  };

  const globalConfig = {
    global: {
      directives: {
        clickoutside: {},
      },
    },
  };

  describe('Props', () => {
    it('disabled prop이 적용된다', () => {
      const wrapper = mount(EvSelect, {
        props: { ...defaultProps, disabled: true },
        ...globalConfig,
      });

      expect(wrapper.classes()).toContain('disabled');
      expect(wrapper.find('.ev-input').element.disabled).toBe(true);
    });
  });

  describe('Events', () => {
    it('클릭 시 드롭박스가 열린다', async () => {
      const wrapper = mount(EvSelect, {
        props: defaultProps,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');

      expect(wrapper.find('.ev-select-dropbox').exists()).toBe(true);
    });

    it('multiple + tagMaxRows>0 에서 tag-wrapper 클릭 시 드롭박스가 열린다 (회귀 가드)', async () => {
      // has-max-rows일 때 input.multiple은 pointer-events:none이라 click이 input을 통과해
      // tag-wrapper로 위임된다. 이렇게 해야 input이 wrapper overflow scroll/wheel을 가리지 않는다.
      // tagMaxRows=0 (기본)에서는 input @click이 그대로 동작하므로 사이드 이펙트가 없다.
      const wrapper = mount(EvSelect, {
        props: { ...defaultProps, multiple: true, tagMaxRows: 3, modelValue: [] },
        ...globalConfig,
      });

      await wrapper.find('.ev-select-tag-wrapper').trigger('click');

      expect(wrapper.find('.ev-select-dropbox').exists()).toBe(true);
    });

    it('multiple 기본 모드(tagMaxRows=0)에서는 input click이 그대로 dropbox를 연다 (사이드 이펙트 가드)', async () => {
      // tagMaxRows=0에서는 pointer-events:none이 적용되지 않으므로
      // 기존 input @click 경로를 통해 dropbox가 열려야 한다.
      const wrapper = mount(EvSelect, {
        props: { ...defaultProps, multiple: true, modelValue: [] },
        ...globalConfig,
      });

      await wrapper.find('.ev-input.multiple').trigger('click');

      expect(wrapper.find('.ev-select-dropbox').exists()).toBe(true);
    });

    it('multiple + tagMaxRows>0 에서 선택된 tag 본문 클릭은 드롭박스를 토글하지 않는다 (회귀 가드)', async () => {
      // tag-wrapper @click → clickSelectInput 이지만, tag 내부 click이 wrapper로 bubble되면
      // 사용자가 tag-name을 클릭할 때마다 dropbox가 토글된다.
      // .ev-select-tag 에 @click.stop이 걸려 있어 wrapper 토글을 막아야 한다.
      const wrapper = mount(EvSelect, {
        props: {
          ...defaultProps,
          multiple: true,
          tagMaxRows: 3,
          modelValue: ['opt1'],
        },
        ...globalConfig,
      });

      // 먼저 wrapper 클릭으로 한 번 열어둔다.
      await wrapper.find('.ev-select-tag-wrapper').trigger('click');
      expect(wrapper.find('.ev-select-dropbox').exists()).toBe(true);

      // tag 본문 클릭이 wrapper로 bubble되어 다시 토글(=닫힘)되면 안 된다.
      await wrapper.find('.ev-select-tag .ev-tag-name').trigger('click');
      expect(wrapper.find('.ev-select-dropbox').exists()).toBe(true);
    });

    it('multiple + tagMaxRows>0 일 때 input.multiple은 readonly + tabindex=-1 로 유지된다 (스펙 가드)', () => {
      // pointer-events:none 효과는 jsdom에서 검증할 수 없어 SFC raw text 가드를 따로 둔다.
      // 여기서는 input 자체의 접근성/탭 흐름 속성만 본다.
      const wrapper = mount(EvSelect, {
        props: { ...defaultProps, multiple: true, tagMaxRows: 3, modelValue: [] },
        ...globalConfig,
      });

      const inputEl = wrapper.find('.ev-input.multiple').element;
      expect(inputEl.hasAttribute('readonly')).toBe(true);
      expect(inputEl.getAttribute('tabindex')).toBe('-1');
    });

    it('multiple 기본 모드(tagMaxRows=0)에서는 input.multiple에 tabindex가 적용되지 않는다 (회귀 가드)', () => {
      // 위의 스펙 가드 대칭. `hasMaxRows ? -1 : null` 바인딩에서 `> 0` 조건이 `>= 0` 등으로
      // 무너지면 기본 모드에서도 tabindex=-1이 박혀 키보드 탭 도달 경로가 사라진다.
      const wrapper = mount(EvSelect, {
        props: { ...defaultProps, multiple: true, modelValue: [] },
        ...globalConfig,
      });

      const inputEl = wrapper.find('.ev-input.multiple').element;
      // null binding → 속성 자체가 DOM에 박히지 않아야 한다.
      expect(inputEl.hasAttribute('tabindex')).toBe(false);
    });

    it('Select.vue SFC: has-max-rows 분기에 pointer-events:none 이 살아 있다 (스타일 회귀 가드)', () => {
      // jsdom은 CSS를 적용하지 않으므로 실효 검증이 안 된다.
      // 의도가 silent하게 사라지는 회귀(파일에서 규칙이 지워짐)를 잡기 위해 SFC 텍스트를 검사한다.
      // 기본 모드(tagMaxRows=0)에는 적용되지 않아야 한다는 점이 핵심이므로 has-max-rows 스코프로만 매칭.
      expect(SELECT_SFC_SOURCE).toMatch(
        /\.ev-select-tag-wrapper\.has-max-rows\s+\.ev-input\.multiple\s*\{[^}]*pointer-events:\s*none/,
      );
      // 기본 모드 input.multiple 블록에는 pointer-events 규칙이 들어가지 않아야 한다.
      const multipleBlockMatch = SELECT_SFC_SOURCE.match(/&\.multiple\s*\{([^}]*)\}/);
      expect(multipleBlockMatch).not.toBeNull();
      expect(multipleBlockMatch[1]).not.toMatch(/pointer-events/);
    });
  });

  describe('Dropbox flip 동작', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    /**
     * 부모/조부모 등 임의의 ancestor에 적용할 computed style을 mock한다.
     * (해당 ancestor가 세로 스크롤 컨테이너로 인식되도록 overflowY: auto 부여)
     */
    const mockBounds = ({
      selectWrapperRect,
      dropboxRect,
      scrollContainer,
      scrollContainerRect,
      docClientHeight = 1000,
    }) => {
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(docClientHeight);
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
        if (this.classList?.contains('ev-select__wrapper')) return selectWrapperRect;
        if (this.classList?.contains('ev-select-dropbox')) return dropboxRect;
        if (scrollContainer && this === scrollContainer) return scrollContainerRect;
        return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0 };
      });
      if (scrollContainer) {
        const original = window.getComputedStyle.bind(window);
        vi.spyOn(window, 'getComputedStyle').mockImplementation((el) => {
          if (el === scrollContainer) {
            return { overflow: 'visible', overflowY: 'auto' };
          }
          return original(el);
        });
      }
    };

    it('스크롤 ancestor가 없으면 viewport 기준으로 dropDown 한다', async () => {
      mockBounds({
        selectWrapperRect: { top: 100, bottom: 130, height: 30, y: 100 },
        dropboxRect: { height: 175 },
        docClientHeight: 1000,
      });

      const wrapper = mount(EvSelect, {
        props: defaultProps,
        attachTo: document.body,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      const dropboxEl = wrapper.find('.ev-select-dropbox').element;
      expect(dropboxEl.style.top).toBe('30px');
      wrapper.unmount();
    });

    it('스크롤 ancestor가 없고 viewport 하단을 넘으면 위로 펼친다', async () => {
      mockBounds({
        selectWrapperRect: { top: 900, bottom: 930, height: 30, y: 900 },
        dropboxRect: { height: 175 },
        docClientHeight: 1000,
      });

      const wrapper = mount(EvSelect, {
        props: defaultProps,
        attachTo: document.body,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      const dropboxEl = wrapper.find('.ev-select-dropbox').element;
      expect(dropboxEl.style.top).toBe('-175px');
      wrapper.unmount();
    });

    it('스크롤 ancestor 경계를 넘고 위에 공간이 있으면 위로 펼친다 (회귀 가드)', async () => {
      const scrollContainer = document.createElement('div');
      document.body.appendChild(scrollContainer);

      const selectMount = document.createElement('div');
      scrollContainer.appendChild(selectMount);

      mockBounds({
        selectWrapperRect: { top: 480, bottom: 510, height: 30, y: 480 },
        dropboxRect: { height: 175 },
        scrollContainer,
        scrollContainerRect: { top: 100, bottom: 540, height: 440, y: 100 },
        docClientHeight: 1000,
      });

      const wrapper = mount(EvSelect, {
        props: defaultProps,
        attachTo: selectMount,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      const dropboxEl = wrapper.find('.ev-select-dropbox').element;
      expect(dropboxEl.style.top).toBe('-175px');

      wrapper.unmount();
      document.body.removeChild(scrollContainer);
    });

    it('스크롤 ancestor 안에 충분한 공간이 있으면 dropDown 유지', async () => {
      const scrollContainer = document.createElement('div');
      document.body.appendChild(scrollContainer);

      const selectMount = document.createElement('div');
      scrollContainer.appendChild(selectMount);

      mockBounds({
        selectWrapperRect: { top: 150, bottom: 180, height: 30, y: 150 },
        dropboxRect: { height: 175 },
        scrollContainer,
        scrollContainerRect: { top: 100, bottom: 540, height: 440, y: 100 },
        docClientHeight: 1000,
      });

      const wrapper = mount(EvSelect, {
        props: defaultProps,
        attachTo: selectMount,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      const dropboxEl = wrapper.find('.ev-select-dropbox').element;
      expect(dropboxEl.style.top).toBe('30px');

      wrapper.unmount();
      document.body.removeChild(scrollContainer);
    });

    it('스크롤 ancestor가 viewport 하단 아래로 벗어난 경우에도 위로 펼친다', async () => {
      // ev-window를 viewport 하단까지 드래그해서 컨테이너 일부가 화면 밖으로 잘린 상황.
      // container.bottom > viewport.bottom 이라도 dropDown이 화면 밖에 그려지지 않도록
      // viewport와 교집합을 잡아 flip 되어야 한다.
      const scrollContainer = document.createElement('div');
      document.body.appendChild(scrollContainer);

      const selectMount = document.createElement('div');
      scrollContainer.appendChild(selectMount);

      mockBounds({
        selectWrapperRect: { top: 850, bottom: 880, height: 30, y: 850 },
        dropboxRect: { height: 175 },
        scrollContainer,
        scrollContainerRect: { top: 500, bottom: 1400, height: 900, y: 500 },
        docClientHeight: 1000,
      });

      const wrapper = mount(EvSelect, {
        props: defaultProps,
        attachTo: selectMount,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      const dropboxEl = wrapper.find('.ev-select-dropbox').element;
      expect(dropboxEl.style.top).toBe('-175px');

      wrapper.unmount();
      document.body.removeChild(scrollContainer);
    });

    it('스크롤 ancestor 안에서 양쪽 모두 dropbox를 못 담으면 아래로 펼친다', async () => {
      // ev-window 내부에서 select 위/아래 모두 dropbox 전체를 담을 공간이 없는 상황.
      // 위로 빠져나간 영역은 스크롤로 도달이 어려운 반면 아래로 잘린 영역은 컨테이너
      // 스크롤로 접근 가능하므로, 양쪽 모두 부족하면 아래로 펼친다 (teleport와 동일 룰).
      const scrollContainer = document.createElement('div');
      document.body.appendChild(scrollContainer);

      const selectMount = document.createElement('div');
      scrollContainer.appendChild(selectMount);

      mockBounds({
        selectWrapperRect: { top: 235, bottom: 265, height: 30, y: 235 },
        dropboxRect: { height: 175 },
        scrollContainer,
        scrollContainerRect: { top: 100, bottom: 330, height: 230, y: 100 },
        docClientHeight: 1000,
      });

      const wrapper = mount(EvSelect, {
        props: defaultProps,
        attachTo: selectMount,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      // spaceAbove=135, spaceBelow=65, overflowsBottom=true, spaceAbove(135) < dropboxHeight(175)
      // → dropTop 조건 불충족이므로 dropDown 유지
      const dropboxEl = wrapper.find('.ev-select-dropbox').element;
      expect(dropboxEl.style.top).toBe('30px');

      wrapper.unmount();
      document.body.removeChild(scrollContainer);
    });

    it('스크롤 ancestor 안에서 양쪽 모두 dropbox를 못 담고 아래쪽이 더 넓으면 dropDown 유지', async () => {
      // 대칭 케이스: 위쪽이 좁고 아래쪽이 넓으면 dropDown 으로 떨어진다.
      const scrollContainer = document.createElement('div');
      document.body.appendChild(scrollContainer);

      const selectMount = document.createElement('div');
      scrollContainer.appendChild(selectMount);

      mockBounds({
        selectWrapperRect: { top: 170, bottom: 200, height: 30, y: 170 },
        dropboxRect: { height: 175 },
        scrollContainer,
        scrollContainerRect: { top: 100, bottom: 330, height: 230, y: 100 },
        docClientHeight: 1000,
      });

      const wrapper = mount(EvSelect, {
        props: defaultProps,
        attachTo: selectMount,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      const dropboxEl = wrapper.find('.ev-select-dropbox').element;
      expect(dropboxEl.style.top).toBe('30px');

      wrapper.unmount();
      document.body.removeChild(scrollContainer);
    });

    it('overflow:hidden 중간 ancestor가 overflow:auto 바깥 ancestor보다 먼저 잡혀 flip 기준이 된다 (회귀 가드)', async () => {
      // 실제 소비처(splitpanes__pane[overflow:auto] > host-view__chart[overflow:hidden] > select)
      // 케이스 재현. 가까운 hidden 을 무시하고 바깥 auto 만 잡으면 spaceAbove 가 과장되어
      // 위로 펼쳐지는 버그가 있었다. 가까운 clip 경계(hidden)를 잡아야 정확한 dropDown 이 나온다.
      const outerPane = document.createElement('div');
      document.body.appendChild(outerPane);
      const innerCard = document.createElement('div');
      outerPane.appendChild(innerCard);
      const selectMount = document.createElement('div');
      innerCard.appendChild(selectMount);

      const outerPaneRect = { top: 0, bottom: 288, height: 288, y: 0 };
      const innerCardRect = { top: 169, bottom: 288, height: 119, y: 169 };

      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(1000);
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
        if (this.classList?.contains('ev-select__wrapper')) {
          return { top: 195, bottom: 225, height: 30, y: 195 };
        }
        if (this.classList?.contains('ev-select-dropbox')) return { height: 175 };
        if (this === outerPane) return outerPaneRect;
        if (this === innerCard) return innerCardRect;
        return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0 };
      });

      const original = window.getComputedStyle.bind(window);
      vi.spyOn(window, 'getComputedStyle').mockImplementation((el) => {
        if (el === outerPane) return { overflow: 'auto', overflowY: 'auto' };
        if (el === innerCard) return { overflow: 'hidden', overflowY: 'hidden' };
        return original(el);
      });

      const wrapper = mount(EvSelect, {
        props: defaultProps,
        attachTo: selectMount,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      // 가까운 hidden(innerCard) 기준: spaceAbove=195-169=26, spaceBelow=288-225=63
      // → spaceAbove(26) < spaceBelow(63) 이므로 dropDown.
      // 만약 hidden 을 건너뛰고 바깥 auto(outerPane)을 잡으면 spaceAbove=195, spaceBelow=63
      // 이 되어 dropTop 으로 잘못 펼쳐진다.
      const dropboxEl = wrapper.find('.ev-select-dropbox').element;
      expect(dropboxEl.style.top).toBe('30px');

      wrapper.unmount();
      document.body.removeChild(outerPane);
    });

    /**
     * 도중 selectWrapperRect 를 갈아끼울 수 있는 변형 mock.
     * tag wrap 등으로 wrapper height 가 바뀌는 시나리오를 시뮬레이트한다.
     */
    const mockMutableBounds = ({
      wrapperRectRef,
      dropboxRect,
      scrollContainer,
      scrollContainerRect,
      docClientHeight = 1000,
    }) => {
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(docClientHeight);
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
        if (this.classList?.contains('ev-select__wrapper')) return wrapperRectRef.current;
        if (this.classList?.contains('ev-select-dropbox')) return dropboxRect;
        if (scrollContainer && this === scrollContainer) return scrollContainerRect;
        return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0 };
      });
      if (scrollContainer) {
        const original = window.getComputedStyle.bind(window);
        vi.spyOn(window, 'getComputedStyle').mockImplementation((el) => {
          if (el === scrollContainer) {
            return { overflow: 'visible', overflowY: 'auto' };
          }
          return original(el);
        });
      }
    };

    it('multiple+checkable open 후 wrapper height가 늘어나도 flip 방향이 점프하지 않는다 (회귀 가드)', async () => {
      // window 내부 multiple+checkable 에서 항목 선택으로 wrapper height 가 늘어나면
      // mv.value watch 가 changeDropboxPosition 을 호출한다. 이 때 flip 방향을 재판정하면
      // dropbox 가 dropDown → dropTop 으로 점프하며 ev-window 상단 경계 밖으로 빠져나가 잘린다.
      // open 시점 결정 방향은 유지되어야 한다.
      const scrollContainer = document.createElement('div');
      document.body.appendChild(scrollContainer);

      const selectMount = document.createElement('div');
      scrollContainer.appendChild(selectMount);

      const wrapperRectRef = {
        current: { top: 300, bottom: 330, height: 30, y: 300 },
      };

      mockMutableBounds({
        wrapperRectRef,
        dropboxRect: { height: 175 },
        scrollContainer,
        scrollContainerRect: { top: 100, bottom: 540, height: 440, y: 100 },
        docClientHeight: 1000,
      });

      const wrapper = mount(EvSelect, {
        props: { ...defaultProps, multiple: true, checkable: true, modelValue: [] },
        attachTo: selectMount,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      const dropboxEl = wrapper.find('.ev-select-dropbox').element;
      // open 시점: spaceAbove=200, spaceBelow=210, overflowsBottom=false → dropDown
      expect(dropboxEl.style.top).toBe('30px');

      // tag wrap 으로 wrapper height 가 30 → 110 으로 늘어난 상황 시뮬레이트.
      // 이 상태에서 flip 을 재판정하면 spaceBelow=130 < dropboxHeight=175,
      // spaceAbove=200 >= 175 이라 dropTop 으로 점프할 조건이 된다.
      wrapperRectRef.current = { top: 300, bottom: 410, height: 110, y: 300 };
      await wrapper.setProps({ modelValue: ['opt1', 'opt2'] });
      await nextTick();
      await nextTick();

      // 방향은 유지되어야 하므로 여전히 dropDown. top 은 새 selectHeight(110) 추종.
      expect(dropboxEl.style.top).toBe('110px');

      wrapper.unmount();
      document.body.removeChild(scrollContainer);
    });

    it('multiple+checkable open(dropTop) 후 wrapper height가 늘어나도 방향이 점프하지 않는다 (회귀 가드)', async () => {
      // 대칭 케이스: open 시점에 dropTop으로 결정된 뒤 wrapper height가 늘어도 dropTop 유지.
      const scrollContainer = document.createElement('div');
      document.body.appendChild(scrollContainer);

      const selectMount = document.createElement('div');
      scrollContainer.appendChild(selectMount);

      const wrapperRectRef = {
        current: { top: 400, bottom: 430, height: 30, y: 400 },
      };

      mockMutableBounds({
        wrapperRectRef,
        dropboxRect: { height: 175 },
        scrollContainer,
        scrollContainerRect: { top: 100, bottom: 530, height: 430, y: 100 },
        docClientHeight: 1000,
      });

      const wrapper = mount(EvSelect, {
        props: { ...defaultProps, multiple: true, checkable: true, modelValue: [] },
        attachTo: selectMount,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      const dropboxEl = wrapper.find('.ev-select-dropbox').element;
      // open 시점: spaceAbove=300, spaceBelow=100, overflowsBottom=true, spaceAbove>=175 → dropTop
      expect(dropboxEl.style.top).toBe('-175px');

      // wrapper height 30 → 110 (tag wrap 시뮬레이트). dropTop은 wrapper top 기준 절대 위치라
      // wrapper height가 늘어도 top 값 자체는 변하지 않는다. 핵심은 dropDown으로 점프하지 않는 것.
      wrapperRectRef.current = { top: 400, bottom: 510, height: 110, y: 400 };
      await wrapper.setProps({ modelValue: ['opt1', 'opt2'] });
      await nextTick();
      await nextTick();

      expect(dropboxEl.style.top).toBe('-175px');

      wrapper.unmount();
      document.body.removeChild(scrollContainer);
    });

    it('스크롤 ancestor가 viewport 상단 위로 벗어난 경우에도 dropDown 한다', async () => {
      // 반대 케이스: 컨테이너 top이 음수(화면 위로 잘림). topBoundary가 0으로 clamp 되어야 한다.
      const scrollContainer = document.createElement('div');
      document.body.appendChild(scrollContainer);

      const selectMount = document.createElement('div');
      scrollContainer.appendChild(selectMount);

      mockBounds({
        selectWrapperRect: { top: 50, bottom: 80, height: 30, y: 50 },
        dropboxRect: { height: 175 },
        scrollContainer,
        scrollContainerRect: { top: -200, bottom: 700, height: 900, y: -200 },
        docClientHeight: 1000,
      });

      const wrapper = mount(EvSelect, {
        props: defaultProps,
        attachTo: selectMount,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      const dropboxEl = wrapper.find('.ev-select-dropbox').element;
      expect(dropboxEl.style.top).toBe('30px');

      wrapper.unmount();
      document.body.removeChild(scrollContainer);
    });
  });

  describe('Dropbox width 재계산', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    /**
     * 비-teleport 모드에서 dropbox width 측정에 필요한 layout 속성들을 mock한다.
     * jsdom은 layout을 계산하지 않으므로 offsetWidth/clientWidth/scrollWidth를 직접 흉내낸다.
     *
     * 회귀 가드 핵심: .ev-select-dropbox-item.scrollWidth가 "item이 dropbox content 폭으로
     * stretch된 결과"를 반환하도록 모의한다. 실제 브라우저에서 block-level item이 부모 폭에
     * 맞춰 stretch되어 scrollWidth가 그 폭을 반환하는 동작을 재현. 이 동작이 들어와야
     * "이전 open에서 stretch된 폭이 다음 open의 측정에 누설되는" 버그가 재현된다.
     */
    const mockWidthLayout = ({ wrapperOffsetWidthRef }) => {
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function offset() {
        if (this.classList?.contains('ev-select__wrapper')) {
          return wrapperOffsetWidthRef.current;
        }
        if (this.classList?.contains('ev-select-dropbox-list')) {
          const dropbox = this.closest('.ev-select-dropbox');
          return dropbox ? parseFloat(dropbox.style.width || '0') : 0;
        }
        return 0;
      });
      // clientWidth는 Element.prototype에 정의되어 있다 (HTMLElement가 아님).
      vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function client() {
        if (this.classList?.contains('ev-select-dropbox-list')) {
          const dropbox = this.closest('.ev-select-dropbox');
          return dropbox ? parseFloat(dropbox.style.width || '0') : 0;
        }
        return 0;
      });
      vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(function scroll() {
        if (this.classList?.contains('ev-select-dropbox-item')) {
          // 실제 브라우저 동작 모사: item은 dropbox content 폭으로 stretch되어
          // 콘텐츠가 짧으면 scrollWidth = clientWidth = 부모 폭이 된다.
          const dropbox = this.closest('.ev-select-dropbox');
          return dropbox ? parseFloat(dropbox.style.width || '0') : 0;
        }
        return 0;
      });
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
        if (this.classList?.contains('ev-select-dropbox')) {
          return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0 };
        }
        return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0 };
      });
      vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1000);
    };

    it('wrapper 너비가 줄어든 뒤 재오픈 시 dropbox width가 새 wrapper 너비에 맞게 줄어든다 (회귀 가드)', async () => {
      // 이전 open에서 늘어난 dropboxWidth가 남아있으면 다음 open에서 item이 그 폭으로
      // stretch되어 item.scrollWidth가 stretch된 폭을 반환 → finalWidth가 이전 폭에 갇혀
      // 너비가 줄어들지 않는다. calculateDropboxWidth 진입 시 base 폭으로 리셋한 뒤
      // 측정하는지 검증.
      const wrapperOffsetWidthRef = { current: 400 };
      mockWidthLayout({ wrapperOffsetWidthRef });

      const wrapper = mount(EvSelect, {
        props: defaultProps,
        attachTo: document.body,
        ...globalConfig,
      });

      // 1차 open (wrapper 400px)
      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();
      await nextTick();

      const dropboxEl1 = wrapper.find('.ev-select-dropbox').element;
      const initialWidth = parseFloat(dropboxEl1.style.width);
      expect(initialWidth).toBeGreaterThanOrEqual(400);

      // close
      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      expect(wrapper.find('.ev-select-dropbox').exists()).toBe(false);

      // wrapper 너비 축소 (ev-window 리사이즈 시뮬레이션)
      wrapperOffsetWidthRef.current = 200;

      // 2차 open — dropbox는 새 wrapper 폭(200)에 맞게 줄어야 함
      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();
      await nextTick();

      const dropboxEl2 = wrapper.find('.ev-select-dropbox').element;
      const newWidth = parseFloat(dropboxEl2.style.width);

      // 가드: 새 wrapper 폭에 가까운 값이어야 한다. 스크롤바/border 가산을 고려해
      // 정확한 수치 대신 directional inequality로 검증.
      expect(newWidth).toBeLessThan(initialWidth);
      expect(newWidth).toBeLessThanOrEqual(220);

      wrapper.unmount();
    });
  });

  describe('Teleport 모드 dropbox flip 동작', () => {
    afterEach(() => {
      vi.restoreAllMocks();
      document
        .querySelectorAll('body > .ev-select-dropbox')
        .forEach((el) => el.parentElement.removeChild(el));
    });

    const mockTeleportBounds = ({ selectWrapperRect, dropboxRect, docClientHeight = 1000 }) => {
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(docClientHeight);
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
        if (this.classList?.contains('ev-select__wrapper')) return selectWrapperRect;
        if (this.classList?.contains('ev-select-dropbox')) return dropboxRect;
        return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0 };
      });
    };

    it('teleport="body" + 화면 상단 select 는 viewport bottom 좌표로 dropDown 한다', async () => {
      mockTeleportBounds({
        selectWrapperRect: { top: 100, bottom: 130, left: 50, width: 200, height: 30, y: 100 },
        dropboxRect: { height: 175 },
        docClientHeight: 1000,
      });

      const wrapper = mount(EvSelect, {
        props: { ...defaultProps, teleport: 'body' },
        attachTo: document.body,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      const dropboxEl = document.querySelector('body > .ev-select-dropbox');
      expect(dropboxEl).not.toBeNull();
      // teleport 분기: dropDown 시 top = selectRect.bottom (viewport 절대 좌표, px)
      expect(dropboxEl.style.top).toBe('130px');
      expect(dropboxEl.style.left).toBe('50px');
      wrapper.unmount();
    });

    it('teleport="body" + 화면 하단 select 는 viewport top 기준으로 위로 펼친다', async () => {
      mockTeleportBounds({
        selectWrapperRect: { top: 900, bottom: 930, left: 50, width: 200, height: 30, y: 900 },
        dropboxRect: { height: 175 },
        docClientHeight: 1000,
      });

      const wrapper = mount(EvSelect, {
        props: { ...defaultProps, teleport: 'body' },
        attachTo: document.body,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      const dropboxEl = document.querySelector('body > .ev-select-dropbox');
      expect(dropboxEl).not.toBeNull();
      // teleport 분기 dropTop: top = selectRect.top - dropboxHeight = 900 - 175 = 725
      expect(dropboxEl.style.top).toBe('725px');
      expect(dropboxEl.style.left).toBe('50px');
      wrapper.unmount();
    });

    it('teleport="body" 활성 시 dropbox에 teleported 클래스가 적용되고 body 직속으로 옮겨진다', async () => {
      mockTeleportBounds({
        selectWrapperRect: { top: 100, bottom: 130, left: 50, width: 200, height: 30, y: 100 },
        dropboxRect: { height: 175 },
        docClientHeight: 1000,
      });

      const wrapper = mount(EvSelect, {
        props: { ...defaultProps, teleport: 'body' },
        attachTo: document.body,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      const dropboxEl = document.querySelector('body > .ev-select-dropbox');
      expect(dropboxEl).not.toBeNull();
      expect(dropboxEl.classList.contains('teleported')).toBe(true);
      expect(dropboxEl.style.width).toBe('200px');
      wrapper.unmount();
    });

    /**
     * scroll 회귀 가드용 mock — selectWrapperRect를 ref-like 객체로 받아
     * 테스트 도중 갱신하면 다음 getBoundingClientRect 호출에서 새 값을 돌려준다.
     */
    const mockMutableTeleportBounds = ({ wrapperRectRef, dropboxRect, docClientHeight = 1000 }) => {
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(docClientHeight);
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
        if (this.classList?.contains('ev-select__wrapper')) return wrapperRectRef.current;
        if (this.classList?.contains('ev-select-dropbox')) return dropboxRect;
        return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0 };
      });
    };

    it('teleport 모드에서 ancestor/viewport scroll 시 dropbox가 닫힌다', async () => {
      const wrapperRectRef = {
        current: { top: 100, bottom: 130, left: 50, width: 200, height: 30, y: 100 },
      };
      mockMutableTeleportBounds({
        wrapperRectRef,
        dropboxRect: { height: 175 },
      });

      const wrapper = mount(EvSelect, {
        props: { ...defaultProps, teleport: 'body' },
        attachTo: document.body,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      expect(document.querySelector('body > .ev-select-dropbox')).not.toBeNull();

      // ancestor가 스크롤되면 dropbox는 위치 재계산이 아니라 닫혀야 한다 (native select UX)
      window.dispatchEvent(new Event('scroll'));
      await nextTick();
      await nextTick();

      expect(document.querySelector('body > .ev-select-dropbox')).toBeNull();
      wrapper.unmount();
    });

    it('teleport 모드에서 dropbox 내부 scroll(필터 input, item list)은 닫지 않는다', async () => {
      const wrapperRectRef = {
        current: { top: 100, bottom: 130, left: 50, width: 200, height: 30, y: 100 },
      };
      mockMutableTeleportBounds({
        wrapperRectRef,
        dropboxRect: { height: 175 },
      });

      const wrapper = mount(EvSelect, {
        props: { ...defaultProps, teleport: 'body' },
        attachTo: document.body,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      const dropboxEl = document.querySelector('body > .ev-select-dropbox');
      expect(dropboxEl).not.toBeNull();

      // dropbox 내부 element에서 발생한 scroll은 capture phase에서도 무시되어야 한다
      const innerScrollTarget = dropboxEl.querySelector('.ev-select-dropbox-list') || dropboxEl;
      innerScrollTarget.dispatchEvent(new Event('scroll', { bubbles: true }));
      await nextTick();
      await nextTick();

      expect(document.querySelector('body > .ev-select-dropbox')).not.toBeNull();
      wrapper.unmount();
    });

    it('teleport 모드에서 select root 내부 scroll(tagMaxRows wrapper 등)은 dropbox를 닫지 않는다 (회귀 가드)', async () => {
      // tagMaxRows로 인해 .ev-select-tag-wrapper에 overflow-y:auto가 적용되면
      // wrapper 내부 wheel/touch scroll 이벤트가 발생한다. capture-phase scroll 리스너가
      // 이걸 외부 스크롤로 오인해 dropbox를 닫지 않아야 한다.
      const wrapperRectRef = {
        current: { top: 100, bottom: 130, left: 50, width: 200, height: 30, y: 100 },
      };
      mockMutableTeleportBounds({
        wrapperRectRef,
        dropboxRect: { height: 175 },
      });

      const wrapper = mount(EvSelect, {
        props: {
          ...defaultProps,
          teleport: 'body',
          multiple: true,
          checkable: true,
          tagMaxRows: 3,
          modelValue: [],
        },
        attachTo: document.body,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      expect(document.querySelector('body > .ev-select-dropbox')).not.toBeNull();

      const tagWrapper = wrapper.find('.ev-select-tag-wrapper').element;
      tagWrapper.dispatchEvent(new Event('scroll', { bubbles: true }));
      await nextTick();
      await nextTick();

      expect(document.querySelector('body > .ev-select-dropbox')).not.toBeNull();
      wrapper.unmount();
    });

    it('teleport 모드에서 window resize 시 dropbox가 닫힌다', async () => {
      const wrapperRectRef = {
        current: { top: 100, bottom: 130, left: 50, width: 200, height: 30, y: 100 },
      };
      mockMutableTeleportBounds({
        wrapperRectRef,
        dropboxRect: { height: 175 },
      });

      const wrapper = mount(EvSelect, {
        props: { ...defaultProps, teleport: 'body' },
        attachTo: document.body,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      expect(document.querySelector('body > .ev-select-dropbox')).not.toBeNull();

      window.dispatchEvent(new Event('resize'));
      await nextTick();
      await nextTick();

      expect(document.querySelector('body > .ev-select-dropbox')).toBeNull();
      wrapper.unmount();
    });

    it('teleport+multiple+checkable: 항목 선택으로 wrapper height가 늘어나도 dropbox top이 새 selectRect.bottom을 추종한다 (회귀 가드)', async () => {
      // multiple+checkable에서 modelValue가 바뀔 때 mv.value watch가 changeDropboxPosition()을
      // recomputeDirection: false 로 호출 — teleport branch는 viewport 절대 좌표를 쓰므로
      // 변경된 wrapper bottom에 dropbox.top이 그대로 따라붙어야 한다.
      // cf8d3911 fix(multi+teleport tag wrap close)가 silent하게 회귀하면 여기서 잡힌다.
      const wrapperRectRef = {
        current: { top: 100, bottom: 130, left: 50, width: 200, height: 30, y: 100 },
      };
      mockMutableTeleportBounds({
        wrapperRectRef,
        dropboxRect: { height: 175 },
      });

      const wrapper = mount(EvSelect, {
        props: {
          ...defaultProps,
          teleport: 'body',
          multiple: true,
          checkable: true,
          modelValue: [],
        },
        attachTo: document.body,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      const dropboxEl = document.querySelector('body > .ev-select-dropbox');
      expect(dropboxEl).not.toBeNull();
      expect(dropboxEl.style.top).toBe('130px');

      // tag wrap으로 wrapper height 30 → 110 시뮬레이트
      wrapperRectRef.current = {
        top: 100,
        bottom: 210,
        left: 50,
        width: 200,
        height: 110,
        y: 100,
      };
      await wrapper.setProps({ modelValue: ['opt1', 'opt2'] });
      await nextTick();
      await nextTick();

      expect(dropboxEl.style.top).toBe('210px');
      wrapper.unmount();
    });

    it('teleport+multiple+checkable: open 시점에 dropTop으로 결정되면 wrapper height 변화 후에도 방향이 유지된다 (회귀 가드)', async () => {
      // open 시점에 한 번 결정한 flip 방향(isDropTop)이 wrapper height 변화로
      // 재판정되면 위/아래 점프가 발생한다. mv.value watch는 recomputeDirection: false 로
      // 호출되어야 하며, top 좌표만 새 selectRect.top - dropboxHeight 로 갱신되어야 한다.
      const wrapperRectRef = {
        current: { top: 900, bottom: 930, left: 50, width: 200, height: 30, y: 900 },
      };
      mockMutableTeleportBounds({
        wrapperRectRef,
        dropboxRect: { height: 175 },
      });

      const wrapper = mount(EvSelect, {
        props: {
          ...defaultProps,
          teleport: 'body',
          multiple: true,
          checkable: true,
          modelValue: [],
        },
        attachTo: document.body,
        ...globalConfig,
      });

      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();

      const dropboxEl = document.querySelector('body > .ev-select-dropbox');
      expect(dropboxEl).not.toBeNull();
      // open 시점 dropTop: top = selectRect.top - dropboxHeight = 900 - 175 = 725
      expect(dropboxEl.style.top).toBe('725px');

      // 항목 선택으로 wrapper top이 위로 밀려나는 상황 (height 30 → 110, top 900 → 820)
      wrapperRectRef.current = {
        top: 820,
        bottom: 930,
        left: 50,
        width: 200,
        height: 110,
        y: 820,
      };
      await wrapper.setProps({ modelValue: ['opt1', 'opt2'] });
      await nextTick();
      await nextTick();

      // dropTop 유지 + top만 갱신: 820 - 175 = 645
      // (recomputeDirection 누설 회귀 시 spaceAbove 820 / spaceBelow 70 으로 여전히 dropTop이지만
      //  dropDown으로 점프하는 다른 회귀가 들어와도 이 expect로 잡힌다)
      expect(dropboxEl.style.top).toBe('645px');
      wrapper.unmount();
    });

    it('teleport 모드에서 dropbox close 시 scroll listener가 해제된다', async () => {
      const addSpy = vi.spyOn(window, 'addEventListener');
      const removeSpy = vi.spyOn(window, 'removeEventListener');

      mockTeleportBounds({
        selectWrapperRect: { top: 100, bottom: 130, left: 50, width: 200, height: 30, y: 100 },
        dropboxRect: { height: 175 },
        docClientHeight: 1000,
      });

      const wrapper = mount(EvSelect, {
        props: { ...defaultProps, teleport: 'body' },
        attachTo: document.body,
        ...globalConfig,
      });

      // open → scroll listener 등록
      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();
      const scrollAdds = addSpy.mock.calls.filter(([type]) => type === 'scroll');
      expect(scrollAdds.length).toBeGreaterThan(0);

      // close → scroll listener 해제
      await wrapper.find('.ev-input').trigger('click');
      await nextTick();
      await nextTick();
      const scrollRemoves = removeSpy.mock.calls.filter(([type]) => type === 'scroll');
      expect(scrollRemoves.length).toBeGreaterThan(0);

      wrapper.unmount();
    });
  });

  describe('Highlight', () => {
    const highlightProps = {
      items: [
        { name: 'apple pie apple', value: 'a' },
        { name: '바나나', value: 'b' },
      ],
      filterable: true,
    };

    /** 드롭박스를 열고 검색어를 입력한다. */
    const openAndSearch = async (wrapper, text) => {
      await wrapper.find('.ev-input').trigger('click');
      await wrapper.find('.ev-input-query').setValue(text);
      await nextTick();
      return wrapper;
    };

    it('highlight 미지정 시 항목이 기존과 동일한 plain 텍스트로 렌더된다 (하위 호환)', async () => {
      const wrapper = mount(EvSelect, { props: highlightProps, ...globalConfig });
      await openAndSearch(wrapper, 'apple');

      const item = wrapper.find('.ev-select-dropbox-item');
      expect(item.text()).toBe('apple pie apple');
      expect(wrapper.find('.ev-select-item-highlight').exists()).toBe(false);
    });

    it('공백만 입력하면 필터를 적용하지 않고 전체 목록을 유지한다 (회귀 가드)', async () => {
      // trim 전 값으로 가드하면 '   ' 가 통과해 매처가 비고 결과가 전멸한다.
      const wrapper = mount(EvSelect, { props: highlightProps, ...globalConfig });
      await openAndSearch(wrapper, '   ');

      const items = wrapper.findAll('.ev-select-dropbox-item');
      expect(items.map((i) => i.text())).toEqual(['apple pie apple', '바나나']);
    });

    it('highlight.match=true 에서도 공백만 입력하면 전체 목록 + 강조 없음', async () => {
      const wrapper = mount(EvSelect, {
        props: { ...highlightProps, highlight: { match: true } },
        ...globalConfig,
      });
      await openAndSearch(wrapper, '   ');

      const items = wrapper.findAll('.ev-select-dropbox-item');
      expect(items.map((i) => i.text())).toEqual(['apple pie apple', '바나나']);
      expect(wrapper.find('.ev-select-item-highlight').exists()).toBe(false);
    });

    it('비매칭 조각에 빈 class 속성이 남지 않는다', async () => {
      // normalizeClass(null) 은 '' 을 반환해 :class 삼항으로는 속성이 제거되지 않는다.
      // 매칭 조각만 span(정적 class)으로 내고 비매칭은 텍스트 노드로 렌더해야 빈 속성이 사라진다.
      const wrapper = mount(EvSelect, {
        props: { ...highlightProps, highlight: { match: true } },
        ...globalConfig,
      });
      await openAndSearch(wrapper, 'pie');

      const item = wrapper.find('.ev-select-dropbox-item');
      expect(item.text()).toBe('apple pie apple');
      expect(item.findAll('span[class=""]').length).toBe(0);
      expect(item.find('.ev-select-item-highlight').text()).toBe('pie');
    });

    it('disabled 항목은 항목명 전체가 일치해도 강조색 inline style 이 붙지 않는다', async () => {
      // 이름 전체가 매칭되면 강조색이 disabled 회색을 전부 덮어 "선택 불가"를 알 수 없게 된다.
      const wrapper = mount(EvSelect, {
        props: {
          items: [
            { name: 'apple', value: 'a' },
            { name: 'apple', value: 'b', disabled: true },
          ],
          filterable: true,
          highlight: { match: true, color: 'rgb(64, 158, 255)' },
        },
        ...globalConfig,
      });
      await openAndSearch(wrapper, 'apple');

      const items = wrapper.findAll('.ev-select-dropbox-item');
      const enabledMark = items[0].find('.ev-select-item-highlight');
      const disabledMark = items[1].find('.ev-select-item-highlight');

      // 매칭 구간 표시(굵기) 자체는 disabled 에서도 유지된다.
      expect(disabledMark.exists()).toBe(true);
      expect(disabledMark.text()).toBe('apple');
      // 색상만 빠진다 — inline style 이 없어야 SCSS 의 color:inherit 가 회색을 지킨다.
      expect(enabledMark.attributes('style')).toContain('rgb(64, 158, 255)');
      expect(disabledMark.attributes('style')).toBeUndefined();
    });

    it('여러 항목을 연속 렌더해도 매처 lastIndex 오염 없이 강조된다 (공유 인스턴스 가드)', async () => {
      // globalMatchers 의 정규식을 모든 항목이 공유하므로,
      // lastIndex 를 리셋하지 않으면 두 번째 이후 항목의 강조가 누락된다.
      const wrapper = mount(EvSelect, {
        props: {
          items: [
            { name: 'apple one', value: '1' },
            { name: 'apple two', value: '2' },
            { name: 'apple three', value: '3' },
          ],
          filterable: true,
          highlight: { match: true },
        },
        ...globalConfig,
      });
      await openAndSearch(wrapper, 'apple');

      // 세 항목 모두 각각 강조되어야 한다 (첫 항목만 강조되면 lastIndex 오염).
      expect(wrapper.findAll('.ev-select-item-highlight').map((m) => m.text())).toEqual([
        'apple',
        'apple',
        'apple',
      ]);
    });

    it('highlight.match=false 이면 강조하지 않는다', async () => {
      const wrapper = mount(EvSelect, {
        props: { ...highlightProps, highlight: { match: false } },
        ...globalConfig,
      });
      await openAndSearch(wrapper, 'apple');

      expect(wrapper.find('.ev-select-item-highlight').exists()).toBe(false);
    });

    it('highlight.match=true + 검색 시 매칭된 모든 구간이 강조된다', async () => {
      const wrapper = mount(EvSelect, {
        props: { ...highlightProps, highlight: { match: true } },
        ...globalConfig,
      });
      await openAndSearch(wrapper, 'apple');

      const marks = wrapper.findAll('.ev-select-item-highlight');
      expect(marks.length).toBe(2);
      marks.forEach((mark) => expect(mark.text()).toBe('apple'));
      // 강조 여부와 무관하게 표시 텍스트는 원본과 동일해야 한다.
      expect(wrapper.find('.ev-select-dropbox-item').text()).toBe('apple pie apple');
    });

    it('강조 구간을 제외한 나머지 텍스트는 강조되지 않는다', async () => {
      const wrapper = mount(EvSelect, {
        props: { ...highlightProps, highlight: { match: true } },
        ...globalConfig,
      });
      await openAndSearch(wrapper, 'pie');

      const marks = wrapper.findAll('.ev-select-item-highlight');
      expect(marks.length).toBe(1);
      expect(marks[0].text()).toBe('pie');
    });

    it('highlight.color 지정 시 매칭 구간에만 해당 색상이 inline 적용된다', async () => {
      const wrapper = mount(EvSelect, {
        props: { ...highlightProps, highlight: { match: true, color: 'rgb(64, 158, 255)' } },
        ...globalConfig,
      });
      await openAndSearch(wrapper, 'pie');

      const mark = wrapper.find('.ev-select-item-highlight');
      expect(mark.attributes('style')).toContain('rgb(64, 158, 255)');
    });

    it('검색어가 비면 강조가 사라진다', async () => {
      const wrapper = mount(EvSelect, {
        props: { ...highlightProps, highlight: { match: true } },
        ...globalConfig,
      });
      await openAndSearch(wrapper, 'apple');
      expect(wrapper.find('.ev-select-item-highlight').exists()).toBe(true);

      await wrapper.find('.ev-input-query').setValue('');
      await nextTick();
      expect(wrapper.find('.ev-select-item-highlight').exists()).toBe(false);
    });

    it('filterable=false 이면 highlight.match=true 여도 강조하지 않는다', async () => {
      const wrapper = mount(EvSelect, {
        props: { ...highlightProps, filterable: false, highlight: { match: true } },
        ...globalConfig,
      });
      await wrapper.find('.ev-input').trigger('click');
      await nextTick();

      expect(wrapper.find('.ev-select-item-highlight').exists()).toBe(false);
    });

    it('checkable 모드에서도 매칭 구간이 강조된다', async () => {
      const wrapper = mount(EvSelect, {
        props: { ...highlightProps, checkable: true, highlight: { match: true } },
        ...globalConfig,
      });
      await openAndSearch(wrapper, 'pie');

      expect(wrapper.find('.ev-select-item-highlight').text()).toBe('pie');
    });

    it('multiple + checkable 모드에서도 매칭 구간이 강조된다', async () => {
      const wrapper = mount(EvSelect, {
        props: {
          ...highlightProps,
          multiple: true,
          checkable: true,
          modelValue: [],
          highlight: { match: true },
        },
        ...globalConfig,
      });
      await wrapper.find('.ev-input.multiple').trigger('click');
      await wrapper.find('.ev-input-query').setValue('pie');
      await nextTick();

      expect(wrapper.find('.ev-select-item-highlight').text()).toBe('pie');
    });

    it('IME 조합 중에도 입력창 표시값과 강조가 어긋나지 않는다 (회귀 가드)', async () => {
      // 조합 중 갱신을 보류하면 입력창 글자와 목록/강조가 어긋난다.
      // (실제 버그: 입력창엔 'ㅗ률'인데 항목엔 'name'이 강조된 상태)
      const wrapper = mount(EvSelect, {
        props: { ...highlightProps, highlight: { match: true } },
        ...globalConfig,
      });
      await wrapper.find('.ev-input').trigger('click');
      const query = wrapper.find('.ev-input-query');

      await query.setValue('apple');
      await nextTick();
      expect(wrapper.findAll('.ev-select-item-highlight').length).toBe(2);

      // 한글 조합 시작 → 입력창이 'ㅗ'로 바뀌면 이전 검색어(apple) 강조는 남으면 안 된다.
      await query.trigger('compositionstart');
      query.element.value = 'ㅗ';
      await query.trigger('input');
      await nextTick();

      expect(query.element.value).toBe('ㅗ');
      // 'ㅗ'는 어떤 항목과도 매칭되지 않으므로 강조가 남아 있으면 안 된다.
      expect(wrapper.findAll('.ev-select-item-highlight').length).toBe(0);
      expect(wrapper.find('.ev-select-dropbox-item').text()).toBe('NO MATCHING DATA');
    });

    it('IME 조합 중 입력이 곧바로 필터·강조에 반영된다', async () => {
      const wrapper = mount(EvSelect, {
        props: { ...highlightProps, highlight: { match: true } },
        ...globalConfig,
      });
      await wrapper.find('.ev-input').trigger('click');
      const query = wrapper.find('.ev-input-query');

      // 조합 중(compositionend 이전)이라도 목록이 즉시 좁혀져야 한다.
      await query.trigger('compositionstart');
      query.element.value = '바나';
      await query.trigger('input');
      await nextTick();

      const items = wrapper.findAll('.ev-select-dropbox-item');
      expect(items.length).toBe(1);
      expect(items[0].text()).toBe('바나나');
      expect(wrapper.find('.ev-select-item-highlight').text()).toBe('바나');
    });

    it('자판 변환 없이 입력한 영문도 한글 항목을 찾고 강조한다 (편의 검색, PR #1405)', async () => {
      // PR #1405 [#1404] "한/영 변환을 하지 않고 입력하는 text 도 검색이 되도록" 이 의도한 동작.
      // 'sk'는 두벌식 자판에서 '나'이므로 '바나나'가 걸리고, 그 구간이 강조되어야 한다.
      const wrapper = mount(EvSelect, {
        props: { ...highlightProps, highlight: { match: true } },
        ...globalConfig,
      });
      await openAndSearch(wrapper, 'sk');

      const items = wrapper.findAll('.ev-select-dropbox-item');
      expect(items.length).toBe(1);
      expect(items[0].text()).toBe('바나나');
      // '바나나'의 두 '나'는 맞닿아 있어 하나의 구간('나나')으로 병합된다.
      expect(wrapper.findAll('.ev-select-item-highlight').map((m) => m.text())).toEqual(['나나']);
    });

    it('한↔영 자판 변환으로 필터된 항목도 같은 매처로 강조된다 (필터-강조 일관성)', async () => {
      const wrapper = mount(EvSelect, {
        props: { ...highlightProps, highlight: { match: true } },
        ...globalConfig,
      });
      // 'qksk' 는 engToKor 로 '바나' 가 되어 '바나나' 가 필터에 걸린다.
      await openAndSearch(wrapper, 'qksk');

      const items = wrapper.findAll('.ev-select-dropbox-item');
      expect(items.length).toBe(1);
      expect(items[0].text()).toBe('바나나');
      // 원문 'qksk' 매처는 안 걸리므로, 변환 매처를 공유하지 않으면 강조가 사라진다.
      expect(wrapper.find('.ev-select-item-highlight').text()).toBe('바나');
    });
  });
describe('clearable + falsy 값 (#2399)', () => {
  it('값이 0 인 항목을 골라도 clear 아이콘이 보이고 누르면 지워진다', async () => {
    const wrapper = mount(EvSelect, {
      props: { items: [{ name: '영', value: 0 }], modelValue: 0, clearable: true },
      ...globalConfig,
    });
    const suffix = wrapper.find('.ev-input-suffix .ev-icon-error');
    expect(suffix.exists()).toBe(true);
    expect(suffix.element.parentElement.style.display).not.toBe('none');
    await suffix.trigger('click');
    expect(wrapper.emitted('update:modelValue').pop()).toEqual([null]);
  });
});
});
