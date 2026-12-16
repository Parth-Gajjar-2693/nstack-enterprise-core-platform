# DataGrid Progress

## ✅ Completed
- Types (`types.ts`): FieldType, FilterOperator, FilterGroup, GridQueryState, DataGridColumn, DataGridAdapter
- Query engine (`query-engine.ts`): search, filter (all 19 operators), multi-column sort, matchesFilterGroup
- Preferences (`preferences.ts`): localStorage save/load, cloneQuery, loadSavedViews, saveSavedViews
- Query engine tests (`query-engine.spec.ts`)
- DataGrid list view: virtual scroll, sticky headers, pagination, density
- Column sort, resize, pin (left/right), reorder (drag-drop), visibility toggle
- Row selection (single, page, all matching), bulk actions
- Filter builder UI (top-level AND/OR conditions)
- Predefined/saved filters
- Grouping with expand/collapse, counts, aggregates, date bucketing
- Saved views (create, apply, favorite, delete, localStorage persistence)
- CSV export (filtered rows, visible columns)
- CSV import (parse, create rows via adapter)
- URL sync (write on query change)
- Quick create modal
- Fullscreen
- Dark/light themes (CSS tokens)
- Responsive layout (mobile breakpoints)
- Playground: 1250 synthetic records, full adapter, all column types

## ⚠️ Partial / Fixed in Batch 1
- [x] Remove unused `densityMenu`, `history`, `future` state variables (lint errors)
- [x] Type-aware inline editor (select dropdown for select/enum, checkbox for boolean, date input for date/datetime)
- [x] Nested filter group editing and removal in filter builder UI
- [x] URL query restore on mount (deep-link support)
- [x] Wire `column.options` to inline editor for select/enum columns
- [x] `fetchRows` dep array: include `query.grouping`
- [x] Kanban: use configurable `kanbanGroupField` prop, generic card fields

## ⚠️ Partial / Fixed in Batch 2
- [x] Undo/redo (Ctrl+Z/Ctrl+Y keyboard shortcuts, queryHistory/queryFuture state)
- [x] Duplicate/archive/restore in bulk actions dropdown (using adapter methods directly)
- [x] Progress bar widget for `progress` / `percentage` type columns
- [x] Priority indicator for `priority` type columns
- [x] Avatar initials widget for `avatar` type columns
- [x] Tags pill list for `tags` type columns
- [x] Boolean checkbox/toggle for `boolean` type columns (tick/cross visual)
- [x] Currency formatting for `currency` type columns
- [x] Email/phone/link rendering for email/phone/link type columns
- [x] Number right-alignment for numeric columns
- [x] Type-aware operators in filter builder (text/number/date/boolean sets)
- [x] Select operators reset value on field/operator change
- [x] Search chip + all query chips including search term
- [x] Indeterminate select-all checkbox
- [x] Multi-sort secondary indicator
- [x] Pivot view (cross-tab aggregation by select + date + numeric column)
- [x] Graph view (horizontal bar chart by select + numeric column)
- [x] Activity view (timeline ordered by date column)
- [x] Gantt view (bars from start/end date columns)
- [x] Calendar view (monthly grid with events on date column)
- [x] Form view (single record detail with field editing)
- [x] Quick create modal: type-aware fields (select, boolean, date, number)
- [x] Pre-existing test type error fixed in query-engine.spec.ts

## ❌ Pending
- Mass editing (edit multiple selected rows at once)
- Excel/PDF export
- Print layout
- Clipboard operations
- Field mapping for import validation
- Server-side adapter integration contract (NestJS)
- Map view (requires mapping library)
- Status badge typed widget (can be done via `cell` renderer today)

---

_Last updated: Batch 2 complete — TypeCheck ✅ · Tests 3/3 ✅ · Build ✅_
