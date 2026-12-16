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
    update: async (id, patch) => {
      const index = records.findIndex((record) => String(record.id) === id);
      if (index >= 0) records[index] = { ...records[index], ...patch };
      return records[index];
    },
    create: async (row) => {
      const record: PlaygroundRecord = {
        id: Math.max(...records.map((item) => item.id)) + 1,
        name: String(row.name ?? 'Untitled opportunity'),
        account: String(row.account ?? 'New Account'),
        owner: String(row.owner ?? 'Unassigned'),
        region: String(row.region ?? 'North America'),
        stage: (row.stage as PlaygroundRecord['stage']) ?? 'New',
        value: Number(row.value ?? 0),
        probability: Number(row.probability ?? 0),
        updated: new Date().toISOString().slice(0, 10),
        active: true,
      };
      records.unshift(record);
      return record;
    },
    delete: async (id) => {
      const index = records.findIndex((record) => String(record.id) === id);
      if (index >= 0) records.splice(index, 1);
    },
    duplicate: async (id) => {
      const source = records.find((record) => String(record.id) === id);
      if (!source) throw new Error('Record not found');
      const duplicate = { ...source, id: Math.max(...records.map((item) => item.id)) + 1, name: `${source.name} copy` };
      records.unshift(duplicate);
      return duplicate;
    },
    archive: async (ids) => {
      ids.forEach((id) => {
        const record = records.find((item) => String(item.id) === id);
        if (record) record.active = false;
      });
    },
    restore: async (ids) => {
      ids.forEach((id) => {
        const record = records.find((item) => String(item.id) === id);
        if (record) record.active = true;
      });
    },
  }), [records]);

  const columns: readonly DataGridColumn<PlaygroundRecord>[] = [
    { id: 'id', header: 'ID', accessor: 'id', type: 'number', width: 80, aggregate: 'count' },
    { id: 'name', header: 'Opportunity', accessor: 'name', type: 'text', width: 260, editable: true },
    { id: 'account', header: 'Account', accessor: 'account', type: 'text', width: 180, editable: true },
    { id: 'owner', header: 'Owner', accessor: 'owner', type: 'avatar', width: 150, editable: true },
    {
      id: 'region', header: 'Region', accessor: 'region', type: 'select', width: 150, editable: true,
      options: [
        { label: 'North America', value: 'North America' },
        { label: 'EMEA', value: 'EMEA' },
        { label: 'APAC', value: 'APAC' },
        { label: 'Latin America', value: 'Latin America' },
      ],
    },
    {
      id: 'stage',
      header: 'Stage',
      accessor: 'stage',
      type: 'select',
      width: 130,
      editable: true,
      options: [
        { label: 'New', value: 'New' },
        { label: 'Qualified', value: 'Qualified' },
        { label: 'Proposal', value: 'Proposal' },
        { label: 'Won', value: 'Won' },
        { label: 'Lost', value: 'Lost' },
      ],
      cell: (value) => {
        const tone = value === 'Won' ? 'success' : value === 'Lost' ? 'danger' : value === 'Proposal' ? 'warning' : 'primary';
        return <Badge tone={tone as 'success' | 'danger' | 'warning' | 'primary'}>{String(value)}</Badge>;
      },
    },
    { id: 'value', header: 'Value', accessor: 'value', type: 'currency', width: 150, editable: true, aggregate: 'sum' },
    { id: 'probability', header: 'Probability', accessor: 'probability', type: 'progress', width: 160, editable: true, aggregate: 'average' },
    { id: 'updated', header: 'Last Updated', accessor: 'updated', type: 'date', width: 150, editable: true },
    { id: 'active', header: 'Active', accessor: 'active', type: 'boolean', width: 90, editable: true, aggregate: 'count' },
  ];

  return (
    <DataGrid
      title="Opportunities"
      columns={columns}
      adapter={adapter}
      viewsStorageKey="nstack-playground-opportunities-views"
      kanbanGroupField="stage"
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
        { id: 'restore', label: 'Restore selected' },
        { id: 'export-selected', label: 'Export selected' },
        { id: 'delete', label: 'Delete selected' },
      ]}
      onBulkAction={(action, selectedRows) => {
        const ids = selectedRows.map((row) => String(row.id));
        if (action === 'archive') void adapter.archive?.(ids);
        if (action === 'restore') void adapter.restore?.(ids);
        if (action === 'delete' && window.confirm(`Delete ${ids.length} selected record(s)?`)) {
          ids.forEach((id) => void adapter.delete?.(id));
        }
        if (action === 'export-selected') {
          const csv = [
            'id,name,account,owner,region,stage,value,probability,updated,active',
            ...selectedRows.map((row) => [row.id, row.name, row.account, row.owner, row.region, row.stage, row.value, row.probability, row.updated, row.active].map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')),
          ].join('\n');
          const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
          const link = document.createElement('a');
          link.href = url;
          link.download = 'selected-opportunities.csv';
          link.click();
          URL.revokeObjectURL(url);
        }
      }}
    />
  );
}
