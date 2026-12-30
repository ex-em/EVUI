import { describe, it, expect } from 'vitest';
import { getUpdatedColumns, findLike, stringFilter } from './uses';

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

// row: [ROW_INDEX, ROW_CHECK_INDEX, ROW_DATA_INDEX, ...]
const makeItem = (value) => [0, false, ['a', value]];
const condition = (comparison, value = 'app') => ({ index: 1, comparison, value });

describe('findLike', () => {
  it('treats undefined and null as no match', () => {
    expect(findLike('app', undefined)).toBe(false);
    expect(findLike('app', null)).toBe(false);
    expect(findLike('app', 'apple')).toBe(true);
  });
});

describe('stringFilter', () => {
  it('does not throw for undefined, false or NaN cells in every string condition', () => {
    const comparisons = ['%s%', 'notLike', 's%', '%s', '=', '!=', 'isEmpty', 'isNotEmpty'];
    [undefined, false, NaN, null, 0, 'Apple', ''].forEach((cell) => {
      comparisons.forEach((comparison) => {
        expect(() => stringFilter(makeItem(cell), condition(comparison))).not.toThrow();
        expect(typeof stringFilter(makeItem(cell), condition(comparison))).toBe('boolean');
      });
    });
  });

  it('handles a row shorter than the column count', () => {
    const shortRow = [0, false, ['a']];
    expect(stringFilter(shortRow, condition('%s%'))).toBe(false);
    expect(stringFilter(shortRow, condition('isEmpty'))).toBe(true);
  });

  it('matches false and NaN cells as strings with = and !=', () => {
    expect(stringFilter(makeItem(false), condition('=', 'false'))).toBe(true);
    expect(stringFilter(makeItem(false), condition('!=', 'false'))).toBe(false);
    expect(stringFilter(makeItem(NaN), condition('=', 'NaN'))).toBe(true);
    expect(stringFilter(makeItem(NaN), condition('!=', 'NaN'))).toBe(false);
  });

  it('keeps like and equality results for normal strings', () => {
    expect(stringFilter(makeItem('Apple'), condition('%s%'))).toBe(true);
    expect(stringFilter(makeItem('Apple'), condition('notLike'))).toBe(false);
    expect(stringFilter(makeItem('Apple'), condition('s%', 'ap'))).toBe(true);
    expect(stringFilter(makeItem('Apple'), condition('%s', 'le'))).toBe(true);
    expect(stringFilter(makeItem('Apple'), condition('=', 'apple'))).toBe(true);
    expect(stringFilter(makeItem(null), condition('isEmpty'))).toBe(true);
    expect(stringFilter(makeItem(undefined), condition('isNotEmpty'))).toBe(false);
  });
});
