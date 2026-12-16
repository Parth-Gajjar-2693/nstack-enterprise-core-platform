import type { ReactNode } from 'react';

export type FieldType =
  | 'text' | 'number' | 'currency' | 'percentage' | 'date' | 'datetime'
  | 'boolean' | 'select' | 'enum' | 'relation' | 'email' | 'phone'
  | 'link' | 'progress' | 'status' | 'tags' | 'avatar' | 'image'
  | 'priority' | 'activity';
export type FilterOperator =
  | 'contains'
  | 'not_contains'
  | 'equals'
  | 'not_equals'
  | 'starts_with'
  | 'ends_with'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'is_empty'
  | 'is_not_empty'
  | 'before'
  | 'after'
  | 'this_week'
  | 'this_month'
  | 'this_year'
  | 'last_days';

export interface FilterCondition {
  id: string;
  field: string;
  operator: FilterOperator;
  value?: string | number | boolean;
}

export interface FilterGroup {
  id: string;
  combinator: 'and' | 'or';
  conditions: FilterCondition[];
  groups?: FilterGroup[];
}

export type SortDirection = 'asc' | 'desc';

export interface SortState {
  field: string;
  direction: SortDirection;
}

export interface ColumnPreference {
  id: string;
  visible: boolean;
  pinned?: 'left' | 'right';
  width: number;
  order: number;
}

export interface GridQueryState {
  search: string;
  searchFields: string[];
  filters: FilterGroup | null;
  grouping: string[];
  sort: SortState[];
  columns: ColumnPreference[];
  page: number;
  pageSize: number;
  view?: 'list' | 'kanban' | 'form' | 'calendar' | 'pivot' | 'graph' | 'activity' | 'gantt' | 'map';
  density?: 'compact' | 'standard' | 'comfortable';
}

export interface SavedView {
  id: string;
  name: string;
  query: GridQueryState;
  isFavorite?: boolean;
}

export interface DataGridColumn<T extends object> {
  id: string;
  header: string;
  accessor: keyof T & string;
  type?: FieldType;
  width?: number;
  pinned?: 'left' | 'right';
  sortable?: boolean;
  filterable?: boolean;
  editable?: boolean;
  options?: readonly { label: string; value: string | number }[];
  aggregate?: 'sum' | 'average' | 'count';
  cell?: (value: T[keyof T], row: T) => ReactNode;
  footer?: (rows: readonly T[]) => ReactNode;
  required?: boolean;
  validation?: (value: T[keyof T], row: T) => string | null;
  readOnly?: (row: T) => boolean;
  widget?: string;
  editor?: string;
}

export interface DataGridAdapter<T extends object> {
  fetch: (query: GridQueryState) => Promise<{
    rows: readonly T[];
    total: number;
  }>;
  update?: (id: string, patch: Partial<T>) => Promise<T>;
  create?: (row: Partial<T>) => Promise<T>;
  delete?: (id: string) => Promise<void>;
  duplicate?: (id: string) => Promise<T>;
  archive?: (ids: readonly string[]) => Promise<void>;
  restore?: (ids: readonly string[]) => Promise<void>;
}
