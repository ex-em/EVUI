import { describe, it, expect, vi, afterEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import Z_INDEX from './zIndex';
import EvMenuList from '@/components/contextMenu/MenuList.vue';
import EvSelect from '@/components/select/Select.vue';

describe('floating layer z-index scale', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('keeps popups above windows and below message boxes', () => {
    expect(Z_INDEX.POPUP).toBeGreaterThan(Z_INDEX.WINDOW_UPPER);
    expect(Z_INDEX.POPUP).toBeLessThan(Z_INDEX.MESSAGE_BOX);
    expect(Z_INDEX.WINDOW_LOWER).toBeLessThan(Z_INDEX.WINDOW_UPPER);
  });

  it('context menu list uses the popup z-index so it shows above an EvWindow', () => {
    const wrapper = mount(EvMenuList, {
      props: { items: [{ text: 'A', value: 'a' }], isShow: true },
    });
    const ul = wrapper.find('.ev-menu-ul').element;
    expect(ul.style.zIndex).toBe(String(Z_INDEX.POPUP));
    wrapper.unmount();
  });

  it('teleported select dropdown uses the popup z-index above an EvWindow', async () => {
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(1000);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
      if (this.classList?.contains('ev-select__wrapper')) {
        return { top: 100, bottom: 130, left: 50, width: 200, height: 30, y: 100 };
      }
      if (this.classList?.contains('ev-select-dropbox')) return { height: 175 };
      return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0 };
    });

    const wrapper = mount(EvSelect, {
      props: {
        items: [
          { name: 'A', value: 'a' },
          { name: 'B', value: 'b' },
        ],
        teleport: 'body',
      },
      attachTo: document.body,
      global: { directives: { clickoutside: {} } },
    });

    await wrapper.find('.ev-input').trigger('click');
    await nextTick();
    await nextTick();

    const dropboxEl = document.querySelector('body > .ev-select-dropbox');
    expect(dropboxEl).not.toBeNull();
    expect(dropboxEl.style.zIndex).toBe(String(Z_INDEX.POPUP));
    wrapper.unmount();
  });
});
