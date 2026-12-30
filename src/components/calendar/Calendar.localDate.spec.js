import { describe, it, expect, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import EvCalendar from './Calendar.vue';
import { parseLocalDate } from './uses';

const findDayCell = (wrapper, dayText) =>
  wrapper
    .findAll('.ev-calendar-date-area')
    .at(0)
    .findAll('.ev-calendar-date-td')
    .find(
      (td) =>
        !td.classes().includes('prev') &&
        !td.classes().includes('next') &&
        td.text().trim() === dayText,
    );

describe('EvCalendar disabledDate local date (#2400)', () => {
  it('parseLocalDate는 날짜 문자열을 로컬 0시로 해석한다', () => {
    const date = parseLocalDate('2024-01-13');
    expect(date.getFullYear()).toBe(2024);
    expect(date.getMonth()).toBe(0);
    expect(date.getDate()).toBe(13);
    expect(date.getHours()).toBe(0);
    expect(date.getDay()).toBe(6);

    const dateTime = parseLocalDate('2024-01-13 09:30:00');
    expect(dateTime.getDate()).toBe(13);
    expect(dateTime.getHours()).toBe(9);
    expect(dateTime.getMinutes()).toBe(30);
  });

  it('주말을 막으면 토요일 칸이 비활성으로 보이고 클릭해도 선택되지 않는다', async () => {
    const disabledDate = vi.fn((d) => d.getDay() === 0 || d.getDay() === 6);
    const wrapper = mount(EvCalendar, {
      props: {
        modelValue: '2024-01-10',
        mode: 'date',
        options: { disabledDate },
      },
    });

    const saturday = findDayCell(wrapper, '13');
    expect(saturday.classes()).toContain('disabled');
    expect(saturday.classes()).not.toContain('selected');

    await saturday.trigger('click');
    await nextTick();

    expect(wrapper.emitted('update:modelValue')).toBeFalsy();
    const received = disabledDate.mock.calls.map(([d]) => d).find((d) => d.getDate() === 13);
    expect(received).toBeTruthy();
    expect(received.getHours()).toBe(0);
    expect(received.getDay()).toBe(6);
  });
});
