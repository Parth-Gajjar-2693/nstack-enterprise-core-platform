import { useMemo } from 'react';
import { Badge } from '@nstack/ui';
import {
  DataGrid,
  applyQuery,
  type DataGridAdapter,
  type DataGridColumn,
  type GridQueryState,
} from '@nstack/engines';

interface PlaygroundRecord extends Record<string, unknown> {
  id: number;
  name: string;
  account: string;
  owner: string;
  region: string;
  stage: 'New' | 'Qualified' | 'Proposal' | 'Won' | 'Lost';
  value: number;
  probability: number;
  updated: string;
  active: boolean;
}

const names = ['Atlas', 'Nimbus', 'Vertex', 'Meridian', 'Pulse', 'Cobalt', 'Summit', 'Lattice', 'Harbor', 'Nova'];
const accounts = ['Northwind Labs', 'Contoso Retail', 'Fabrikam Energy', 'Acme Works', 'Globex Systems', 'Initech'];
const owners = ['Ava Patel', 'Noah Kim', 'Mia Chen', 'Leo Martin', 'Emma Davis'];
const regions = ['North America', 'EMEA', 'APAC', 'Latin America'];
const stages: PlaygroundRecord['stage'][] = ['New', 'Qualified', 'Proposal', 'Won', 'Lost'];

function makeRecords(count = 1250): PlaygroundRecord[] {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    name: `${names[index % names.length]} ${index % 4 === 0 ? 'Enterprise' : 'Opportunity'} ${index + 1}`,
    account: accounts[(index * 7) % accounts.length],
    owner: owners[(index * 3) % owners.length],
    region: regions[(index * 5) % regions.length],
    stage: stages[(index * 11) % stages.length],
    value: 5000 + ((index * 173) % 245000),
    probability: 10 + ((index * 13) % 91),
    updated: new Date(2026, index % 12, 1 + (index % 27)).toISOString().slice(0, 10),
    active: index % 9 !== 0,
  }));
}

export function DataGridPlayground() {
  const records = useMemo(() => makeRecords(), []);
  const adapter = useMemo<DataGridAdapter<PlaygroundRecord>>(() => ({
    fetch: async (query: GridQueryState) => {
      await new Promise((resolve) => window.setTimeout(resolve, 180));
      const all = applyQuery(records as PlaygroundRecord[] & Record<string, unknown>[], query) as readonly PlaygroundRecord[];
      return { rows: all, total: all.length };
    },
  }), [records]);

  const columns: readonly DataGridColumn<PlaygroundRecord>[] = [
    { id: 'id', header: 'ID', accessor: 'id', type: 'number', width: 80, aggregate: 'count' },
    { id: 'name', header: 'Opportunity', accessor: 'name', type: 'text', width: 260, editable: true },
    { id: 'account', header: 'Account', accessor: 'account', type: 'text', width: 180, editable: true },
    { id: 'owner', header: 'Owner', accessor: 'owner', type: 'text', width: 150, editable: true },
    { id: 'region', header: 'Region', accessor: 'region', type: 'select', width: 150, editable: true },
    {
      id: 'stage',
      header: 'Stage',
      accessor: 'stage',
      type: 'select',
      width: 130,
      editable: true,
      cell: (value) => {
        const tone = value === 'Won' ? 'success' : value === 'Lost' ? 'danger' : value === 'Proposal' ? 'warning' : 'primary';
        return <Badge tone={tone as 'success' | 'danger' | 'warning' | 'primary'}>{String(value)}</Badge>;
      },
    },
    { id: 'value', header: 'Value', accessor: 'value', type: 'number', width: 150, editable: true, aggregate: 'sum', cell: (value) => `$${Number(value).toLocaleString()}` },
    { id: 'probability', header: 'Probability', accessor: 'probability', type: 'number', width: 130, editable: true, aggregate: 'average', cell: (value) => `${value}%` },
    { id: 'updated', header: 'Last updated', accessor: 'updated', type: 'date', width: 150, editable: true },
  ];

  return (
    <DataGrid
      title="Opportunities"
      columns={columns}
      adapter={adapter}
      viewsStorageKey="nstack-playground-opportunities-views"
      predefinedFilters={[
        {
          id: 'open',
          label: 'Open opportunities',
          group: { id: 'open-filter', combinator: 'and', conditions: [{ id: 'open-stage', field: 'stage', operator: 'not_equals', value: 'Won' }, { id: 'open-lost', field: 'stage', operator: 'not_equals', value: 'Lost' }] },
        },
        {
          id: 'high-value',
          label: 'Value over $100K',
          group: { id: 'value-filter', combinator: 'and', conditions: [{ id: 'value-condition', field: 'value', operator: 'gt', value: 100000 }] },
        },
      ]}
      rowActions={[
        { id: 'archive', label: 'Archive selected' },
        { id: 'export-selected', label: 'Export selected' },
      ]}
      onBulkAction={(action, selectedRows) => {
        window.alert(`${action}: ${selectedRows.length} selected record(s)`);
      }}
    />
  );
}
