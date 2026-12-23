'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DataTableColumn } from '@/components/ui/data-table';
import { PadlerShell } from '@/app/components/PadlerShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, serialColumn } from '@/components/ui/data-table';
import { FilterBar, PageHeader, StatePanel } from '@/components/ui/page';
import { listShuttleOrganizations } from '@/lib/api/shuttle';
import type { ShuttleOrganization } from '@/lib/shuttle-types';
import { formatDate } from '@/lib/utils';

const SERVICES = ['', 'SHUTTLE', 'BUS', 'RIDES', 'FREIGHT', 'ALL'];

export default function ShuttleOrganizationsPage() {
  const [items, setItems] = useState<ShuttleOrganization[]>([]);
  const [service, setService] = useState('SHUTTLE');
  const [appliedService, setAppliedService] = useState('SHUTTLE');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      setItems(await listShuttleOrganizations(appliedService || undefined));
    } catch (e) {
      setItems([]);
      setError(e instanceof Error ? e.message : 'Failed to load organisations');
      if ((e as { status?: number })?.status === 403) setForbidden(true);
    } finally {
      setLoading(false);
    }
  }, [appliedService]);

  useEffect(() => {
    void load();
  }, [load]);

  const columns = useMemo<DataTableColumn<ShuttleOrganization>[]>(
    () => [
      serialColumn<ShuttleOrganization>({ pageSize: items.length || 1 }),
      {
        header: 'Organisation',
        accessorKey: 'displayName',
        cell: ({ row }) => row.original.displayName ?? '—'
      },
      {
        header: 'ID',
        accessorKey: 'organizationId',
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.organizationId}</span>
        )
      },
      { header: 'Industry', accessorKey: 'industry', cell: ({ row }) => row.original.industry ?? '—' },
      {
        header: 'Mobility profile',
        accessorKey: 'mobilityProfile',
        cell: ({ row }) => row.original.mobilityProfile ?? '—'
      },
      {
        header: 'Service',
        accessorKey: 'service',
        cell: ({ row }) =>
          row.original.service ? <Badge tone="info">{row.original.service}</Badge> : '—'
      },
      {
        header: 'Activated',
        accessorKey: 'activatedAt',
        cell: ({ row }) => formatDate(row.original.activatedAt)
      }
    ],
    [items.length]
  );

  return (
    <PadlerShell>
      <PageHeader
        eyebrow="Shuttle"
        title="Organisations"
        subtitle="Business organisations with service activation — managed in npod-business"
        actions={
          <Button variant="secondary" onClick={() => void load()}>
            Refresh
          </Button>
        }
      />

      <FilterBar
        onSubmit={() => setAppliedService(service)}
      >
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
          Service
          <select
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-600"
            value={service}
            onChange={(e) => setService(e.target.value)}
          >
            {SERVICES.map((s) => (
              <option key={s || 'all'} value={s}>
                {s || 'All services'}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="primary">
          Apply
        </Button>
      </FilterBar>

      {loading ? <StatePanel kind="loading" /> : null}
      {forbidden ? <StatePanel kind="forbidden" /> : null}
      {error && !forbidden ? <StatePanel kind="error" message={error} /> : null}
      {!loading && !forbidden && !error && items.length === 0 ? (
        <StatePanel kind="empty" message="No organisations found." />
      ) : null}

      {!loading && !forbidden && !error && items.length > 0 ? (
        <Card className="overflow-hidden p-0">
          <DataTable
            columns={columns}
            data={items}
            className="max-h-[62vh] overflow-y-auto [&_th]:sticky [&_th]:top-0 [&_th]:z-10"
          />
        </Card>
      ) : null}
    </PadlerShell>
  );
}
