'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { DataTableColumn } from '@/components/ui/data-table';
import { DataTable, serialColumn } from '@/components/ui/data-table';
import { Input } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { StatePanel } from '@/components/ui/page';
import { listShuttleGuestEvents, updateShuttleGuestEventMaxSeats } from '@/lib/api/shuttle';
import { getAuthSession } from '@/lib/auth';
import type { ShuttleGuestEvent } from '@/lib/shuttle-types';
import { canAdminAll, type Role } from '@/lib/types';
import { formatDate } from '@/lib/utils';

function isUpcoming(event: ShuttleGuestEvent): boolean {
  if (!event.endDate) return true;
  const end = new Date(event.endDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return end >= today;
}

type Props = {
  organizationId: string;
  organizationName?: string;
};

export function OrgFreeformEventsSection({ organizationId, organizationName }: Props) {
  const [writable, setWritable] = useState(false);
  const [items, setItems] = useState<ShuttleGuestEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<ShuttleGuestEvent | null>(null);
  const [draftMax, setDraftMax] = useState('3');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setWritable(canAdminAll(getAuthSession()?.designation as Role | undefined));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listShuttleGuestEvents({
        organizationId,
        freeformOnly: true
      });
      setItems(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load freeform events');
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void load();
  }, [load]);

  const upcoming = useMemo(() => items.filter(isUpcoming), [items]);
  const past = useMemo(() => items.filter((e) => !isUpcoming(e)), [items]);

  const openEdit = (row: ShuttleGuestEvent) => {
    setEditTarget(row);
    setDraftMax(String(row.guestMaxSeatsPerBooking));
  };

  const saveMax = async () => {
    if (!editTarget) return;
    const n = parseInt(draftMax, 10);
    if (!Number.isFinite(n) || n < 1 || n > 20) {
      toast.error('Enter a whole number from 1 to 20');
      return;
    }
    setSaving(true);
    try {
      await updateShuttleGuestEventMaxSeats(editTarget.fulfillmentId, n);
      toast.success(`Updated max seats for ${editTarget.eventName}`);
      setEditTarget(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const columns = useMemo((): DataTableColumn<ShuttleGuestEvent>[] => {
    const base: DataTableColumn<ShuttleGuestEvent>[] = [
      serialColumn<ShuttleGuestEvent>(),
      { header: 'Event', accessorKey: 'eventName', cell: ({ row }) => row.original.eventName },
      { header: 'Corridor', accessorKey: 'corridorName', cell: ({ row }) => row.original.corridorName },
      {
        header: 'Dates',
        id: 'dates',
        cell: ({ row }) =>
          row.original.startDate && row.original.endDate
            ? `${formatDate(row.original.startDate)} – ${formatDate(row.original.endDate)}`
            : '—'
      },
      { header: 'Status', accessorKey: 'status', cell: ({ row }) => row.original.status },
      {
        header: 'Max seats / booking',
        id: 'maxSeats',
        cell: ({ row }) => row.original.guestMaxSeatsPerBooking
      }
    ];
    if (writable) {
      base.push({
        header: '',
        id: 'actions',
        cell: ({ row }) => (
          <Button size="sm" variant="secondary" onClick={() => openEdit(row.original)}>
            Edit max
          </Button>
        )
      });
    }
    return base;
  }, [writable]);

  const titleSuffix = organizationName ? organizationName : organizationId;

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-500">
        Late postpone / close fees (within 24h):{' '}
        <a href="/shuttle/guest-event-policy" className="font-medium text-indigo-600 underline">
          Guest event policies
        </a>
      </p>
      {loading ? <StatePanel kind="loading" /> : null}
      {error ? <StatePanel kind="error" message={error} /> : null}

      {!loading && !error && items.length === 0 ? (
        <Card className="p-6 text-sm text-slate-600">
          No Freeform guest events for {titleSuffix}. Events need a public name and passenger-paid
          (Freeform) settlement on the org shuttle plan.
        </Card>
      ) : null}

      {!loading && !error && upcoming.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-950">Upcoming</h2>
            <Badge tone="info">{upcoming.length}</Badge>
          </div>
          <Card className="overflow-hidden p-0">
            <DataTable columns={columns} data={upcoming} />
          </Card>
        </section>
      ) : null}

      {!loading && !error && past.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-950">Past</h2>
            <Badge tone="neutral">{past.length}</Badge>
          </div>
          <Card className="overflow-hidden p-0 opacity-90">
            <DataTable columns={columns} data={past} />
          </Card>
        </section>
      ) : null}

      <Modal
        open={!!editTarget}
        onOpenChange={(open) => {
          if (!open && !saving) setEditTarget(null);
        }}
        title={editTarget ? `Max seats — ${editTarget.eventName}` : 'Max seats'}
        description="Maximum seats one guest can book in a single checkout for this event campaign (1–20)."
        footer={
          <>
            <Button variant="secondary" disabled={saving} onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" disabled={saving} onClick={() => void saveMax()}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </>
        }
      >
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
          Max seats per booking
          <Input
            type="number"
            min={1}
            max={20}
            value={draftMax}
            onChange={(e) => setDraftMax(e.target.value)}
          />
        </label>
      </Modal>
    </div>
  );
}