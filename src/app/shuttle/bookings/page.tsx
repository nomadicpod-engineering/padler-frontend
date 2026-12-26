'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { DataTableColumn } from '@/components/ui/data-table';
import { PadlerShell } from '@/app/components/PadlerShell';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, serialColumn } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/modal';
import { FilterBar, PageHeader, Pagination, StatePanel } from '@/components/ui/page';
import { cancelShuttleBooking, listShuttleBookings } from '@/lib/api/shuttle';
import { getAuthSession } from '@/lib/auth';
import type { ShuttleBooking } from '@/lib/shuttle-types';
import { canAdminAll, type Role } from '@/lib/types';
import { formatDate, formatDateTime, formatMoney } from '@/lib/utils';

const PAGE_SIZE = 20;
const STATUSES = ['PENDING', 'CONFIRMED', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'EXPIRED'];

export default function ShuttleBookingsPage() {
  const [writable, setWritable] = useState(false);
  const [items, setItems] = useState<ShuttleBooking[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const [status, setStatus] = useState('');
  const [corridorCode, setCorridorCode] = useState('');
  const [serviceDateFrom, setServiceDateFrom] = useState('');
  const [serviceDateTo, setServiceDateTo] = useState('');
  const [applied, setApplied] = useState({
    status: '',
    corridorCode: '',
    serviceDateFrom: '',
    serviceDateTo: ''
  });

  const [detail, setDetail] = useState<ShuttleBooking | null>(null);
  const [cancelling, setCancelling] = useState<ShuttleBooking | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setWritable(canAdminAll(getAuthSession()?.designation as Role | undefined));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const res = await listShuttleBookings({
        status: applied.status || undefined,
        corridorCode: applied.corridorCode || undefined,
        serviceDateFrom: applied.serviceDateFrom || undefined,
        serviceDateTo: applied.serviceDateTo || undefined,
        page,
        size: PAGE_SIZE
      });
      setItems(res.content);
      setTotal(res.totalElements);
      setTotalPages(res.totalPages);
    } catch (e) {
      setItems([]);
      setError(e instanceof Error ? e.message : 'Failed to load bookings');
      if ((e as { status?: number })?.status === 403) setForbidden(true);
    } finally {
      setLoading(false);
    }
  }, [applied, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const doCancel = async () => {
    if (!cancelling) return;
    setBusy(true);
    try {
      await cancelShuttleBooking(cancelling.bookingCode);
      toast.success(`Booking ${cancelling.bookingCode} cancelled`);
      setCancelling(null);
      setDetail(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cancel failed');
    } finally {
      setBusy(false);
    }
  };

  const canCancel = (b: ShuttleBooking) =>
    writable && !['CANCELLED', 'COMPLETED', 'EXPIRED'].includes(b.status);

  const columns = useMemo<DataTableColumn<ShuttleBooking>[]>(
    () => [
      serialColumn<ShuttleBooking>({ page, pageSize: PAGE_SIZE }),
      {
        header: 'Booking',
        accessorKey: 'bookingCode',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold">{row.original.bookingCode}</span>
        )
      },
      {
        header: 'Corridor',
        accessorKey: 'corridorCode',
        cell: ({ row }) => row.original.corridorCode ?? '—'
      },
      {
        header: 'Route',
        id: 'route',
        cell: ({ row }) =>
          `${row.original.pickupStopName ?? '—'} → ${row.original.dropStopName ?? '—'}`
      },
      {
        header: 'Operator',
        id: 'operator',
        cell: ({ row }) => row.original.operatorName ?? row.original.operatorCode ?? '—'
      },
      {
        header: 'Service date',
        accessorKey: 'serviceDate',
        cell: ({ row }) => formatDate(row.original.serviceDate)
      },
      {
        header: 'Qty',
        accessorKey: 'quantity',
        cell: ({ row }) => <span className="tabular-nums">{row.original.quantity}</span>
      },
      {
        header: 'Total',
        id: 'total',
        cell: ({ row }) => formatMoney(row.original.totalAmount, row.original.currency)
      },
      {
        header: 'Status',
        accessorKey: 'status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />
      },
      {
        header: 'Actions',
        id: 'actions',
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <Button variant="ghost" size="sm" onClick={() => setDetail(row.original)}>
              Details
            </Button>
            {canCancel(row.original) ? (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setCancelling(row.original)}
              >
                Cancel
              </Button>
            ) : null}
          </div>
        )
      }
    ],
    [page, writable]
  );

  return (
    <PadlerShell>
      <PageHeader
        eyebrow="Shuttle"
        title="Bookings"
        subtitle={`${total} bookings across shuttle operators`}
        actions={
          <Button variant="secondary" onClick={() => void load()}>
            Refresh
          </Button>
        }
      />

      <FilterBar
        onSubmit={() => {
          setPage(0);
          setApplied({ status, corridorCode, serviceDateFrom, serviceDateTo });
        }}
      >
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
          Status
          <select
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-600"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
          Corridor code
          <input
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-600"
            value={corridorCode}
            onChange={(e) => setCorridorCode(e.target.value)}
            placeholder="e.g. LAG-MDL-001"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
          Service from
          <input
            type="date"
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-600"
            value={serviceDateFrom}
            onChange={(e) => setServiceDateFrom(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
          Service to
          <input
            type="date"
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-600"
            value={serviceDateTo}
            onChange={(e) => setServiceDateTo(e.target.value)}
          />
        </label>
        <Button type="submit" variant="primary">
          Apply
        </Button>
      </FilterBar>

      {loading && items.length === 0 ? <StatePanel kind="loading" /> : null}
      {forbidden ? <StatePanel kind="forbidden" /> : null}
      {error && !forbidden ? <StatePanel kind="error" message={error} /> : null}
      {!loading && !forbidden && !error && items.length === 0 ? (
        <StatePanel kind="empty" message="No bookings match the filters." />
      ) : null}

      {!loading && !forbidden && !error && items.length > 0 ? (
        <Card className="overflow-hidden p-0">
          <DataTable columns={columns} data={items} />
          <div className="border-t border-slate-100 px-4 py-3">
            <Pagination page={page} totalPages={Math.max(totalPages, 1)} onPageChange={setPage} />
          </div>
        </Card>
      ) : null}

      <Modal
        open={!!detail}
        onOpenChange={(open) => !open && setDetail(null)}
        title={detail ? `Booking ${detail.bookingCode}` : 'Booking'}
        size="md"
        footer={
          <>
            {detail && canCancel(detail) ? (
              <Button
                variant="danger"
                onClick={() => {
                  setCancelling(detail);
                  setDetail(null);
                }}
              >
                Cancel booking
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => setDetail(null)}>
              Close
            </Button>
          </>
        }
      >
        {detail ? (
          <dl className="grid grid-cols-[130px_1fr] gap-y-2 text-sm">
            <dt className="font-semibold text-slate-500">Status</dt>
            <dd>{detail.status}</dd>
            <dt className="font-semibold text-slate-500">Corridor</dt>
            <dd>{detail.corridorCode ?? '—'}</dd>
            <dt className="font-semibold text-slate-500">Route</dt>
            <dd>
              {detail.pickupStopName ?? '—'} → {detail.dropStopName ?? '—'}
            </dd>
            <dt className="font-semibold text-slate-500">Service date</dt>
            <dd>{formatDate(detail.serviceDate)}</dd>
            <dt className="font-semibold text-slate-500">Operator</dt>
            <dd>{detail.operatorName ?? detail.operatorCode ?? '—'}</dd>
            <dt className="font-semibold text-slate-500">Rider</dt>
            <dd className="break-all">{detail.riderUserId ?? '—'}</dd>
            <dt className="font-semibold text-slate-500">Organisation</dt>
            <dd className="break-all">{detail.organizationId ?? '—'}</dd>
            <dt className="font-semibold text-slate-500">Vehicle</dt>
            <dd>{detail.vehiclePlate ?? '—'}</dd>
            <dt className="font-semibold text-slate-500">Quantity</dt>
            <dd>
              {detail.quantity} × {formatMoney(detail.unitFare, detail.currency)}
            </dd>
            <dt className="font-semibold text-slate-500">Total</dt>
            <dd>{formatMoney(detail.totalAmount, detail.currency)}</dd>
            <dt className="font-semibold text-slate-500">Payer</dt>
            <dd>
              {detail.payerType ?? '—'} ({detail.paymentMode ?? '—'})
            </dd>
            <dt className="font-semibold text-slate-500">Payment ref</dt>
            <dd className="break-all">{detail.paymentReference ?? '—'}</dd>
            <dt className="font-semibold text-slate-500">Refund</dt>
            <dd>
              {detail.refundStatus ?? '—'}{' '}
              {detail.refundedAmount != null
                ? formatMoney(detail.refundedAmount, detail.currency)
                : ''}
            </dd>
            <dt className="font-semibold text-slate-500">Created</dt>
            <dd>{formatDateTime(detail.createdAt)}</dd>
          </dl>
        ) : null}
      </Modal>

      <Modal
        open={!!cancelling}
        onOpenChange={(open) => !open && !busy && setCancelling(null)}
        title={cancelling ? `Cancel booking ${cancelling.bookingCode}?` : 'Cancel booking'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelling(null)} disabled={busy}>
              Keep booking
            </Button>
            <Button variant="danger" onClick={() => void doCancel()} disabled={busy}>
              {busy ? 'Cancelling…' : 'Cancel booking'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          This releases the held seats, settles any refund, and notifies the rider. This cannot be
          undone.
        </p>
      </Modal>
    </PadlerShell>
  );
}
