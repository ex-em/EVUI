import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import EvCalendar from './Calendar.vue';

const multiOptions = (extra = {}) => ({
  multiType: 'date',
  multiDayLimit: 5,
  ...extra,
});

const selectedCount = (wrapper) => wrapper.findAll('.ev-calendar-date-td.selected').length;

describe('EvCalendar modelValue watch (#2402)', () => {
  it('dateMulti에서 고른 순서와 관계없이 내림차순 값이 취소되지 않는다', async () => {
    const wrapper = mount(EvCalendar, {
      props: { modelValue: ['2024-01-20'], mode: 'dateMulti', options: multiOptions() },
    });

    await wrapper.setProps({ modelValue: ['2024-01-20', '2024-01-10'] });
    await nextTick();

    expect(wrapper.emitted('update:modelValue')).toBeFalsy();
    expect(selectedCount(wrapper)).toBe(2);
  });

  it('dateMulti의 모든 날짜가 disabledDate 검사를 받는다', async () => {
    const disabledDate = (d) => d.toISOString().startsWith('2024-01-15');
    const wrapper = mount(EvCalendar, {
      props: {
        modelValue: ['2024-01-20'],
        mode: 'dateMulti',
        options: multiOptions({ disabledDate }),
      },
    });

    await wrapper.setProps({ modelValue: ['2024-01-20', '2024-01-15'] });
    await nextTick();

    const emitted = wrapper.emitted('update:modelValue');
    expect(emitted).toBeTruthy();
    expect(emitted[emitted.length - 1][0]).toEqual(['2024-01-20']);
  });

  it('dateMulti에서 외부 값 변경과 빈 배열이 달력에 바로 반영된다', async () => {
    const wrapper = mount(EvCalendar, {
      props: { modelValue: ['2024-01-10'], mode: 'dateMulti', options: multiOptions() },
    });
    expect(selectedCount(wrapper)).toBe(1);

    await wrapper.setProps({ modelValue: ['2024-01-15'] });
    await nextTick();
    expect(selectedCount(wrapper)).toBe(1);

    await wrapper.setProps({ modelValue: [] });
    await nextTick();
    expect(selectedCount(wrapper)).toBe(0);
  });

  it('dateRange에서 빈 배열로 바꾸면 이전 선택 표시가 사라진다', async () => {
    const wrapper = mount(EvCalendar, {
      props: { modelValue: ['2024-01-10', '2024-01-15'], mode: 'dateRange' },
    });
    expect(selectedCount(wrapper)).toBeGreaterThan(0);

    await wrapper.setProps({ modelValue: [] });
    await nextTick();
    expect(selectedCount(wrapper)).toBe(0);
  });
});
