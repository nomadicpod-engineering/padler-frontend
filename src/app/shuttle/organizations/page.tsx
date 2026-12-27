'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DataTableColumn } from '@/components/ui/data-table';
import { PadlerShell } from '@/app/components/PadlerShell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, serialColumn } from '@/components/ui/data-table';
import { FilterBar, PageHeader, StatePanel } from '@/components/ui/page';
import { listShuttleOrganizations } from '@/lib/api/shuttle';
import type { ShuttleOrganization } from '@/lib/shuttle-types';
import { formatDate } from '@/lib/utils';

// ALL is an explicit directory request. Omitting service defaults to SHUTTLE downstream.
const SERVICES = [
  'ALL', 'SHUTTLE', 'RIDE', 'BUS', 'FLIGHT', 'TRAIN', 'HOTEL', 'PARCEL',
  'CHARTER', 'FUEL', 'RENTAL', 'RELOCATION', 'INSURANCE'
];

export default function ShuttleOrganizationsPage() {
  const router = useRouter();
  const [items, setItems] = useState<ShuttleOrganization[]>([]);
  const [service, setService] = useState('ALL');
  const [appliedService, setAppliedService] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      setItems(await listShuttleOrganizations(appliedService));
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

  const openOrgEvents = useCallback(
    (org: ShuttleOrganization) => {
      const name = org.displayName?.trim();
      const q = name ? `?name=${encodeURIComponent(name)}` : '';
      router.push(`/shuttle/organizations/${encodeURIComponent(org.organizationId)}${q}`);
    },
    [router]
  );

  const columns = useMemo(() => {
    const result: DataTableColumn<ShuttleOrganization>[] = [
      serialColumn<ShuttleOrganization>(),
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
      }
    ];
    if (appliedService !== 'ALL') {
      result.push({
        header: `${appliedService} activated`,
        accessorKey: 'activatedAt',
        cell: ({ row }) => formatDate(row.original.activatedAt)
      });
    }
    result.push({
      header: '',
      id: 'freeform',
      cell: ({ row }) => (
        <Button
          size="sm"
          variant="secondary"
          onClick={(e) => {
            e.stopPropagation();
            openOrgEvents(row.original);
          }}
        >
          Freeform events
        </Button>
      )
    });
    return result;
  }, [appliedService, openOrgEvents]);

  return (
    <PadlerShell>
      <PageHeader
        eyebrow="Shuttle"
        title="Organisations"
        subtitle="Click a row or Freeform events to manage guest seat limits per organisation Freeform campaign (upcoming events listed first)."
        actions={
          <Button variant="secondary" disabled={loading} onClick={() => void load()}>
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
              <option key={s} value={s}>
                {s === 'ALL' ? 'All organisations' : s}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="primary" disabled={loading}>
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
            onRowClick={(row) => openOrgEvents(row)}
          />
        </Card>
      ) : null}
    </PadlerShell>
  );
}
