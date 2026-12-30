import { describe, it, expect } from 'vitest';
import { getUpdatedColumns, numberFilterValue } from './uses';

describe('numberFilterValue (#2388)', () => {
  const cases = [
    { raw: null, type: 'number' },
    { raw: '', type: 'number' },
    { raw: undefined, type: 'number' },
    { raw: null, type: 'float' },
    { raw: '', type: 'float' },
    { raw: undefined, type: 'float' },
  ];

  it.each(cases)('빈 셀($raw, $type)은 Is empty 에 포함된다', ({ raw, type }) => {
    expect(numberFilterValue(raw, 'isEmpty', '', type)).toBe(true);
    expect(numberFilterValue(raw, 'isNotEmpty', '', type)).toBe(false);
  });

  it.each(cases)('빈 셀($raw, $type)은 값 비교에 섞이지 않는다', ({ raw, type }) => {
    ['=', '!=', '>', '<', '<=', '>='].forEach((comparison) => {
      expect(numberFilterValue(raw, comparison, '0', type)).toBe(false);
    });
    expect(numberFilterValue(raw, '<=', '0', type)).toBe(false);
    expect(numberFilterValue(raw, '>=', '0', type)).toBe(false);
  });

  it('실제 0 값의 필터 결과는 그대로다', () => {
    ['number', 'float'].forEach((type) => {
      expect(numberFilterValue(0, '=', '0', type)).toBe(true);
      expect(numberFilterValue(0, 'isEmpty', '0', type)).toBe(false);
      expect(numberFilterValue(0, 'isNotEmpty', '0', type)).toBe(true);
      expect(numberFilterValue(0, '<', '1', type)).toBe(true);
    });
  });

  it('NaN 문자열은 빈 값으로 본다', () => {
    expect(numberFilterValue('abc', 'isEmpty', '', 'number')).toBe(true);
    expect(numberFilterValue('abc', 'isNotEmpty', '', 'number')).toBe(false);
  });

  it('쉼표가 있는 필터 값도 비교한다', () => {
    expect(numberFilterValue(1500, '=', '1,500', 'number')).toBe(true);
    expect(numberFilterValue(1.23456, '=', '1.235', 'float')).toBe(true);
  });
});

describe('getUpdatedColumns', () => {
  it('originColumns만 있으면 그대로 반환한다', () => {
    const stores = {
      originColumns: [
        { index: 0, field: 'name', width: 100 },
        { index: 1, field: 'age', width: 80 },
      ],
      filteredColumns: [],
    };
    const result = getUpdatedColumns(stores);
    expect(result).toEqual([
      { index: 0, field: 'name', width: 100 },
      { index: 1, field: 'age', width: 80 },
    ]);
  });

  it('filteredColumns 정보가 병합된다', () => {
    const stores = {
      originColumns: [
        { index: 0, field: 'name', width: 100 },
        { index: 1, field: 'age', width: 80 },
      ],
      filteredColumns: [{ index: 1, width: 120, hidden: true }],
    };
    const result = getUpdatedColumns(stores);
    expect(result[0]).toEqual({ index: 0, field: 'name', width: 100 });
    expect(result[1]).toEqual({ index: 1, field: 'age', width: 120, hidden: true });
  });

  it('movedColumns가 있으면 originColumns 대신 사용한다', () => {
    const stores = {
      originColumns: [
        { index: 0, field: 'name' },
        { index: 1, field: 'age' },
      ],
      movedColumns: [
        { index: 1, field: 'age' },
        { index: 0, field: 'name' },
      ],
      filteredColumns: [],
    };
    const result = getUpdatedColumns(stores);
    expect(result[0].field).toBe('age');
    expect(result[1].field).toBe('name');
  });

  it('빈 stores를 처리한다', () => {
    const stores = {
      originColumns: [],
      filteredColumns: [],
    };
    expect(getUpdatedColumns(stores)).toEqual([]);
  });
});
