'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { PadlerShell } from '@/app/components/PadlerShell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { DataTableColumn } from '@/components/ui/data-table';
import { DataTable, serialColumn } from '@/components/ui/data-table';
import { Input } from '@/components/ui/field';
import { PageHeader, StatePanel } from '@/components/ui/page';
import { listShuttleGuestEvents, updateShuttleGuestEventMaxSeats } from '@/lib/api/shuttle';
import { getAuthSession } from '@/lib/auth';
import type { ShuttleGuestEvent } from '@/lib/shuttle-types';
import { canAdminAll, type Role } from '@/lib/types';
import { formatDate } from '@/lib/utils';

export default function ShuttleGuestEventsPage() {
  const [writable, setWritable] = useState(false);
  const [items, setItems] = useState<ShuttleGuestEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);

  useEffect(() => {
    setWritable(canAdminAll(getAuthSession()?.designation as Role | undefined));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listShuttleGuestEvents();
      setItems(list);
      const next: Record<number, string> = {};
      for (const row of list) {
        next[row.fulfillmentId] = String(row.guestMaxSeatsPerBooking);
      }
      setDrafts(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load guest events');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (row: ShuttleGuestEvent) => {
    const raw = drafts[row.fulfillmentId] ?? '';
    const n = parseInt(raw, 10);
    if (!Number.isFinite(n) || n < 1 || n > 20) {
      toast.error('Enter a whole number from 1 to 20');
      return;
    }
    setSavingId(row.fulfillmentId);
    try {
      await updateShuttleGuestEventMaxSeats(row.fulfillmentId, n);
      toast.success(`Updated max seats for ${row.eventName}`);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSavingId(null);
    }
  };

  const columns = useMemo((): DataTableColumn<ShuttleGuestEvent>[] => {
    const base: DataTableColumn<ShuttleGuestEvent>[] = [
      serialColumn<ShuttleGuestEvent>(),
      { key: 'eventName', header: 'Event', cell: (r) => r.eventName },
      { key: 'organizationId', header: 'Organisation', cell: (r) => r.organizationId },
      { key: 'corridorName', header: 'Corridor', cell: (r) => r.corridorName },
      {
        key: 'dates',
        header: 'Dates',
        cell: (r) =>
          r.startDate && r.endDate
            ? `${formatDate(r.startDate)} – ${formatDate(r.endDate)}`
            : '—'
      },
      { key: 'status', header: 'Status', cell: (r) => r.status }
    ];
    if (writable) {
      base.push({
        key: 'maxSeats',
        header: 'Max seats / booking',
        cell: (r) => (
          <div className="flex items-center gap-2">
            <Input
              className="w-20"
              type="number"
              min={1}
              max={20}
              value={drafts[r.fulfillmentId] ?? ''}
              onChange={(e) =>
                setDrafts((prev) => ({ ...prev, [r.fulfillmentId]: e.target.value }))
              }
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={savingId === r.fulfillmentId}
              onClick={() => void save(r)}
            >
              Save
            </Button>
          </div>
        )
      });
    } else {
      base.push({
        key: 'maxSeats',
        header: 'Max seats / booking',
        cell: (r) => String(r.guestMaxSeatsPerBooking)
      });
    }
    return base;
  }, [drafts, savingId, writable]);

  return (
    <PadlerShell>
      <PageHeader
        eyebrow="Shuttle"
        title="Guest events"
        subtitle="Per-campaign limit on how many seats one guest can book in a single checkout (default 3)."
      />
      {error ? (
        <StatePanel variant="error" title="Could not load" message={error} onRetry={() => void load()} />
      ) : loading ? (
        <StatePanel variant="loading" title="Loading guest events…" />
      ) : items.length === 0 ? (
        <Card className="p-6 text-sm text-slate-600">No guest events with a public event name yet.</Card>
      ) : (
        <DataTable columns={columns} data={items} rowKey={(r) => String(r.fulfillmentId)} />
      )}
    </PadlerShell>
  );
}