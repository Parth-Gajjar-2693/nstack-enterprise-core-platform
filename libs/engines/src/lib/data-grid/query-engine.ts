import type {
  FilterCondition,
  FilterGroup,
  GridQueryState,
  SortState,
} from './types';

function matchesCondition(row: Record<string, unknown>, condition: FilterCondition): boolean {
  const raw = row[condition.field];
  const value = raw == null ? '' : String(raw).toLowerCase();
  const target = condition.value == null ? '' : String(condition.value).toLowerCase();

  switch (condition.operator) {
    case 'equals':
      return value === target;
    case 'not_equals':
      return value !== target;
    case 'starts_with':
      return value.startsWith(target);
    case 'not_contains':
      return !value.includes(target);
    case 'gt':
      return Number(raw) > Number(condition.value);
    case 'gte':
      return Number(raw) >= Number(condition.value);
    case 'lt':
      return Number(raw) < Number(condition.value);
    case 'lte':
      return Number(raw) <= Number(condition.value);
    case 'is_empty':
      return raw == null || value === '';
    case 'is_not_empty':
      return raw != null && value !== '';
    case 'contains':
    default:
      return value.includes(target);
  }
}

export function matchesFilterGroup(row: Record<string, unknown>, group: FilterGroup): boolean {
  const conditionResults = group.conditions.map((condition) => matchesCondition(row, condition));
  const groupResults = (group.groups ?? []).map((nested) => matchesFilterGroup(row, nested));
  const results = [...conditionResults, ...groupResults];
  if (!results.length) return true;
  return group.combinator === 'or' ? results.some(Boolean) : results.every(Boolean);
}

export function applyQuery<T extends Record<string, unknown>>(
  rows: readonly T[],
  query: GridQueryState
): readonly T[] {
  let result = [...rows];

  if (query.search.trim()) {
    const needle = query.search.trim().toLowerCase();
    result = result.filter((row) =>
      query.searchFields.some((field) =>
        String(row[field] ?? '').toLowerCase().includes(needle)
      )
    );
  }

  if (query.filters) {
    result = result.filter((row) => matchesFilterGroup(row, query.filters as FilterGroup));
  }

  if (query.sort.length) {
    result.sort((left, right) => {
      for (const sort of query.sort as SortState[]) {
        const a = left[sort.field];
        const b = right[sort.field];
        if (a == null && b != null) return sort.direction === 'asc' ? -1 : 1;
        if (a != null && b == null) return sort.direction === 'asc' ? 1 : -1;
        if (a === b) continue;
        const comparison = a != null && b != null
          ? String(a).localeCompare(String(b), undefined, { numeric: true })
          : 0;
        if (comparison) return sort.direction === 'asc' ? comparison : -comparison;
      }
      return 0;
    });
  }

  return result;
}
