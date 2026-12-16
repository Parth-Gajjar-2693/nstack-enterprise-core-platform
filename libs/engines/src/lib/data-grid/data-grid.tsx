import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Button, Dropdown, Icon, Input, Modal } from '@nstack/ui';
import { applyQuery } from './query-engine';
import { cloneQuery, loadSavedViews, saveSavedViews } from './preferences';
import type {
  DataGridAdapter,
  DataGridColumn,
  FieldType,
  FilterCondition,
  FilterGroup,
  FilterOperator,
  GridQueryState,
  SavedView,
  SortState,
} from './types';

// ─── operators ─────────────────────────────────────────────────────────────────

const ALL_OPERATORS: readonly { value: FilterOperator; label: string }[] = [
  { value: 'contains', label: 'contains' },
  { value: 'not_contains', label: 'does not contain' },
  { value: 'equals', label: 'is equal to' },
  { value: 'not_equals', label: 'is not equal to' },
  { value: 'starts_with', label: 'starts with' },
  { value: 'ends_with', label: 'ends with' },
  { value: 'gt', label: 'greater than' },
  { value: 'gte', label: 'at least' },
  { value: 'lt', label: 'less than' },
  { value: 'lte', label: 'at most' },
  { value: 'is_empty', label: 'is empty' },
  { value: 'is_not_empty', label: 'is not empty' },
  { value: 'before', label: 'is before' },
  { value: 'after', label: 'is after' },
  { value: 'this_week', label: 'this week' },
  { value: 'this_month', label: 'this month' },
  { value: 'this_year', label: 'this year' },
  { value: 'last_days', label: 'in the last N days' },
];

const TEXT_OPERATORS: FilterOperator[] = ['contains', 'not_contains', 'equals', 'not_equals', 'starts_with', 'ends_with', 'is_empty', 'is_not_empty'];
const NUMBER_OPERATORS: FilterOperator[] = ['equals', 'not_equals', 'gt', 'gte', 'lt', 'lte', 'is_empty', 'is_not_empty'];
const DATE_OPERATORS: FilterOperator[] = ['before', 'after', 'equals', 'this_week', 'this_month', 'this_year', 'last_days', 'is_empty', 'is_not_empty'];
const BOOL_OPERATORS: FilterOperator[] = ['equals', 'not_equals', 'is_empty', 'is_not_empty'];
const NO_VALUE_OPERATORS = new Set<FilterOperator>(['is_empty', 'is_not_empty', 'this_week', 'this_month', 'this_year']);

function operatorsForType(type?: FieldType): readonly { value: FilterOperator; label: string }[] {
  let allowed: FilterOperator[];
  if (type === 'number' || type === 'currency' || type === 'percentage' || type === 'progress') allowed = NUMBER_OPERATORS;
  else if (type === 'date' || type === 'datetime') allowed = DATE_OPERATORS;
  else if (type === 'boolean') allowed = BOOL_OPERATORS;
  else allowed = TEXT_OPERATORS;
  return ALL_OPERATORS.filter((op) => allowed.includes(op.value));
}

// ─── default cell renderers (typed widgets) ────────────────────────────────────

function ProgressBar({ value }: { value: number }) {
  const pct = Math.min(100, Math.max(0, Number(value) || 0));
  return (
    <span className="grid-progress">
      <span className="grid-progress__bar" style={{ width: `${pct}%` }} aria-hidden="true" />
      <span className="grid-progress__label">{pct}%</span>
    </span>
  );
}

function PriorityDot({ value }: { value: string }) {
  const map: Record<string, string> = { low: '#54b87e', medium: '#e7b655', high: '#ff8490', critical: '#c94855' };
  const color = map[String(value).toLowerCase()] ?? 'var(--color-text-muted)';
  return (
    <span className="grid-priority">
      <span className="grid-priority__dot" style={{ background: color }} aria-hidden="true" />
      <span>{value}</span>
    </span>
  );
}

function AvatarCell({ value }: { value: string }) {
  const initials = String(value).split(' ').map((part) => part[0] ?? '').join('').slice(0, 2).toUpperCase();
  return <span className="grid-avatar" aria-label={value} title={value}>{initials}</span>;
}

function TagsCell({ value }: { value: string }) {
  const tags = String(value).split(',').map((tag) => tag.trim()).filter(Boolean);
  return (
    <span className="grid-tags">
      {tags.map((tag) => <span className="grid-tag" key={tag}>{tag}</span>)}
    </span>
  );
}

function renderTypedCell(value: unknown, type?: FieldType): ReactNode {
  if (value == null || value === '') return <span className="grid-cell--empty">—</span>;
  switch (type) {
    case 'boolean':
      return <span className={`grid-boolean grid-boolean--${value ? 'yes' : 'no'}`} aria-label={value ? 'Yes' : 'No'}>{value ? '✓' : '✗'}</span>;
    case 'currency':
      return <span className="grid-cell--number">${Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>;
    case 'percentage':
      return <span className="grid-cell--number">{String(value)}%</span>;
    case 'progress':
      return <ProgressBar value={Number(value)} />;
    case 'priority':
      return <PriorityDot value={String(value)} />;
    case 'avatar':
      return <AvatarCell value={String(value)} />;
    case 'tags':
      return <TagsCell value={String(value)} />;
    case 'email':
      return <a className="grid-link" href={`mailto:${value}`}>{String(value)}</a>;
    case 'phone':
      return <a className="grid-link" href={`tel:${value}`}>{String(value)}</a>;
    case 'link':
      return <a className="grid-link" href={String(value)} target="_blank" rel="noopener noreferrer">{String(value)}</a>;
    case 'number':
      return <span className="grid-cell--number">{Number(value).toLocaleString()}</span>;
    default:
      return <span>{String(value)}</span>;
  }
}

// ─── typed inline editor ───────────────────────────────────────────────────────

interface InlineCellEditorProps {
  value: string;
  type?: FieldType;
  options?: readonly { label: string; value: string | number }[];
  onChange: (value: string) => void;
  onCommit: () => void;
  onCancel: () => void;
  label: string;
}

function InlineCellEditor({ value, type, options, onChange, onCommit, onCancel, label }: InlineCellEditorProps) {
  const handleKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') onCancel();
    if (event.key === 'Enter') onCommit();
  };

  if ((type === 'select' || type === 'enum') && options?.length) {
    return (
      <select
        className="grid-inline-input grid-inline-select"
        aria-label={label}
        autoFocus
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onCommit}
        onKeyDown={handleKey}
      >
        {options.map((opt) => <option key={String(opt.value)} value={String(opt.value)}>{opt.label}</option>)}
      </select>
    );
  }

  if (type === 'boolean') {
    return (
      <select
        className="grid-inline-input grid-inline-select"
        aria-label={label}
        autoFocus
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onCommit}
        onKeyDown={handleKey}
      >
        <option value="true">Yes</option>
        <option value="false">No</option>
      </select>
    );
  }

  if (type === 'date') {
    return (
      <input
        className="grid-inline-input"
        type="date"
        aria-label={label}
        autoFocus
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onCommit}
        onKeyDown={handleKey}
      />
    );
  }

  if (type === 'datetime') {
    return (
      <input
        className="grid-inline-input"
        type="datetime-local"
        aria-label={label}
        autoFocus
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onCommit}
        onKeyDown={handleKey}
      />
    );
  }

  if (type === 'number' || type === 'currency' || type === 'percentage' || type === 'progress') {
    return (
      <input
        className="grid-inline-input"
        type="number"
        aria-label={label}
        autoFocus
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onCommit}
        onKeyDown={handleKey}
      />
    );
  }

  return (
    <input
      className="grid-inline-input"
      type="text"
      aria-label={label}
      autoFocus
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onCommit}
      onKeyDown={handleKey}
    />
  );
}

// ─── prop types ───────────────────────────────────────────────────────────────

export interface DataGridProps<T extends Record<string, unknown>> {
  title: string;
  columns: readonly DataGridColumn<T>[];
  adapter: DataGridAdapter<T>;
  predefinedFilters?: readonly { id: string; label: string; group: FilterGroup }[];
  viewsStorageKey: string;
  onBulkAction?: (action: string, rows: readonly T[]) => void;
  rowActions?: readonly { id: string; label: string }[];
  controlledQuery?: GridQueryState;
  onQueryChange?: (query: GridQueryState) => void;
  /** Field accessor to group Kanban lanes by. Defaults to first column with type 'select' or 'enum'. */
  kanbanGroupField?: string;
}

function createCondition(field = ''): FilterCondition {
  return {
    id: `cond-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    field,
    operator: 'contains',
    value: '',
  };
}

function findConditionInGroup(group: FilterGroup, id: string): FilterCondition | null {
  const found = group.conditions.find((c) => c.id === id);
  if (found) return found;
  for (const nested of group.groups ?? []) {
    const result = findConditionInGroup(nested, id);
    if (result) return result;
  }
  return null;
}

function updateConditionInGroup(group: FilterGroup, id: string, patch: Partial<FilterCondition>): FilterGroup {
  return {
    ...group,
    conditions: group.conditions.map((c) => c.id === id ? { ...c, ...patch } : c),
    groups: group.groups?.map((nested) => updateConditionInGroup(nested, id, patch)),
  };
}

function removeConditionFromGroup(group: FilterGroup, id: string): FilterGroup {
  return {
    ...group,
    conditions: group.conditions.filter((c) => c.id !== id),
    groups: group.groups
      ?.map((nested) => removeConditionFromGroup(nested, id))
      .filter((nested) => nested.conditions.length > 0 || (nested.groups?.length ?? 0) > 0),
  };
}

// ─── main component ────────────────────────────────────────────────────────────

export function DataGrid<T extends Record<string, unknown>>(props: DataGridProps<T>) {
  const {
    title, columns, adapter,
    predefinedFilters = [],
    viewsStorageKey,
    controlledQuery,
    onQueryChange,
    kanbanGroupField,
  } = props;

  const defaultQuery = useMemo<GridQueryState>(() => ({
    search: '',
    searchFields: columns.map((column) => column.accessor),
    filters: null,
    grouping: [],
    sort: [],
    columns: columns.map((column, order) => ({
      id: column.id,
      visible: true,
      pinned: column.pinned,
      width: column.width ?? 160,
      order,
    })),
    page: 1,
    pageSize: 50,
    view: 'list',
    density: 'standard',
  }), [columns]);

  // Restore from URL on mount
  const [uncontrolledQuery, setUncontrolledQuery] = useState<GridQueryState>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const encoded = params.get('grid');
      if (encoded) return JSON.parse(decodeURIComponent(encoded)) as GridQueryState;
    } catch {
      /* ignore */
    }
    return defaultQuery;
  });

  const query = controlledQuery ?? uncontrolledQuery;

  const setQuery = useCallback((next: GridQueryState) => {
    if (!controlledQuery) setUncontrolledQuery(next);
    onQueryChange?.(next);
  }, [controlledQuery, onQueryChange]);

  const [rows, setRows] = useState<readonly T[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<{ id: string; field: string } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(['__all__']));
  const [views, setViews] = useState<SavedView[]>(() => loadSavedViews(viewsStorageKey));
  const [viewModal, setViewModal] = useState(false);
  const [viewName, setViewName] = useState('');
  const [draggedColumn, setDraggedColumn] = useState<string | null>(null);
  const [queryHistory, setQueryHistory] = useState<GridQueryState[]>([]);
  const [queryFuture, setQueryFuture] = useState<GridQueryState[]>([]);
  const [fullscreen, setFullscreen] = useState(false);
  const [quickCreate, setQuickCreate] = useState(false);
  const [newRow, setNewRow] = useState<Partial<T>>({});
  const [searchDraft, setSearchDraft] = useState(query.search);
  const scrollRef = useRef<HTMLDivElement>(null);
  const searchTimer = useRef<number | undefined>(undefined);

  // Sync searchDraft when controlled query search changes
  useEffect(() => { setSearchDraft(query.search); }, [query.search]);

  // Write URL on query change
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      params.set('grid', encodeURIComponent(JSON.stringify(query)));
      window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}${window.location.hash}`);
    } catch { /* restricted context */ }
  }, [query]);

  // Keyboard shortcuts: undo/redo
  useEffect(() => {
    const handler = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key === 'z') {
        event.preventDefault();
        setQueryHistory((hist) => {
          if (!hist.length) return hist;
          const prev = hist[hist.length - 1];
          setQueryFuture((fut) => [cloneQuery(query), ...fut]);
          setQuery(prev);
          return hist.slice(0, -1);
        });
      }
      if ((event.ctrlKey || event.metaKey) && (event.key === 'y' || (event.shiftKey && event.key === 'z'))) {
        event.preventDefault();
        setQueryFuture((fut) => {
          if (!fut.length) return fut;
          const next = fut[0];
          setQueryHistory((hist) => [...hist, cloneQuery(query)]);
          setQuery(next);
          return fut.slice(1);
        });
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [query, setQuery]);

  const pushHistory = useCallback((current: GridQueryState) => {
    setQueryHistory((hist) => [...hist.slice(-29), cloneQuery(current)]);
    setQueryFuture([]);
  }, []);

  const setQueryWithHistory = useCallback((next: GridQueryState) => {
    pushHistory(query);
    setQuery(next);
  }, [query, pushHistory, setQuery]);

  // Data fetching
  const fetchRows = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await adapter.fetch(query);
      setRows(result.rows);
      setTotal(result.total);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to load records');
    } finally {
      setLoading(false);
    }
  }, [adapter, query]);

  // Debounced search
  useEffect(() => {
    window.clearTimeout(searchTimer.current);
    searchTimer.current = window.setTimeout(() => {
      if (searchDraft !== query.search) setQuery({ ...query, search: searchDraft, page: 1 });
    }, 300);
    return () => window.clearTimeout(searchTimer.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchDraft]);

  useEffect(() => {
    void fetchRows();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.search, query.filters, query.sort, query.page, query.pageSize, query.grouping]);

  // Client-side filter/sort (the adapter may already have done this for in-memory adapters, but
  // applying it again is idempotent — for server adapters, rows are pre-filtered so this is a no-op).
  const filteredRows = useMemo(
    () => applyQuery(rows as T[] & Record<string, unknown>[], query) as readonly T[],
    [rows, query]
  );
  const pagedRows = useMemo(() => {
    const start = (query.page - 1) * query.pageSize;
    return filteredRows.slice(start, start + query.pageSize);
  }, [filteredRows, query.page, query.pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / query.pageSize));

  const orderedVisibleColumns = useMemo(() =>
    query.columns
      .filter((pref) => pref.visible)
      .sort((a, b) => {
        const rank = (p: typeof a) => p.pinned === 'left' ? 0 : p.pinned === 'right' ? 2 : 1;
        return rank(a) - rank(b) || a.order - b.order;
      })
      .map((pref) => columns.find((col) => col.id === pref.id))
      .filter((col): col is DataGridColumn<T> => Boolean(col)),
    [query.columns, columns]
  );

  const virtualizer = useVirtualizer({
    count: pagedRows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => query.density === 'compact' ? 36 : query.density === 'comfortable' ? 56 : 44,
    overscan: 8,
  });

  // ── actions ─────────────────────────────────────────────────────────────────

  const rowId = (row: T) => String(row['id'] ?? '');

  const commitEdit = useCallback(async (row: T, column: DataGridColumn<T>) => {
    if (!column.editable || !adapter.update) { setEditing(null); return; }
    let value: unknown = editValue;
    if (column.type === 'number' || column.type === 'currency' || column.type === 'percentage' || column.type === 'progress') value = Number(editValue);
    if (column.type === 'boolean') value = editValue === 'true';
    if (column.validation) {
      const msg = column.validation(value as T[keyof T], row);
      if (msg) { window.alert(msg); return; }
    }
    await adapter.update(rowId(row), { [column.accessor]: value } as Partial<T>);
    setEditing(null);
    await fetchRows();
  }, [adapter, editValue, fetchRows, rowId]);

  const updateFilterCondition = (id: string, field: 'field' | 'operator' | 'value', value: string) => {
    if (!query.filters) return;
    const patch: Partial<FilterCondition> =
      field === 'operator' ? { operator: value as FilterOperator, value: '' } :
      field === 'field' ? { field: value, operator: 'contains', value: '' } :
      { value };
    setQueryWithHistory({ ...query, filters: updateConditionInGroup(cloneQuery(query).filters!, id, patch), page: 1 });
  };

  const addCondition = (nested = false) => {
    const condition = createCondition(columns[0]?.accessor);
    const existing = query.filters;
    if (nested) {
      const nestedGroup: FilterGroup = { id: `grp-${Date.now()}`, combinator: 'and', conditions: [condition] };
      const root: FilterGroup = existing ?? { id: 'root', combinator: 'and', conditions: [] };
      setQueryWithHistory({ ...query, filters: { ...root, groups: [...(root.groups ?? []), nestedGroup] }, page: 1 });
      return;
    }
    setQueryWithHistory({
      ...query,
      filters: existing
        ? { ...existing, conditions: [...existing.conditions, condition] }
        : { id: 'root', combinator: 'and', conditions: [condition] },
      page: 1,
    });
  };

  const removeCondition = (id: string) => {
    if (!query.filters) return;
    const updated = removeConditionFromGroup(cloneQuery(query).filters!, id);
    if (!updated.conditions.length && !updated.groups?.length) setQueryWithHistory({ ...query, filters: null, page: 1 });
    else setQueryWithHistory({ ...query, filters: updated, page: 1 });
  };

  const toggleSort = (field: string) => {
    const existing = query.sort.find((s) => s.field === field);
    const next: SortState[] = existing
      ? existing.direction === 'asc'
        ? query.sort.map((s) => s.field === field ? { ...s, direction: 'desc' as const } : s)
        : query.sort.filter((s) => s.field !== field)
      : [...query.sort, { field, direction: 'asc' as const }];
    setQueryWithHistory({ ...query, sort: next, page: 1 });
  };

  const toggleGroup = (field: string) => {
    const exists = query.grouping.includes(field);
    setQueryWithHistory({
      ...query,
      grouping: exists ? query.grouping.filter((g) => g !== field) : [...query.grouping, field],
      page: 1,
    });
  };

  const toggleColumn = (id: string) =>
    setQuery({ ...query, columns: query.columns.map((c) => c.id === id ? { ...c, visible: !c.visible } : c) });

  const pinColumn = (id: string, pinned: 'left' | 'right' | undefined) =>
    setQuery({ ...query, columns: query.columns.map((c) => c.id === id ? { ...c, pinned } : c) });

  const reorderColumn = (targetId: string) => {
    if (!draggedColumn || draggedColumn === targetId) return;
    const next = [...query.columns];
    const src = next.findIndex((c) => c.id === draggedColumn);
    const tgt = next.findIndex((c) => c.id === targetId);
    if (src < 0 || tgt < 0) return;
    const [moved] = next.splice(src, 1);
    next.splice(tgt, 0, moved);
    setQuery({ ...query, columns: next.map((c, order) => ({ ...c, order })) });
    setDraggedColumn(null);
  };

  const resizeColumn = (id: string, event: ReactMouseEvent) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = query.columns.find((c) => c.id === id)?.width ?? 160;
    const move = (e: MouseEvent) => {
      const width = Math.max(72, Math.min(480, startWidth + e.clientX - startX));
      setQuery({ ...query, columns: query.columns.map((c) => c.id === id ? { ...c, width } : c) });
    };
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const exportCsv = () => {
    const visible = query.columns.filter((c) => c.visible).sort((a, b) => a.order - b.order);
    const headers = visible.map((pref) => columns.find((col) => col.id === pref.id)?.header ?? pref.id);
    const csvRows = filteredRows.map((row) =>
      visible.map((pref) => {
        const col = columns.find((c) => c.id === pref.id);
        const v = col ? row[col.accessor] : '';
        return `"${String(v ?? '').replace(/"/g, '""')}"`;
      }).join(',')
    );
    const blob = new Blob([[headers.join(','), ...csvRows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const saveView = () => {
    const name = viewName.trim();
    if (!name) return;
    const next: SavedView[] = [...views, { id: `view-${Date.now()}`, name, query: cloneQuery(query), isFavorite: false }];
    setViews(next);
    saveSavedViews(viewsStorageKey, next);
    setViewName('');
    setViewModal(false);
  };

  const applyView = (view: SavedView) => setQueryWithHistory(cloneQuery(view.query));
  const resetQuery = () => { pushHistory(query); setQuery(cloneQuery(defaultQuery)); };
  const selectedRows = rows.filter((row) => selected.has(rowId(row)));

  // ── filter builder (recursive) ────────────────────────────────────────────

  const renderCondition = (condition: FilterCondition) => {
    const col = columns.find((c) => c.accessor === condition.field);
    const availableOps = operatorsForType(col?.type);
    return (
      <div className="grid-filter-condition" key={condition.id}>
        <select
          className="ui-select"
          aria-label="Filter field"
          value={condition.field}
          onChange={(event) => updateFilterCondition(condition.id, 'field', event.target.value)}
        >
          {columns.filter((c) => c.filterable !== false).map((c) => (
            <option key={c.id} value={c.accessor}>{c.header}</option>
          ))}
        </select>
        <select
          className="ui-select"
          aria-label="Filter operator"
          value={condition.operator}
          onChange={(event) => updateFilterCondition(condition.id, 'operator', event.target.value)}
        >
          {availableOps.map((op) => <option key={op.value} value={op.value}>{op.label}</option>)}
        </select>
        {!NO_VALUE_OPERATORS.has(condition.operator) && (
          col?.options?.length ? (
            <select
              className="ui-select"
              aria-label="Filter value"
              value={String(condition.value ?? '')}
              onChange={(event) => updateFilterCondition(condition.id, 'value', event.target.value)}
            >
              <option value="">Any</option>
              {col.options.map((opt) => <option key={String(opt.value)} value={String(opt.value)}>{opt.label}</option>)}
            </select>
          ) : (
            <Input
              name={`filter-val-${condition.id}`}
              aria-label="Filter value"
              value={String(condition.value ?? '')}
              onChange={(event) => updateFilterCondition(condition.id, 'value', event.target.value)}
              placeholder={col?.type === 'date' ? 'YYYY-MM-DD' : 'Value'}
            />
          )
        )}
        <button className="grid-icon-button" onClick={() => removeCondition(condition.id)} aria-label="Remove condition">
          <Icon name="x" size={14} />
        </button>
      </div>
    );
  };

  const renderFilterGroup = (group: FilterGroup, depth = 0) => (
    <div className={`grid-filter-group${depth > 0 ? ' grid-filter-group--nested' : ''}`} key={group.id}>
      <div className="grid-filter-group__header">
        <select
          className="ui-select grid-filter-combinator"
          aria-label="Group combinator"
          value={group.combinator}
          onChange={(event) => {
            if (!query.filters) return;
            const updateCombinator = (g: FilterGroup): FilterGroup =>
              g.id === group.id ? { ...g, combinator: event.target.value as 'and' | 'or' } : { ...g, groups: g.groups?.map(updateCombinator) };
            setQueryWithHistory({ ...query, filters: updateCombinator(query.filters) });
          }}
        >
          <option value="and">Match ALL conditions</option>
          <option value="or">Match ANY condition</option>
        </select>
        {depth > 0 && (
          <button className="grid-icon-button" aria-label="Remove group" onClick={() => {
            if (!query.filters) return;
            const removeGroup = (g: FilterGroup): FilterGroup => ({
              ...g,
              groups: g.groups?.filter((nested) => nested.id !== group.id).map(removeGroup),
            });
            const updated = removeGroup(query.filters);
            if (!updated.conditions.length && !updated.groups?.length) setQueryWithHistory({ ...query, filters: null });
            else setQueryWithHistory({ ...query, filters: updated });
          }}>
            <Icon name="x" size={14} />
          </button>
        )}
      </div>
      {group.conditions.map(renderCondition)}
      {(group.groups ?? []).map((nested) => renderFilterGroup(nested, depth + 1))}
    </div>
  );

  // ── row rendering ─────────────────────────────────────────────────────────

  const renderCell = (row: T, column: DataGridColumn<T>) => {
    const id = rowId(row);
    const isEditing = editing?.id === id && editing.field === column.id;
    if (isEditing && column.editable) {
      return (
        <InlineCellEditor
          label={`Edit ${column.header}`}
          value={editValue}
          type={column.type}
          options={column.options}
          onChange={setEditValue}
          onCommit={() => void commitEdit(row, column)}
          onCancel={() => setEditing(null)}
        />
      );
    }
    if (column.cell) return column.cell(row[column.accessor], row);
    return renderTypedCell(row[column.accessor], column.type);
  };

  const renderRow = (row: T, style?: CSSProperties) => {
    const id = rowId(row);
    return (
      <tr
        key={id}
        className={`grid-row${selected.has(id) ? ' grid-row--selected' : ''}`}
        style={style}
      >
        <td className="grid-select-cell">
          <input
            type="checkbox"
            aria-label={`Select row ${id}`}
            checked={selected.has(id)}
            onChange={(event) => setSelected((cur) => {
              const next = new Set(cur);
              if (event.target.checked) next.add(id);
              else next.delete(id);
              return next;
            })}
          />
        </td>
        {orderedVisibleColumns.map((column) => (
          <td
            key={column.id}
            style={{ width: query.columns.find((c) => c.id === column.id)?.width }}
            className={column.type === 'number' || column.type === 'currency' || column.type === 'percentage' ? 'grid-cell--align-right' : ''}
            onDoubleClick={() => {
              if (!column.editable || column.readOnly?.(row)) return;
              setEditing({ id, field: column.id });
              setEditValue(String(row[column.accessor] ?? ''));
            }}
          >
            {renderCell(row, column)}
          </td>
        ))}
      </tr>
    );
  };

  const renderGroupedRows = (): ReactNode => {
    if (!query.grouping.length) {
      return virtualizer.getVirtualItems().map((vRow) => {
        const row = pagedRows[vRow.index];
        if (!row) return null;
        return renderRow(row, { height: vRow.size, transform: `translateY(${vRow.start}px)` });
      });
    }

    const groups = new Map<string, T[]>();
    pagedRows.forEach((row) => {
      const key = query.grouping.map((field) => {
        const raw = row[field];
        const col = columns.find((c) => c.accessor === field);
        if ((col?.type === 'date' || col?.type === 'datetime') && typeof raw === 'string') {
          const date = new Date(raw);
          if (!Number.isNaN(date.getTime()))
            return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        }
        return String(raw ?? '(blank)');
      }).join(' / ');
      const bucket = groups.get(key) ?? [];
      bucket.push(row);
      groups.set(key, bucket);
    });

    return [...groups.entries()].flatMap(([key, groupRows]) => {
      const expanded = expandedGroups.has(key) || expandedGroups.has('__all__');
      const colSpan = orderedVisibleColumns.length + 1;
      const content: ReactNode[] = [
        <tr className="grid-group-row" key={`grp-${key}`}>
          <td colSpan={colSpan}>
            <button
              className="grid-group-toggle"
              onClick={() => setExpandedGroups((cur) => {
                const next = new Set(cur);
                next.delete('__all__');
                if (next.has(key)) next.delete(key); else next.add(key);
                return next;
              })}
              aria-expanded={expanded}
            >
              <Icon name={expanded ? 'chevron-down' : 'chevron-left'} size={14} />
              <strong>{key}</strong>
              <span className="grid-group-count">{groupRows.length} records</span>
              {orderedVisibleColumns.filter((col) => col.aggregate).map((col) => {
                const vals = groupRows.map((r) => Number(r[col.accessor])).filter(Number.isFinite);
                const v = col.aggregate === 'count' ? vals.length :
                  col.aggregate === 'average' ? (vals.length ? vals.reduce((s, x) => s + x, 0) / vals.length : 0) :
                  vals.reduce((s, x) => s + x, 0);
                return (
                  <span key={col.id} className="grid-group-agg">
                    {col.header}: {col.aggregate === 'average' ? v.toFixed(1) : v.toLocaleString()}
                  </span>
                );
              })}
            </button>
          </td>
        </tr>,
      ];
      if (expanded) groupRows.forEach((row) => content.push(renderRow(row)));
      return content;
    });
  };

  // ── Kanban view ────────────────────────────────────────────────────────────

  const kanbanField = kanbanGroupField
    ?? columns.find((c) => c.type === 'select' || c.type === 'enum' || c.type === 'status')?.accessor
    ?? columns[0]?.accessor ?? '';

  const renderKanban = () => {
    const titleCol = columns.find((c) => c.type === 'text') ?? columns[1] ?? columns[0];
    const subtitleCol = columns.find((c) => c.id !== titleCol?.id && (c.type === 'text' || c.type === 'email')) ?? columns[2];
    const buckets = [...new Set(pagedRows.map((row) => String(row[kanbanField] ?? 'Other')))];
    return (
      <div className="grid-kanban" role="list">
        {buckets.map((bucket) => {
          const cards = pagedRows.filter((row) => String(row[kanbanField] ?? 'Other') === bucket);
          return (
            <section className="grid-kanban__column" key={bucket} role="listitem" aria-label={bucket}>
              <h3 className="grid-kanban__lane-title">
                {bucket}
                <span className="grid-kanban__count">{cards.length}</span>
              </h3>
              <div className="grid-kanban__cards">
                {cards.slice(0, 50).map((row) => {
                  const id = rowId(row);
                  return (
                    <article
                      key={id}
                      className={`grid-kanban__card${selected.has(id) ? ' grid-kanban__card--selected' : ''}`}
                      onClick={() => setSelected((cur) => {
                        const next = new Set(cur);
                        if (next.has(id)) next.delete(id); else next.add(id);
                        return next;
                      })}
                      onDoubleClick={() => adapter.update && setEditing({ id, field: columns[0]?.id ?? '' })}
                    >
                      {titleCol && <strong className="grid-kanban__card-title">{String(row[titleCol.accessor] ?? id)}</strong>}
                      {subtitleCol && <span className="grid-kanban__card-sub">{String(row[subtitleCol.accessor] ?? '')}</span>}
                      {orderedVisibleColumns
                        .filter((c) => c.id !== titleCol?.id && c.id !== subtitleCol?.id && c.aggregate)
                        .slice(0, 3)
                        .map((c) => (
                          <div key={c.id} className="grid-kanban__card-meta">
                            <span>{c.header}</span>
                            <strong>{c.cell ? c.cell(row[c.accessor], row) : renderTypedCell(row[c.accessor], c.type)}</strong>
                          </div>
                        ))}
                    </article>
                  );
                })}
                {cards.length > 50 && <div className="grid-kanban__overflow">+{cards.length - 50} more</div>}
              </div>
            </section>
          );
        })}
      </div>
    );
  };

  // ── Form view ──────────────────────────────────────────────────────────────

  const renderFormView = () => {
    const row = pagedRows[formIndex];
    if (!row) return <div className="grid-form-empty">No records to display.</div>;
    return (
      <div className="grid-form-view">
        <div className="grid-form-view__nav">
          <Button size="sm" variant="ghost" disabled={formIndex <= 0} onClick={() => setFormIndex((i) => i - 1)}>‹ Previous</Button>
          <span>{formIndex + 1} / {pagedRows.length}</span>
          <Button size="sm" variant="ghost" disabled={formIndex >= pagedRows.length - 1} onClick={() => setFormIndex((i) => i + 1)}>Next ›</Button>
        </div>
        <div className="grid-form-view__fields">
          {orderedVisibleColumns.map((col) => (
            <div key={col.id} className="grid-form-view__field">
              <label className="grid-form-view__label">{col.header}</label>
              <div className="grid-form-view__value">
                {col.editable && adapter.update
                  ? editing?.id === rowId(row) && editing.field === col.id
                    ? <InlineCellEditor
                        label={col.header}
                        value={editValue}
                        type={col.type}
                        options={col.options}
                        onChange={setEditValue}
                        onCommit={() => void commitEdit(row, col)}
                        onCancel={() => setEditing(null)}
                      />
                    : <button
                        className="grid-form-view__edit-trigger"
                        onClick={() => { setEditing({ id: rowId(row), field: col.id }); setEditValue(String(row[col.accessor] ?? '')); }}
                        title="Click to edit"
                      >
                        {col.cell ? col.cell(row[col.accessor], row) : renderTypedCell(row[col.accessor], col.type)}
                      </button>
                  : col.cell ? col.cell(row[col.accessor], row) : renderTypedCell(row[col.accessor], col.type)
                }
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  // ── Pivot view ─────────────────────────────────────────────────────────────

  const renderPivotView = () => {
    const rowGroupCol = columns.find((c) => c.type === 'select' || c.type === 'enum') ?? columns[1];
    const colGroupCol = columns.find((c) => c.type === 'date' || c.type === 'datetime') ?? columns[2];
    const valueCol = columns.find((c) => c.aggregate === 'sum' || c.aggregate === 'count') ?? columns.find((c) => c.type === 'number' || c.type === 'currency');
    if (!rowGroupCol || !colGroupCol || !valueCol) {
      return <div className="grid-view-fallback">Configure at least one select, one date, and one numeric column for Pivot view.</div>;
    }
    const rowKeys = [...new Set(filteredRows.map((r) => String(r[rowGroupCol.accessor] ?? '')))].sort();
    const colKeys = [...new Set(filteredRows.map((r) => {
      const raw = r[colGroupCol.accessor];
      if (typeof raw === 'string') { const d = new Date(raw); if (!Number.isNaN(d.getTime())) return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
      return String(raw ?? '');
    }))].sort();
    const cell = (rk: string, ck: string) => {
      const matched = filteredRows.filter((r) => {
        const rVal = String(r[rowGroupCol.accessor] ?? '');
        const raw = r[colGroupCol.accessor];
        const cVal = typeof raw === 'string' ? (() => { const d = new Date(raw); return !Number.isNaN(d.getTime()) ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : String(raw); })() : String(raw ?? '');
        return rVal === rk && cVal === ck;
      });
      if (!matched.length) return '—';
      if (valueCol.aggregate === 'count') return matched.length;
      const vals = matched.map((r) => Number(r[valueCol.accessor])).filter(Number.isFinite);
      return vals.reduce((s, x) => s + x, 0).toLocaleString();
    };
    return (
      <div className="grid-pivot" role="region" aria-label="Pivot table">
        <table className="enterprise-table grid-pivot__table">
          <thead>
            <tr>
              <th>{rowGroupCol.header} \ {colGroupCol.header}</th>
              {colKeys.map((ck) => <th key={ck}>{ck}</th>)}
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {rowKeys.map((rk) => {
              const rowTotal = filteredRows.filter((r) => String(r[rowGroupCol.accessor] ?? '') === rk)
                .map((r) => Number(r[valueCol.accessor])).filter(Number.isFinite).reduce((s, x) => s + x, 0);
              return (
                <tr key={rk}>
                  <td><strong>{rk}</strong></td>
                  {colKeys.map((ck) => <td key={ck} className="grid-cell--number">{cell(rk, ck)}</td>)}
                  <td className="grid-cell--number"><strong>{valueCol.aggregate === 'count' ? filteredRows.filter((r) => String(r[rowGroupCol.accessor] ?? '') === rk).length : rowTotal.toLocaleString()}</strong></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td><strong>Total</strong></td>
              {colKeys.map((ck) => {
                const vals = filteredRows.map((r) => {
                  const raw = r[colGroupCol.accessor];
                  const cVal = typeof raw === 'string' ? (() => { const d = new Date(raw); return !Number.isNaN(d.getTime()) ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : String(raw); })() : String(raw ?? '');
                  return cVal === ck ? Number(r[valueCol.accessor]) : NaN;
                }).filter(Number.isFinite);
                return <td key={ck} className="grid-cell--number"><strong>{valueCol.aggregate === 'count' ? vals.length : vals.reduce((s, x) => s + x, 0).toLocaleString()}</strong></td>;
              })}
              <td className="grid-cell--number"><strong>{filteredRows.length}</strong></td>
            </tr>
          </tfoot>
        </table>
      </div>
    );
  };

  // ── Graph view (bar chart) ─────────────────────────────────────────────────

  const renderGraphView = () => {
    const groupCol = columns.find((c) => c.type === 'select' || c.type === 'enum') ?? columns[1];
    const valueCol = columns.find((c) => c.aggregate === 'sum' || c.type === 'number' || c.type === 'currency');
    if (!groupCol || !valueCol) return <div className="grid-view-fallback">Add a select/enum column and a numeric column for Graph view.</div>;
    const groups = new Map<string, number>();
    filteredRows.forEach((r) => {
      const key = String(r[groupCol.accessor] ?? 'Other');
      groups.set(key, (groups.get(key) ?? 0) + Number(r[valueCol.accessor] ?? 0));
    });
    const entries = [...groups.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20);
    const max = Math.max(...entries.map(([, v]) => v), 1);
    return (
      <div className="grid-graph" role="img" aria-label={`${valueCol.header} by ${groupCol.header}`}>
        <div className="grid-graph__title">{valueCol.header} by {groupCol.header}</div>
        <div className="grid-graph__bars">
          {entries.map(([key, val]) => (
            <div key={key} className="grid-graph__bar-row">
              <span className="grid-graph__bar-label">{key}</span>
              <div className="grid-graph__bar-track">
                <div className="grid-graph__bar-fill" style={{ width: `${(val / max) * 100}%` }} />
              </div>
              <span className="grid-graph__bar-value">{val.toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  // ── Activity view ──────────────────────────────────────────────────────────

  const renderActivityView = () => {
    const dateCol = columns.find((c) => c.type === 'date' || c.type === 'datetime');
    const titleCol = columns.find((c) => c.type === 'text') ?? columns[1];
    const sorted = [...filteredRows].sort((a, b) => {
      if (!dateCol) return 0;
      return new Date(String(b[dateCol.accessor] ?? 0)).getTime() - new Date(String(a[dateCol.accessor] ?? 0)).getTime();
    });
    return (
      <div className="grid-activity">
        {sorted.slice(0, 100).map((row) => {
          const id = rowId(row);
          return (
            <div key={id} className={`grid-activity__item${selected.has(id) ? ' grid-activity__item--selected' : ''}`}
              onClick={() => setSelected((cur) => { const next = new Set(cur); if (next.has(id)) next.delete(id); else next.add(id); return next; })}>
              <div className="grid-activity__dot" />
              <div className="grid-activity__body">
                {titleCol && <strong>{String(row[titleCol.accessor] ?? id)}</strong>}
                {dateCol && <time className="grid-activity__time">{String(row[dateCol.accessor] ?? '')}</time>}
                <div className="grid-activity__meta">
                  {orderedVisibleColumns.filter((c) => c.id !== titleCol?.id && c.id !== dateCol?.id).slice(0, 4).map((c) => (
                    <span key={c.id}><span className="grid-activity__meta-label">{c.header}:</span> {c.cell ? c.cell(row[c.accessor], row) : renderTypedCell(row[c.accessor], c.type)}</span>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
        {filteredRows.length > 100 && <div className="grid-activity__overflow">Showing 100 of {filteredRows.length} records</div>}
      </div>
    );
  };

  // ── Gantt view ─────────────────────────────────────────────────────────────

  const renderGanttView = () => {
    const dateCols = columns.filter((c) => c.type === 'date' || c.type === 'datetime');
    const startCol = dateCols[0];
    const endCol = dateCols[1] ?? dateCols[0];
    const titleCol = columns.find((c) => c.type === 'text') ?? columns[1];
    if (!startCol) return <div className="grid-view-fallback">Add at least one date column for Gantt view.</div>;

    const rows = filteredRows.slice(0, 60);
    const allDates = rows.flatMap((r) => [new Date(String(r[startCol.accessor] ?? '')), new Date(String(r[endCol.accessor] ?? ''))].filter((d) => !Number.isNaN(d.getTime())));
    if (!allDates.length) return <div className="grid-view-fallback">No valid dates found in data.</div>;
    const minDate = new Date(Math.min(...allDates.map((d) => d.getTime())));
    const maxDate = new Date(Math.max(...allDates.map((d) => d.getTime())));
    const totalDays = Math.max(1, (maxDate.getTime() - minDate.getTime()) / 86400000);

    const monthLabels: { label: string; left: number; width: number }[] = [];
    const cur = new Date(minDate.getFullYear(), minDate.getMonth(), 1);
    while (cur <= maxDate) {
      const left = (cur.getTime() - minDate.getTime()) / 86400000 / totalDays * 100;
      const nextMonth = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
      const width = (Math.min(nextMonth.getTime(), maxDate.getTime()) - cur.getTime()) / 86400000 / totalDays * 100;
      monthLabels.push({ label: cur.toLocaleString('default', { month: 'short', year: '2-digit' }), left, width });
      cur.setMonth(cur.getMonth() + 1);
    }

    return (
      <div className="grid-gantt" role="region" aria-label="Gantt chart">
        <div className="grid-gantt__timeline">
          {monthLabels.map(({ label, left, width }) => (
            <span key={label} className="grid-gantt__month" style={{ left: `${left}%`, width: `${width}%` }}>{label}</span>
          ))}
        </div>
        <div className="grid-gantt__rows">
          {rows.map((row) => {
            const id = rowId(row);
            const start = new Date(String(row[startCol.accessor] ?? ''));
            const end = endCol !== startCol ? new Date(String(row[endCol.accessor] ?? '')) : start;
            if (Number.isNaN(start.getTime())) return null;
            const left = (start.getTime() - minDate.getTime()) / 86400000 / totalDays * 100;
            const width = Math.max(0.5, ((!Number.isNaN(end.getTime()) ? end.getTime() : start.getTime()) - start.getTime()) / 86400000 / totalDays * 100);
            return (
              <div key={id} className="grid-gantt__row">
                <span className="grid-gantt__row-label">{titleCol ? String(row[titleCol.accessor] ?? id) : id}</span>
                <div className="grid-gantt__track">
                  <div
                    className="grid-gantt__bar"
                    style={{ left: `${left}%`, width: `${width}%` }}
                    title={`${start.toLocaleDateString()} – ${end.toLocaleDateString()}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // ── Calendar view ──────────────────────────────────────────────────────────

  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [formIndex, setFormIndex] = useState(0);

  const renderCalendarView = () => {
    const dateCol = columns.find((c) => c.type === 'date' || c.type === 'datetime');
    const titleCol = columns.find((c) => c.type === 'text') ?? columns[1];
    if (!dateCol) return <div className="grid-view-fallback">Add a date column to use Calendar view.</div>;

    const { year, month } = calMonth;
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (number | null)[] = [...Array<null>(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
    const monthStr = `${year}-${String(month + 1).padStart(2, '0')}`;

    const byDay = new Map<number, T[]>();
    filteredRows.forEach((row) => {
      const raw = String(row[dateCol.accessor] ?? '');
      if (raw.startsWith(monthStr)) {
        const day = new Date(raw).getDate();
        const bucket = byDay.get(day) ?? [];
        bucket.push(row);
        byDay.set(day, bucket);
      }
    });

    return (
      <div className="grid-calendar">
        <div className="grid-calendar__nav">
          <Button size="sm" variant="ghost" onClick={() => setCalMonth((m) => { const d = new Date(m.year, m.month - 1, 1); return { year: d.getFullYear(), month: d.getMonth() }; })}>‹</Button>
          <strong>{new Date(year, month, 1).toLocaleString('default', { month: 'long', year: 'numeric' })}</strong>
          <Button size="sm" variant="ghost" onClick={() => setCalMonth((m) => { const d = new Date(m.year, m.month + 1, 1); return { year: d.getFullYear(), month: d.getMonth() }; })}>›</Button>
        </div>
        <div className="grid-calendar__header">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <span key={d}>{d}</span>)}
        </div>
        <div className="grid-calendar__grid">
          {cells.map((day, i) => (
            <div key={i} className={`grid-calendar__cell${day ? '' : ' grid-calendar__cell--empty'}`}>
              {day && (
                <>
                  <span className="grid-calendar__day">{day}</span>
                  {(byDay.get(day) ?? []).slice(0, 3).map((row) => (
                    <div key={rowId(row)} className="grid-calendar__event">
                      {titleCol ? String(row[titleCol.accessor] ?? rowId(row)) : rowId(row)}
                    </div>
                  ))}
                  {(byDay.get(day)?.length ?? 0) > 3 && <div className="grid-calendar__more">+{(byDay.get(day)?.length ?? 0) - 3}</div>}
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  // ── alternate views dispatcher ────────────────────────────────────────────

  const renderAlternateView = () => {
    switch (query.view) {
      case 'kanban': return renderKanban();
      case 'form': return renderFormView();
      case 'pivot': return renderPivotView();
      case 'graph': return renderGraphView();
      case 'activity': return renderActivityView();
      case 'gantt': return renderGanttView();
      case 'calendar': return renderCalendarView();
      default:
        return (
          <div className="grid-view-fallback">
            <strong>{query.view} view</strong> is not yet available. Switch to List, Kanban, Calendar, Pivot, Graph, Activity, or Gantt.
          </div>
        );
    }
  };

  // ── JSX ───────────────────────────────────────────────────────────────────

  const visibleSort = query.sort[0];

  return (
    <section
      className={`enterprise-grid enterprise-grid--${query.density ?? 'standard'} enterprise-grid--${query.view ?? 'list'}`}
      aria-label={title}
    >
      {/* ── heading ── */}
      <header className="enterprise-grid__heading">
        <div>
          <span className="enterprise-grid__eyebrow">Enterprise view</span>
          <h2>{title}</h2>
        </div>
        <div className="enterprise-grid__heading-actions">
          {adapter.create && (
            <Button size="sm" icon={<Icon name="plus" size={15} />} onClick={() => setQuickCreate(true)}>New</Button>
          )}
          <select
            className="ui-select enterprise-grid__view-select"
            aria-label="Grid view"
            value={query.view ?? 'list'}
            onChange={(event) => setQuery({ ...query, view: event.target.value as GridQueryState['view'] })}
          >
            {(['list', 'kanban', 'form', 'calendar', 'pivot', 'graph', 'activity', 'gantt'] as const).map((v) => (
              <option key={v} value={v}>{v.charAt(0).toUpperCase() + v.slice(1)}</option>
            ))}
          </select>
          <Dropdown align="end" trigger={<Button size="sm" variant="ghost" icon={<Icon name="settings" size={14} />}>Density</Button>}>
            <div className="grid-menu">
              {(['compact', 'standard', 'comfortable'] as const).map((density) => (
                <button className="menu-item" key={density} onClick={() => setQuery({ ...query, density })}>
                  {density.charAt(0).toUpperCase() + density.slice(1)}
                  {query.density === density && <Icon name="check" size={14} className="menu-item__check" />}
                </button>
              ))}
            </div>
          </Dropdown>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              if (!fullscreen) { void document.documentElement.requestFullscreen?.(); setFullscreen(true); }
              else { void document.exitFullscreen?.(); setFullscreen(false); }
            }}
          >
            {fullscreen ? 'Exit full screen' : 'Full screen'}
          </Button>
          {selected.size > 0 && (
            <Dropdown align="end" trigger={<Button size="sm" icon={<Icon name="dots" size={15} />}>Bulk actions ({selected.size})</Button>}>
              <div className="grid-menu">
                {(props.rowActions ?? []).map((action) => (
                  <button className="menu-item" key={action.id}
                    onClick={() => { props.onBulkAction?.(action.id, selectedRows); }}>
                    {action.label}
                  </button>
                ))}
                {adapter.duplicate && (
                  <button className="menu-item" onClick={async () => {
                    for (const row of selectedRows) await adapter.duplicate?.(rowId(row));
                    await fetchRows();
                  }}>Duplicate selected</button>
                )}
                {adapter.archive && (
                  <button className="menu-item" onClick={async () => {
                    await adapter.archive?.(selectedRows.map((r) => rowId(r)));
                    await fetchRows();
                  }}>Archive selected</button>
                )}
                {adapter.restore && (
                  <button className="menu-item" onClick={async () => {
                    await adapter.restore?.(selectedRows.map((r) => rowId(r)));
                    await fetchRows();
                  }}>Restore selected</button>
                )}
                {adapter.delete && (
                  <button className="menu-item" onClick={async () => {
                    if (!window.confirm(`Delete ${selected.size} record(s)?`)) return;
                    for (const row of selectedRows) await adapter.delete?.(rowId(row));
                    setSelected(new Set());
                    await fetchRows();
                  }}>Delete selected</button>
                )}
              </div>
            </Dropdown>
          )}
          <Button size="sm" variant="secondary" icon={<Icon name="plus" size={15} />} onClick={() => setViewModal(true)}>Save view</Button>
          {queryHistory.length > 0 && (
            <Button size="sm" variant="ghost" title="Undo (Ctrl+Z)" onClick={() => {
              const prev = queryHistory[queryHistory.length - 1];
              setQueryFuture((f) => [cloneQuery(query), ...f]);
              setQueryHistory((h) => h.slice(0, -1));
              setQuery(prev);
            }}><Icon name="chevron-left" size={14} /></Button>
          )}
        </div>
      </header>

      {/* ── toolbar ── */}
      <div className="enterprise-grid__toolbar">
        <label className="grid-unified-search">
          <Icon name="search" size={16} />
          <input
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder="Search records…"
            aria-label="Search records"
            list="grid-search-datalist"
          />
          <datalist id="grid-search-datalist">
            {rows.slice(0, 10).map((row) => <option key={rowId(row)} value={String(row['name'] ?? row['id'] ?? '')} />)}
          </datalist>
          {searchDraft && (
            <button onClick={() => setSearchDraft('')} aria-label="Clear search">
              <Icon name="x" size={13} />
            </button>
          )}
        </label>
        <div className="enterprise-grid__menus">
          <Dropdown align="start" trigger={<Button size="sm" variant="ghost" icon={<Icon name="search" size={14} />}>Fields</Button>}>
            <div className="grid-menu">
              <div className="menu-heading">Search in fields</div>
              {columns.map((col) => (
                <button key={col.id} className="menu-item" onClick={() => setQuery({
                  ...query,
                  searchFields: query.searchFields.includes(col.accessor)
                    ? query.searchFields.filter((f) => f !== col.accessor)
                    : [...query.searchFields, col.accessor],
                  page: 1,
                })}>
                  <span>{col.header}</span>
                  {query.searchFields.includes(col.accessor) && <Icon name="check" size={15} className="menu-item__check" />}
                </button>
              ))}
            </div>
          </Dropdown>
          <Dropdown align="start" trigger={
            <Button size="sm" variant="secondary" icon={<Icon name="search" size={14} />}>
              Filters{query.filters ? ' ✦' : ''}
            </Button>
          }>
            <div className="grid-menu">
              <div className="menu-heading">Predefined filters</div>
              {predefinedFilters.map((pf) => (
                <button key={pf.id} className="menu-item" onClick={() => setQueryWithHistory({ ...query, filters: pf.group, page: 1 })}>{pf.label}</button>
              ))}
              <div className="menu-heading">Custom filter</div>
              <button className="menu-item" onClick={() => addCondition(false)}><Icon name="plus" size={14} /> Add condition</button>
              {query.filters && (
                <button className="menu-item" onClick={() => setQueryWithHistory({ ...query, filters: null, page: 1 })}>
                  <Icon name="x" size={14} /> Clear all filters
                </button>
              )}
            </div>
          </Dropdown>
          <Dropdown align="start" trigger={
            <Button size="sm" variant="secondary" icon={<Icon name="layers" size={14} />}>
              Group By{query.grouping.length ? ` (${query.grouping.length})` : ''}
            </Button>
          }>
            <div className="grid-menu">
              <div className="menu-heading">Group records by</div>
              {columns.filter((c) => c.filterable !== false).map((col) => (
                <button key={col.id} className="menu-item" onClick={() => toggleGroup(col.accessor)}>
                  <span>{col.header}</span>
                  {query.grouping.includes(col.accessor) && <Icon name="check" size={15} className="menu-item__check" />}
                </button>
              ))}
              {query.grouping.length > 0 && (
                <button className="menu-item" onClick={() => setQueryWithHistory({ ...query, grouping: [], page: 1 })}>
                  <Icon name="x" size={14} /> Clear grouping
                </button>
              )}
            </div>
          </Dropdown>
          <Dropdown align="start" trigger={<Button size="sm" variant="secondary" icon={<Icon name="sparkles" size={14} />}>Favorites</Button>}>
            <div className="grid-menu">
              <div className="menu-heading">Saved views</div>
              {views.length === 0 && <span className="menu-item">No saved views yet</span>}
              {views.map((view) => (
                <div className="grid-saved-view" key={view.id}>
                  <button className="menu-item" onClick={() => applyView(view)}>
                    <span>{view.name}</span>
                    {view.isFavorite && <Icon name="sparkles" size={13} className="menu-item__check" />}
                  </button>
                  <button className="grid-saved-view__action" aria-label={`Favorite ${view.name}`} onClick={() => {
                    const next = views.map((v) => v.id === view.id ? { ...v, isFavorite: !v.isFavorite } : v);
                    setViews(next); saveSavedViews(viewsStorageKey, next);
                  }}><Icon name="sparkles" size={13} /></button>
                  <button className="grid-saved-view__action" aria-label={`Delete ${view.name}`} onClick={() => {
                    const next = views.filter((v) => v.id !== view.id);
                    setViews(next); saveSavedViews(viewsStorageKey, next);
                  }}><Icon name="x" size={13} /></button>
                </div>
              ))}
            </div>
          </Dropdown>
          <Button size="sm" variant="ghost" icon={<Icon name="chart" size={14} />} onClick={exportCsv}>Export</Button>
          {adapter.create && (
            <label className="grid-import-button">
              Import CSV
              <input type="file" accept=".csv,text/csv" onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const text = await file.text();
                const [headerLine, ...lines] = text.split(/\r?\n/).filter(Boolean);
                const headers = headerLine.split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
                for (const line of lines) {
                  const vals = line.match(/("(?:""|[^"])*"|[^,]+)/g)?.map((v) => v.replace(/^"|"$/g, '').replace(/""/g, '"')) ?? [];
                  const mapped = Object.fromEntries(headers.map((h, i) => [h, vals[i] ?? ''])) as Partial<T>;
                  await adapter.create?.(mapped);
                }
                await fetchRows();
                event.target.value = '';
              }} />
            </label>
          )}
          <Dropdown align="end" trigger={<Button size="sm" variant="ghost" icon={<Icon name="settings" size={14} />}>Columns</Button>}>
            <div className="grid-menu">
              <div className="menu-heading">Visible columns</div>
              {columns.map((col) => {
                const pref = query.columns.find((c) => c.id === col.id);
                return (
                  <button key={col.id} className="menu-item" onClick={() => toggleColumn(col.id)}>
                    <span>{col.header}</span>
                    {pref?.visible && <Icon name="check" size={15} className="menu-item__check" />}
                  </button>
                );
              })}
              <div className="menu-heading">Reset</div>
              <button className="menu-item" onClick={() => setQuery({ ...query, columns: defaultQuery.columns })}>Reset columns</button>
            </div>
          </Dropdown>
        </div>
      </div>

      {/* ── active query chips ── */}
      {(query.filters || visibleSort || query.grouping.length > 0 || query.search) && (
        <div className="grid-chips" aria-label="Active query chips">
          {query.search && (
            <button className="grid-chip" onClick={() => { setSearchDraft(''); setQuery({ ...query, search: '', page: 1 }); }}>
              Search: {query.search} <Icon name="x" size={12} />
            </button>
          )}
          {query.filters && (
            <button className="grid-chip" onClick={() => setQueryWithHistory({ ...query, filters: null, page: 1 })}>
              Filters active <Icon name="x" size={12} />
            </button>
          )}
          {visibleSort && (
            <button className="grid-chip" onClick={() => setQueryWithHistory({ ...query, sort: [], page: 1 })}>
              Sort: {columns.find((c) => c.accessor === visibleSort.field)?.header ?? visibleSort.field} {visibleSort.direction === 'asc' ? '↑' : '↓'} <Icon name="x" size={12} />
            </button>
          )}
          {query.grouping.map((field) => (
            <button className="grid-chip" key={field} onClick={() => toggleGroup(field)}>
              Group: {columns.find((c) => c.accessor === field)?.header ?? field} <Icon name="x" size={12} />
            </button>
          ))}
          <button className="grid-reset" onClick={resetQuery}>Reset all</button>
        </div>
      )}

      {/* ── filter builder ── */}
      {query.filters && (
        <div className="grid-filter-builder" aria-label="Filter builder">
          <div className="grid-filter-builder__inner">
            {renderFilterGroup(query.filters)}
            <div className="grid-filter-builder__actions">
              <Button size="sm" variant="ghost" icon={<Icon name="plus" size={14} />} onClick={() => addCondition(false)}>Add condition</Button>
              <Button size="sm" variant="ghost" onClick={() => addCondition(true)}>Add group</Button>
            </div>
          </div>
        </div>
      )}

      {/* ── main content ── */}
      <div
        className="grid-table-shell"
        ref={scrollRef}
        role="region"
        aria-label={`${title} records`}
        tabIndex={0}
      >
        {loading && <div className="grid-loading" role="status" aria-live="polite">Loading records…</div>}
        {error && (
          <div className="grid-error" role="alert">
            {error}
            <Button size="sm" variant="ghost" onClick={() => void fetchRows()}>Retry</Button>
          </div>
        )}
        {!loading && !error && filteredRows.length === 0 && (
          <div className="grid-empty">
            <Icon name="search" size={32} />
            <p>No records match your current view.</p>
            {(query.search || query.filters) && (
              <Button size="sm" variant="secondary" onClick={resetQuery}>Clear filters</Button>
            )}
          </div>
        )}

        {/* alternate views */}
        {!loading && !error && filteredRows.length > 0 && (query.view ?? 'list') !== 'list' && (
          <div className={`grid-alternate-view grid-alternate-view--${query.view}`}>
            {renderAlternateView()}
          </div>
        )}

        {/* list view */}
        {!loading && !error && filteredRows.length > 0 && (query.view ?? 'list') === 'list' && (
          <table className="enterprise-table" role="grid" aria-label={title} aria-rowcount={filteredRows.length}>
            <thead>
              <tr>
                <th className="grid-select-header">
                  <input
                    type="checkbox"
                    aria-label="Select all on this page"
                    checked={pagedRows.length > 0 && pagedRows.every((row) => selected.has(rowId(row)))}
                    ref={(el) => { if (el) el.indeterminate = selected.size > 0 && !pagedRows.every((r) => selected.has(rowId(r))); }}
                    onChange={(event) => setSelected((cur) => {
                      const next = new Set(cur);
                      pagedRows.forEach((row) => event.target.checked ? next.add(rowId(row)) : next.delete(rowId(row)));
                      return next;
                    })}
                  />
                </th>
                {orderedVisibleColumns.map((col) => {
                  const pref = query.columns.find((c) => c.id === col.id);
                  const sort = query.sort.find((s) => s.field === col.accessor);
                  return (
                    <th
                      key={col.id}
                      style={{ width: pref?.width, minWidth: pref?.width }}
                      draggable
                      onDragStart={(event: DragEvent<HTMLTableCellElement>) => {
                        setDraggedColumn(col.id);
                        event.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={() => reorderColumn(col.id)}
                    >
                      <button
                        className="grid-column-header"
                        onClick={() => toggleSort(col.accessor)}
                        aria-sort={sort ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
                      >
                        <span>{col.header}</span>
                        {sort && <span aria-hidden="true">{sort.direction === 'asc' ? '↑' : '↓'}</span>}
                        {!sort && query.sort.length > 0 && query.sort.findIndex((s) => s.field === col.accessor) > 0 && (
                          <span aria-hidden="true" className="grid-sort-secondary">{query.sort.findIndex((s) => s.field === col.accessor) + 1}</span>
                        )}
                      </button>
                      <Dropdown align="end" trigger={
                        <button className="grid-column-menu" aria-label={`Options for ${col.header}`}>
                          <Icon name="dots" size={13} />
                        </button>
                      }>
                        <button className="menu-item" onClick={() => pinColumn(col.id, 'left')}>Pin left</button>
                        <button className="menu-item" onClick={() => pinColumn(col.id, 'right')}>Pin right</button>
                        <button className="menu-item" onClick={() => pinColumn(col.id, undefined)}>Unpin</button>
                        <button className="menu-item" onClick={() => toggleSort(col.accessor)}>Sort {sort?.direction === 'asc' ? 'descending' : 'ascending'}</button>
                        <button className="menu-item" onClick={() => toggleGroup(col.accessor)}>
                          {query.grouping.includes(col.accessor) ? 'Remove grouping' : 'Group by this'}
                        </button>
                        <button className="menu-item" onClick={() => toggleColumn(col.id)}>Hide column</button>
                      </Dropdown>
                      <span className="grid-column-resizer" onMouseDown={(event) => resizeColumn(col.id, event)} aria-hidden="true" />
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody style={{ height: query.grouping.length ? 'auto' : virtualizer.getTotalSize() }}>
              {renderGroupedRows()}
            </tbody>
            <tfoot>
              <tr>
                <td />
                {orderedVisibleColumns.map((col) => (
                  <td key={col.id} className={col.type === 'number' || col.type === 'currency' || col.type === 'percentage' ? 'grid-cell--align-right' : ''}>
                    {col.footer
                      ? col.footer(pagedRows)
                      : col.aggregate
                        ? (() => {
                            const vals = pagedRows.map((r) => Number(r[col.accessor])).filter(Number.isFinite);
                            if (col.aggregate === 'count') return <span title="Count">{vals.length}</span>;
                            if (col.aggregate === 'average') return <span title="Avg">{vals.length ? (vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(1) : '0'}</span>;
                            return <span title="Sum">{vals.reduce((s, v) => s + v, 0).toLocaleString()}</span>;
                          })()
                        : ''}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {/* ── footer ── */}
      <footer className="enterprise-grid__footer">
        <div className="grid-footer-summary">
          <span>{filteredRows.length.toLocaleString()} records{total !== filteredRows.length ? ` (${total.toLocaleString()} total)` : ''}</span>
          {selected.size > 0 && (
            <>
              <span>{selected.size} selected</span>
              <button className="grid-reset" onClick={() => setSelected(new Set(filteredRows.map((r) => rowId(r))))}>Select all matching</button>
              <button className="grid-reset" onClick={() => setSelected(new Set())}>Clear selection</button>
            </>
          )}
        </div>
        <div className="grid-pagination">
          <select
            className="ui-select"
            aria-label="Rows per page"
            value={String(query.pageSize)}
            style={{ width: 110 }}
            onChange={(event) => setQueryWithHistory({ ...query, pageSize: Number(event.target.value), page: 1 })}
          >
            {[10, 25, 50, 100, 250].map((n) => <option key={n} value={String(n)}>{n} / page</option>)}
          </select>
          <Button size="sm" variant="ghost" disabled={query.page <= 1} onClick={() => setQuery({ ...query, page: query.page - 1 })} aria-label="Previous page">‹</Button>
          <span>Page {query.page} of {totalPages}</span>
          <Button size="sm" variant="ghost" disabled={query.page >= totalPages} onClick={() => setQuery({ ...query, page: query.page + 1 })} aria-label="Next page">›</Button>
        </div>
      </footer>

      {/* ── save view modal ── */}
      <Modal open={viewModal} onClose={() => setViewModal(false)} title="Save current view">
        <div className="grid-save-view">
          <Input
            label="View name"
            value={viewName}
            onChange={(event: ChangeEvent<HTMLInputElement>) => setViewName(event.target.value)}
            placeholder="e.g. Active opportunities"
          />
          <div className="grid-save-view__actions">
            <Button size="sm" variant="ghost" onClick={() => setViewModal(false)}>Cancel</Button>
            <Button size="sm" variant="primary" onClick={saveView}>Save view</Button>
          </div>
        </div>
      </Modal>

      {/* ── quick create modal ── */}
      <Modal open={quickCreate} onClose={() => setQuickCreate(false)} title={`Create ${title.toLowerCase()}`}>
        <div className="grid-save-view">
          {columns.filter((col) => col.editable).map((col) => (
            (col.type === 'select' || col.type === 'enum') && col.options?.length ? (
              <label key={col.id} className="ui-field">
                <span className="ui-field__label">{col.header}</span>
                <select
                  className="ui-select"
                  value={String(newRow[col.accessor] ?? '')}
                  onChange={(event) => setNewRow((cur) => ({ ...cur, [col.accessor]: event.target.value }))}
                >
                  <option value="">Select…</option>
                  {col.options.map((opt) => <option key={String(opt.value)} value={String(opt.value)}>{opt.label}</option>)}
                </select>
              </label>
            ) : col.type === 'boolean' ? (
              <label key={col.id} className="ui-field">
                <span className="ui-field__label">{col.header}</span>
                <select
                  className="ui-select"
                  value={String(newRow[col.accessor] ?? 'false')}
                  onChange={(event) => setNewRow((cur) => ({ ...cur, [col.accessor]: event.target.value === 'true' }))}
                >
                  <option value="true">Yes</option>
                  <option value="false">No</option>
                </select>
              </label>
            ) : (
              <Input
                key={col.id}
                name={`new-${col.id}`}
                label={col.header}
                type={col.type === 'number' || col.type === 'currency' || col.type === 'percentage' ? 'number' : col.type === 'date' ? 'date' : 'text'}
                value={String(newRow[col.accessor] ?? '')}
                onChange={(event) => setNewRow((cur) => ({ ...cur, [col.accessor]: event.target.value }))}
              />
            )
          ))}
          <div className="grid-save-view__actions">
            <Button size="sm" variant="ghost" onClick={() => { setQuickCreate(false); setNewRow({}); }}>Cancel</Button>
            <Button size="sm" variant="primary" onClick={async () => {
              if (adapter.create) {
                await adapter.create(newRow);
                setNewRow({});
                setQuickCreate(false);
                await fetchRows();
              }
            }}>Create</Button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
