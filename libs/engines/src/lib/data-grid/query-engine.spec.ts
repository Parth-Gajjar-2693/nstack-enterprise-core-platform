import { applyQuery, matchesFilterGroup } from './query-engine';
import type { GridQueryState } from './types';

const baseQuery: GridQueryState = {
  search: '',
  searchFields: [],
  filters: null,
  grouping: [],
  sort: [],
  columns: [],
  page: 1,
  pageSize: 50,
};

describe('enterprise query engine', () => {
  it('matches nested AND/OR filter groups', () => {
    const row = { name: 'Atlas', region: 'EMEA', value: 120000 };
    const group = {
      id: 'root',
      combinator: 'and' as const,
      conditions: [{ id: 'region', field: 'region', operator: 'equals' as const, value: 'EMEA' }],
      groups: [{
        id: 'value',
        combinator: 'or' as const,
        conditions: [
          { id: 'high', field: 'value', operator: 'gt' as const, value: 100000 },
          { id: 'name', field: 'name', operator: 'starts_with' as const, value: 'Nova' },
        ],
      }],
    };

    expect(matchesFilterGroup(row, group)).toBe(true);
  });

  it('applies global search and sorting', () => {
    const rows = [
      { id: 1, name: 'Atlas', value: 20 },
      { id: 2, name: 'Nimbus', value: 40 },
      { id: 3, name: 'Atlas Prime', value: 10 },
    ];
    const query = {
      ...baseQuery,
      search: 'atlas',
      searchFields: ['name'],
      sort: [{ field: 'value', direction: 'desc' as const }],
    };

    expect(applyQuery(rows, query).map((row) => row.id)).toEqual([1, 3]);
  });

  it('returns no rows when a custom filter has no match', () => {
    const query = {
      ...baseQuery,
      filters: {
        id: 'root',
        combinator: 'and' as const,
        conditions: [{ id: 'value', field: 'value', operator: 'gt' as const, value: 100 }],
      },
    };

    expect(applyQuery([{ id: 1, value: 20 }], query)).toEqual([]);
  });
});
