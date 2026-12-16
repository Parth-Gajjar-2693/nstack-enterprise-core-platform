import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  getCoreRowModel,
  legacyCreateColumnHelper,
  useLegacyTable,
  type LegacyColumnDef as ColumnDef,
} from '@tanstack/react-table/legacy';
import { Button, Dropdown, Icon, Input, Modal, Select } from '@nstack/ui';
import { applyQuery } from './query-engine';
import { cloneQuery, loadSavedViews, saveSavedViews } from './preferences';
import type {
  DataGridAdapter,
  DataGridColumn,
  FilterCondition,
  FilterGroup,
  FilterOperator,
  GridQueryState,
  SavedView,
  SortState,
} from './types';

const operators: readonly { value: FilterOperator; label: string }[] = [
  { value: 'contains', label: 'contains' },
  { value: 'not_contains', label: 'does not contain' },
  { value: 'equals', label: 'is equal to' },
  { value: 'not_equals', label: 'is not equal to' },
  { value: 'starts_with', label: 'starts with' },
  { value: 'gt', label: 'greater than' },
  { value: 'gte', label: 'at least' },
  { value: 'lt', label: 'less than' },
  { value: 'lte', label: 'at most' },
  { value: 'is_empty', label: 'is empty' },
  { value: 'is_not_empty', label: 'is not empty' },
];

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
}

function createCondition(field = ''): FilterCondition {
  return {
    id: `condition-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    field,
    operator: 'contains',
    value: '',
  };
}

export function DataGrid<T extends Record<string, unknown>>(props: DataGridProps<T>) {
  const { title, columns, adapter, predefinedFilters = [], viewsStorageKey, controlledQuery, onQueryChange } = props;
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
  }), [columns]);
  const [uncontrolledQuery, setUncontrolledQuery] = useState<GridQueryState>(defaultQuery);
  const query = controlledQuery ?? uncontrolledQuery;
  const setQuery = (next: GridQueryState) => {
    if (!controlledQuery) setUncontrolledQuery(next);
    onQueryChange?.(next);
  };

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
  const searchTimer = useRef<number | undefined>(undefined);
  const [searchDraft, setSearchDraft] = useState(query.search);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSearchDraft(query.search);
  }, [query.search]);

  const fetchRows = async () => {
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
  };

  useEffect(() => {
    window.clearTimeout(searchTimer.current);
    searchTimer.current = window.setTimeout(() => {
      if (searchDraft !== query.search) setQuery({ ...query, search: searchDraft, page: 1 });
    }, 300);
    return () => window.clearTimeout(searchTimer.current);
  }, [searchDraft]);

  useEffect(() => {
    void fetchRows();
  }, [query.search, query.filters, query.sort, query.page, query.pageSize]);

  const filteredRows = useMemo(() => applyQuery(rows as T[] & Record<string, unknown>[], query), [rows, query]);
  const pagedRows = useMemo(() => {
    const start = (query.page - 1) * query.pageSize;
    return filteredRows.slice(start, start + query.pageSize);
  }, [filteredRows, query.page, query.pageSize]);

  const columnHelper = legacyCreateColumnHelper<T>();
  const tanstackColumns = useMemo(() => columns.map((column) =>
    columnHelper.accessor(column.accessor, {
      id: column.id,
      header: column.header,
      size: query.columns.find((item) => item.id === column.id)?.width ?? column.width ?? 160,
      enableSorting: column.sortable !== false,
      enableColumnFilter: column.filterable !== false,
      cell: ({ getValue, row }) => {
        const value = getValue();
        if (editing?.id === String(row.original.id) && editing.field === column.id) {
          return (
            <input
              className="grid-inline-input"
              aria-label={`Edit ${column.header}`}
              autoFocus
              value={editValue}
              onChange={(event) => setEditValue(event.target.value)}
              onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
                if (event.key === 'Escape') setEditing(null);
                if (event.key === 'Enter') void commitEdit(row.original, column);
              }}
              onBlur={() => void commitEdit(row.original, column)}
            />
          );
        }
        if (column.cell) return column.cell(value as T[keyof T], row.original);
        return <span>{value == null ? '' : String(value)}</span>;
      },
    }) as ColumnDef<T>
  ), [columns, editing, editValue, query.columns]);

  const table = useLegacyTable<T>({
    data: pagedRows as T[],
    columns: tanstackColumns,
    getCoreRowModel: getCoreRowModel(),
    state: {
      sorting: query.sort.map((sort) => ({ id: sort.field, desc: sort.direction === 'desc' })),
      columnVisibility: Object.fromEntries(query.columns.map((column) => [column.id, column.visible])),
      columnSizing: Object.fromEntries(query.columns.map((column) => [column.id, column.width])),
      columnPinning: {
        left: query.columns.filter((column) => column.pinned === 'left').map((column) => column.id),
        right: query.columns.filter((column) => column.pinned === 'right').map((column) => column.id),
      },
    },
  });

  const virtualizer = useVirtualizer({
    count: table.getRowModel().rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 44,
    overscan: 8,
  });

  const commitEdit = async (row: T, column: DataGridColumn<T>) => {
    if (!column.editable || !adapter.update) {
      setEditing(null);
      return;
    }
    let value: unknown = editValue;
    if (column.type === 'number') value = Number(editValue);
    if (column.type === 'boolean') value = editValue === 'true';
    await adapter.update(String(row.id), { [column.accessor]: value } as Partial<T>);
    setEditing(null);
    await fetchRows();
  };

  const updateFilterCondition = (field: 'field' | 'operator' | 'value', value: string, condition: FilterCondition) => {
    const filters = query.filters ? cloneQuery(query).filters : null;
    if (!filters) return;
    const target = filters.conditions.find((item) => item.id === condition.id);
    if (target) {
      if (field === 'operator') target.operator = value as FilterOperator;
      else if (field === 'field') target.field = value;
      else target.value = value;
      setQuery({ ...query, filters, page: 1 });
    }
  };

  const addCondition = (nested = false) => {
    const condition = createCondition(columns[0]?.accessor);
    const existing = query.filters;
    if (nested) {
      const nestedGroup: FilterGroup = { id: `group-${Date.now()}`, combinator: 'and', conditions: [condition] };
      const root: FilterGroup = existing ?? { id: 'root', combinator: 'and', conditions: [] };
      setQuery({ ...query, filters: { ...root, groups: [...(root.groups ?? []), nestedGroup] }, page: 1 });
      return;
    }
    setQuery({
      ...query,
      filters: existing
        ? { ...existing, conditions: [...existing.conditions, condition] }
        : { id: 'root', combinator: 'and', conditions: [condition] },
      page: 1,
    });
  };

  const removeCondition = (id: string) => {
    if (!query.filters) return;
    const filters = cloneQuery(query).filters;
    if (!filters) return;
    filters.conditions = filters.conditions.filter((condition) => condition.id !== id);
    if (!filters.conditions.length && !filters.groups?.length) setQuery({ ...query, filters: null, page: 1 });
    else setQuery({ ...query, filters, page: 1 });
  };

  const toggleSort = (field: string) => {
    const existing = query.sort.find((sort) => sort.field === field);
    const next: SortState[] = existing
      ? existing.direction === 'asc'
        ? [{ field, direction: 'desc' }]
        : []
      : [{ field, direction: 'asc' }];
    setQuery({ ...query, sort: next, page: 1 });
  };

  const toggleGroup = (field: string) => {
    const exists = query.grouping.includes(field);
    setQuery({
      ...query,
      grouping: exists ? query.grouping.filter((item) => item !== field) : [...query.grouping, field],
      page: 1,
    });
  };

  const toggleColumn = (id: string) => {
    setQuery({
      ...query,
      columns: query.columns.map((column) => column.id === id ? { ...column, visible: !column.visible } : column),
    });
  };

  const pinColumn = (id: string, pinned: 'left' | 'right' | undefined) => {
    setQuery({
      ...query,
      columns: query.columns.map((column) => column.id === id ? { ...column, pinned } : column),
    });
  };

  const reorderColumn = (targetId: string) => {
    if (!draggedColumn || draggedColumn === targetId) return;
    const next = [...query.columns];
    const source = next.findIndex((column) => column.id === draggedColumn);
    const target = next.findIndex((column) => column.id === targetId);
    if (source < 0 || target < 0) return;
    const [moved] = next.splice(source, 1);
    next.splice(target, 0, moved);
    setQuery({ ...query, columns: next.map((column, order) => ({ ...column, order })) });
    setDraggedColumn(null);
  };

  const resizeColumn = (id: string, event: ReactMouseEvent) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = query.columns.find((column) => column.id === id)?.width ?? 160;
    const move = (moveEvent: MouseEvent) => {
      const width = Math.max(90, Math.min(420, startWidth + moveEvent.clientX - startX));
      setQuery({
        ...query,
        columns: query.columns.map((column) => column.id === id ? { ...column, width } : column),
      });
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const exportCsv = () => {
    const visible = query.columns.filter((column) => column.visible).sort((a, b) => a.order - b.order);
    const headers = visible.map((preference) => columns.find((column) => column.id === preference.id)?.header ?? preference.id);
    const csvRows = filteredRows.map((row) =>
      visible.map((preference) => {
        const column = columns.find((item) => item.id === preference.id);
        const value = column ? row[column.accessor] : '';
        return `"${String(value ?? '').replace(/"/g, '""')}"`;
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
    const next = [...views, { id: `view-${Date.now()}`, name, query: cloneQuery(query), isFavorite: false }];
    setViews(next);
    saveSavedViews(viewsStorageKey, next);
    setViewName('');
    setViewModal(false);
  };

  const applyView = (view: SavedView) => setQuery(cloneQuery(view.query));

  const resetQuery = () => setQuery(cloneQuery(defaultQuery));

  const rowId = (row: T) => String(row.id ?? '');
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / query.pageSize));
  const orderedVisibleColumns = query.columns
    .filter((preference) => preference.visible)
    .sort((a, b) => {
      const pinnedRank = (value: (typeof query.columns)[number]) => value.pinned === 'left' ? 0 : value.pinned === 'right' ? 2 : 1;
      return pinnedRank(a) - pinnedRank(b) || a.order - b.order;
    })
    .map((preference) => columns.find((column) => column.id === preference.id))
    .filter((column): column is DataGridColumn<T> => Boolean(column));

  const renderGroupedRows = () => {
    if (!query.grouping.length) {
      return virtualizer.getVirtualItems().map((virtualRow) => {
        const row = pagedRows[virtualRow.index];
        if (!row) return null;
        return (
          <tr
            key={rowId(row)}
            className={selected.has(rowId(row)) ? 'grid-row grid-row--selected' : 'grid-row'}
            style={{ height: virtualRow.size, transform: `translateY(${virtualRow.start}px)` }}
          >
            <td className="grid-select-cell">
              <input
                type="checkbox"
                aria-label={`Select row ${rowId(row)}`}
                checked={selected.has(rowId(row))}
                onChange={(event) => setSelected((current) => {
                  const next = new Set(current);
                  if (event.target.checked) next.add(rowId(row));
                  else next.delete(rowId(row));
                  return next;
                })}
              />
            </td>
            {orderedVisibleColumns.map((column) => (
              <td
                key={column.id}
                style={{ width: query.columns.find((item) => item.id === column.id)?.width }}
                onDoubleClick={() => {
                  if (!column.editable) return;
                  setEditing({ id: rowId(row), field: column.id });
                  setEditValue(String(row[column.accessor] ?? ''));
                }}
              >
                {editing?.id === rowId(row) && editing.field === column.id
                  ? <input
                      className="grid-inline-input"
                      aria-label={`Edit ${column.header}`}
                      autoFocus
                      value={editValue}
                      onChange={(event) => setEditValue(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') setEditing(null);
                        if (event.key === 'Enter') void commitEdit(row, column);
                      }}
                      onBlur={() => void commitEdit(row, column)}
                    />
                  : column.cell
                    ? column.cell(row[column.accessor], row)
                    : String(row[column.accessor] ?? '')}
              </td>
            ))}
          </tr>
        );
      });
    }

    const groups = new Map<string, T[]>();
    pagedRows.forEach((row) => {
      const key = query.grouping.map((field) => String(row[field] ?? '(blank)')).join(' / ');
      const bucket = groups.get(key) ?? [];
      bucket.push(row);
      groups.set(key, bucket);
    });

    return [...groups.entries()].flatMap(([key, groupRows]) => {
      const expanded = expandedGroups.has(key) || expandedGroups.has('__all__');
      const content: ReactNode[] = [
        <tr className="grid-group-row" key={`group-${key}`}>
          <td colSpan={orderedVisibleColumns.length + 1}>
            <button className="grid-group-toggle" onClick={() => setExpandedGroups((current) => {
              const next = new Set(current);
              if (next.has(key)) next.delete(key);
              else next.add(key);
              return next;
            })} aria-expanded={expanded}>
              <Icon name={expanded ? 'chevron-down' : 'chevron-left'} size={14} />
              <strong>{key}</strong>
              <span>{groupRows.length} records</span>
            </button>
          </td>
        </tr>,
      ];
      if (expanded) {
        groupRows.forEach((row) => {
          content.push(
            <tr key={rowId(row)}>
              <td className="grid-select-cell">
                <input
                  type="checkbox"
                  aria-label={`Select row ${rowId(row)}`}
                  checked={selected.has(rowId(row))}
                  onChange={(event) => setSelected((current) => {
                    const next = new Set(current);
                    if (event.target.checked) next.add(rowId(row));
                    else next.delete(rowId(row));
                    return next;
                  })}
                />
              </td>
              {orderedVisibleColumns.map((column) => (
                <td
                  key={column.id}
                  style={{ width: query.columns.find((item) => item.id === column.id)?.width }}
                  onDoubleClick={() => {
                    if (!column.editable) return;
                    setEditing({ id: rowId(row), field: column.id });
                    setEditValue(String(row[column.accessor] ?? ''));
                  }}
                >
                  {column.cell
                    ? column.cell(row[column.accessor], row)
                    : String(row[column.accessor] ?? '')}
                </td>
              ))}
            </tr>
          );
        });
      }
      return content;
    });
  };

  const selectedRows = rows.filter((row) => selected.has(rowId(row)));
  const visibleSort = query.sort[0];

  return (
    <section className="enterprise-grid" aria-label={title}>
      <header className="enterprise-grid__heading">
        <div>
          <span className="enterprise-grid__eyebrow">Enterprise view</span>
          <h2>{title}</h2>
        </div>
        <div className="enterprise-grid__heading-actions">
          {selected.size > 0 && (
            <Dropdown align="end" trigger={<Button size="sm" icon={<Icon name="dots" size={15} />}>Bulk actions ({selected.size})</Button>}>
              {(props.rowActions ?? []).map((action) => (
                <button className="menu-item" key={action.id} onClick={() => props.onBulkAction?.(action.id, selectedRows)}>
                  {action.label}
                </button>
              ))}
              {!(props.rowActions?.length) && <span className="menu-item">No row actions configured</span>}
            </Dropdown>
          )}
          <Button size="sm" variant="secondary" icon={<Icon name="plus" size={15} />} onClick={() => setViewModal(true)}>Save view</Button>
        </div>
      </header>

      <div className="enterprise-grid__toolbar">
        <label className="grid-unified-search">
          <Icon name="search" size={16} />
          <input
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder="Search records..."
            aria-label="Search records"
          />
          {searchDraft && <button onClick={() => setSearchDraft('')} aria-label="Clear search"><Icon name="x" size={13} /></button>}
        </label>
        <div className="enterprise-grid__menus">
          <Dropdown align="start" trigger={<Button size="sm" variant="secondary" icon={<Icon name="search" size={14} />}>Filters</Button>}>
            <div className="grid-menu">
              <div className="menu-heading">Saved filters</div>
              {predefinedFilters.map((filter) => (
                <button className="menu-item" key={filter.id} onClick={() => setQuery({ ...query, filters: filter.group, page: 1 })}>{filter.label}</button>
              ))}
              {query.filters && (
                <button className="menu-item" onClick={() => setQuery({ ...query, filters: null, page: 1 })}>
                  <Icon name="x" size={14} /> Clear filters
                </button>
              )}
              <button className="menu-item" onClick={addCondition}><Icon name="plus" size={14} /> Add custom filter</button>
            </div>
          </Dropdown>
          <Dropdown align="start" trigger={<Button size="sm" variant="secondary" icon={<Icon name="layers" size={14} />}>Group By</Button>}>
            <div className="grid-menu">
              <div className="menu-heading">Group records</div>
              {columns.filter((column) => column.filterable !== false).map((column) => (
                <button className="menu-item" key={column.id} onClick={() => toggleGroup(column.accessor)}>
                  <span>{column.header}</span>
                  {query.grouping.includes(column.accessor) && <Icon name="check" size={15} className="menu-item__check" />}
                </button>
              ))}
            </div>
          </Dropdown>
          <Dropdown align="start" trigger={<Button size="sm" variant="secondary" icon={<Icon name="sparkles" size={14} />}>Favorites</Button>}>
            <div className="grid-menu">
              <div className="menu-heading">Saved views</div>
              {views.length === 0 && <span className="menu-item">No saved views</span>}
              {views.map((view) => (
                <button className="menu-item" key={view.id} onClick={() => applyView(view)}>
                  <span>{view.name}</span>
                  {view.isFavorite && <Icon name="sparkles" size={14} className="menu-item__check" />}
                </button>
              ))}
            </div>
          </Dropdown>
          <Button size="sm" variant="ghost" icon={<Icon name="chart" size={14} />} onClick={exportCsv}>Export</Button>
          <Dropdown align="end" trigger={<Button size="sm" variant="ghost" icon={<Icon name="settings" size={14} />}>Columns</Button>}>
            <div className="grid-menu">
              <div className="menu-heading">Visible columns</div>
              {columns.map((column) => {
                const preference = query.columns.find((item) => item.id === column.id);
                return (
                  <button className="menu-item" key={column.id} onClick={() => toggleColumn(column.id)}>
                    <span>{column.header}</span>
                    {preference?.visible && <Icon name="check" size={15} className="menu-item__check" />}
                  </button>
                );
              })}
            </div>
          </Dropdown>
        </div>
      </div>

      {(query.filters || visibleSort || query.grouping.length > 0) && (
        <div className="grid-chips" aria-label="Active query">
          {query.filters && <button className="grid-chip" onClick={() => setQuery({ ...query, filters: null })}>Filters <Icon name="x" size={12} /></button>}
          {visibleSort && <button className="grid-chip" onClick={() => setQuery({ ...query, sort: [] })}>{columns.find((column) => column.accessor === visibleSort.field)?.header ?? visibleSort.field} {visibleSort.direction === 'asc' ? '↑' : '↓'} <Icon name="x" size={12} /></button>}
          {query.grouping.map((field) => (
            <button className="grid-chip" key={field} onClick={() => toggleGroup(field)}>Group: {columns.find((column) => column.accessor === field)?.header ?? field} <Icon name="x" size={12} /></button>
          ))}
          <button className="grid-reset" onClick={resetQuery}>Reset all</button>
        </div>
      )}

      {query.filters && (
        <div className="grid-filter-builder" aria-label="Custom filter builder">
          <Select
            name="filter-combinator"
            aria-label="Filter condition combinator"
            value={query.filters.combinator}
            onChange={(event) => setQuery({ ...query, filters: { ...query.filters!, combinator: event.target.value as 'and' | 'or' } })}
            options={[{ value: 'and', label: 'Match all conditions' }, { value: 'or', label: 'Match any condition' }]}
          />
          {query.filters.conditions.map((condition) => (
            <div className="grid-filter-condition" key={condition.id}>
              <Select
                name={`field-${condition.id}`}
                aria-label="Filter field"
                value={condition.field}
                onChange={(event) => updateFilterCondition('field', event.target.value, condition)}
                options={columns.filter((column) => column.filterable !== false).map((column) => ({ value: column.accessor, label: column.header }))}
              />
              <Select
                name={`operator-${condition.id}`}
                aria-label="Filter operator"
                value={condition.operator}
                onChange={(event) => updateFilterCondition('operator', event.target.value, condition)}
                options={operators.map((operator) => ({ value: operator.value, label: operator.label }))}
              />
              {!['is_empty', 'is_not_empty'].includes(condition.operator) && (
                <Input
                  name={`value-${condition.id}`}
                  aria-label="Filter value"
                  value={String(condition.value ?? '')}
                  onChange={(event) => updateFilterCondition('value', event.target.value, condition)}
                  placeholder="Value"
                />
              )}
              <button className="grid-icon-button" onClick={() => removeCondition(condition.id)} aria-label="Remove condition"><Icon name="x" size={14} /></button>
            </div>
          ))}
          <Button size="sm" variant="ghost" icon={<Icon name="plus" size={14} />} onClick={() => addCondition(false)}>Condition</Button>
          <Button size="sm" variant="ghost" onClick={() => addCondition(true)}>Nested group</Button>
        </div>
      )}

      <div className="grid-table-shell" ref={scrollRef} role="region" aria-label={`${title} records`} tabIndex={0}>
        {loading && <div className="grid-loading" role="status">Loading records...</div>}
        {error && <div className="grid-error" role="alert">{error}</div>}
        {!loading && !error && filteredRows.length === 0 && <div className="grid-empty">No records match your view.</div>}
        {!loading && !error && filteredRows.length > 0 && (
          <table className="enterprise-table">
            <thead>
              <tr>
                <th className="grid-select-header">
                  <input
                    type="checkbox"
                    aria-label="Select all records"
                    checked={pagedRows.length > 0 && pagedRows.every((row) => selected.has(rowId(row)))}
                    onChange={(event) => setSelected((current) => {
                      const next = new Set(current);
                      pagedRows.forEach((row) => event.target.checked ? next.add(rowId(row)) : next.delete(rowId(row)));
                      return next;
                    })}
                  />
                </th>
                {orderedVisibleColumns.map((column) => {
                  const preference = query.columns.find((item) => item.id === column.id);
                  const sort = query.sort.find((item) => item.field === column.accessor);
                  return (
                    <th
                      key={column.id}
                      style={{ width: preference?.width, minWidth: preference?.width }}
                      draggable
                      onDragStart={(event: DragEvent<HTMLTableCellElement>) => { setDraggedColumn(column.id); event.dataTransfer.effectAllowed = 'move'; }}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={() => reorderColumn(column.id)}
                    >
                      <button className="grid-column-header" onClick={() => toggleSort(column.accessor)} aria-sort={sort ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <span>{column.header}</span>
                        {sort && <span aria-hidden="true">{sort.direction === 'asc' ? '↑' : '↓'}</span>}
                      </button>
                      <Dropdown align="end" trigger={<button className="grid-column-menu" aria-label={`Options for ${column.header}`}><Icon name="dots" size={13} /></button>}>
                        <button className="menu-item" onClick={() => pinColumn(column.id, 'left')}>Pin left</button>
                        <button className="menu-item" onClick={() => pinColumn(column.id, 'right')}>Pin right</button>
                        <button className="menu-item" onClick={() => pinColumn(column.id, undefined)}>Unpin</button>
                        <button className="menu-item" onClick={() => toggleColumn(column.id)}>Hide column</button>
                      </Dropdown>
                      <span className="grid-column-resizer" onMouseDown={(event) => resizeColumn(column.id, event)} aria-hidden="true" />
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody style={{ height: query.grouping.length ? 'auto' : virtualizer.getTotalSize() }}>
              {query.grouping.length
                ? renderGroupedRows()
                : virtualizer.getVirtualItems().map((virtualRow) => {
                    const row = pagedRows[virtualRow.index];
                    if (!row) return null;
                    return (
                      <tr
                        key={rowId(row)}
                        className={selected.has(rowId(row)) ? 'grid-row grid-row--selected' : 'grid-row'}
                        style={{ height: virtualRow.size, transform: `translateY(${virtualRow.start}px)` }}
                      >
                        <td className="grid-select-cell">
                          <input
                            type="checkbox"
                            aria-label={`Select row ${rowId(row)}`}
                            checked={selected.has(rowId(row))}
                            onChange={(event) => setSelected((current) => {
                              const next = new Set(current);
                              if (event.target.checked) next.add(rowId(row));
                              else next.delete(rowId(row));
                              return next;
                            })}
                          />
                        </td>
                        {orderedVisibleColumns.map((column) => (
                          <td
                            key={column.id}
                            style={{ width: query.columns.find((item) => item.id === column.id)?.width }}
                            onDoubleClick={() => {
                              if (!column.editable) return;
                              setEditing({ id: rowId(row), field: column.id });
                              setEditValue(String(row[column.accessor] ?? ''));
                            }}
                          >
                            {editing?.id === rowId(row) && editing.field === column.id
                              ? <input
                                  className="grid-inline-input"
                                  aria-label={`Edit ${column.header}`}
                                  autoFocus
                                  value={editValue}
                                  onChange={(event) => setEditValue(event.target.value)}
                                  onKeyDown={(event) => {
                                    if (event.key === 'Escape') setEditing(null);
                                    if (event.key === 'Enter') void commitEdit(row, column);
                                  }}
                                  onBlur={() => void commitEdit(row, column)}
                                />
                              : column.cell
                                ? column.cell(row[column.accessor], row)
                                : String(row[column.accessor] ?? '')}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
            </tbody>
            <tfoot>
              <tr>
                <td />
                {orderedVisibleColumns.map((column) => (
                  <td key={column.id}>
                    {column.footer
                      ? column.footer(pagedRows)
                      : column.aggregate
                        ? (() => {
                            const values = pagedRows.map((row) => Number(row[column.accessor])).filter(Number.isFinite);
                            if (column.aggregate === 'count') return values.length;
                            if (column.aggregate === 'average') return values.length ? (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1) : '0';
                            return values.reduce((sum, value) => sum + value, 0).toLocaleString();
                          })()
                        : ''}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      <footer className="enterprise-grid__footer">
        <span>{filteredRows.length.toLocaleString()} records{total !== filteredRows.length ? ` (${total.toLocaleString()} total)` : ''}</span>
        <div className="grid-pagination">
          <Select
            name="page-size"
            aria-label="Rows per page"
            value={String(query.pageSize)}
            onChange={(event) => setQuery({ ...query, pageSize: Number(event.target.value), page: 1 })}
            options={[{ value: '25', label: '25 / page' }, { value: '50', label: '50 / page' }, { value: '100', label: '100 / page' }]}
          />
          <Button size="sm" variant="ghost" disabled={query.page <= 1} onClick={() => setQuery({ ...query, page: query.page - 1 })} aria-label="Previous page">‹</Button>
          <span>Page {query.page} of {totalPages}</span>
          <Button size="sm" variant="ghost" disabled={query.page >= totalPages} onClick={() => setQuery({ ...query, page: query.page + 1 })} aria-label="Next page">›</Button>
        </div>
      </footer>

      <Modal open={viewModal} onClose={() => setViewModal(false)} title="Save current view">
        <div className="grid-save-view">
          <Input label="View name" value={viewName} onChange={(event: ChangeEvent<HTMLInputElement>) => setViewName(event.target.value)} placeholder="e.g. Active opportunities" />
          <div className="grid-save-view__actions">
            <Button size="sm" variant="ghost" onClick={() => setViewModal(false)}>Cancel</Button>
            <Button size="sm" variant="primary" onClick={saveView}>Save view</Button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
