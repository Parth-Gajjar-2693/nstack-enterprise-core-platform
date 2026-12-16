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
    case 'ends_with':
      return value.endsWith(target);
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
    case 'before':
      return Date.parse(String(raw)) < Date.parse(String(condition.value));
    case 'after':
      return Date.parse(String(raw)) > Date.parse(String(condition.value));
    case 'this_week': {
      const date = new Date(String(raw));
      const now = new Date();
      const start = new Date(now);
      start.setDate(now.getDate() - ((now.getDay() + 6) % 7));
      start.setHours(0, 0, 0, 0);
      return date >= start && date <= now;
    }
    case 'this_month': {
      const date = new Date(String(raw));
      const now = new Date();
      return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
    }
    case 'this_year': {
      const date = new Date(String(raw));
      return date.getFullYear() === new Date().getFullYear();
    }
    case 'last_days': {
      const date = new Date(String(raw));
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - Number(condition.value || 30));
      return date >= cutoff;
    }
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
