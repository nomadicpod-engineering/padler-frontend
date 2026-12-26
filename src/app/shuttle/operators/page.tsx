'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { DataTableColumn } from '@/components/ui/data-table';
import { PadlerShell } from '@/app/components/PadlerShell';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, serialColumn } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/modal';
import { FilterBar, PageHeader, Pagination, StatePanel } from '@/components/ui/page';
import {
  approveShuttleOperatorKyb,
  goLiveShuttleOperator,
  listShuttleOperators,
  setShuttleOperatorSuspended
} from '@/lib/api/shuttle';
import { getAuthSession } from '@/lib/auth';
import type { ShuttleOperator } from '@/lib/shuttle-types';
import { canAdminAll, type Role } from '@/lib/types';
import { formatStatusLabel } from '@/lib/utils';

const PAGE_SIZE = 20;

type PendingAction = {
  op: ShuttleOperator;
  action: 'approve' | 'golive' | 'suspend' | 'unsuspend';
  run: () => Promise<unknown>;
};

const ACTION_LABELS: Record<PendingAction['action'], string> = {
  approve: 'Approve KYB',
  golive: 'Move operator live',
  suspend: 'Suspend operator',
  unsuspend: 'Unsuspend operator'
};

export default function ShuttleOperatorsPage() {
  const [writable, setWritable] = useState(false);
  const [items, setItems] = useState<ShuttleOperator[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [detail, setDetail] = useState<ShuttleOperator | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setWritable(canAdminAll(getAuthSession()?.designation as Role | undefined));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const res = await listShuttleOperators(appliedSearch, page, PAGE_SIZE);
      setItems(res.content);
      setTotal(res.totalElements);
      setTotalPages(res.totalPages);
    } catch (e) {
      setItems([]);
      setError(e instanceof Error ? e.message : 'Failed to load operators');
      if ((e as { status?: number })?.status === 403) setForbidden(true);
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (action: PendingAction) => {
    setBusy(true);
    try {
      await action.run();
      toast.success(
        action.action === 'approve'
          ? 'KYB approved'
          : action.action === 'golive'
            ? 'Operator is live'
            : action.action === 'unsuspend'
              ? 'Operator unsuspended'
              : 'Operator suspended'
      );
      setPendingAction(null);
      setDetail(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const columns = useMemo<DataTableColumn<ShuttleOperator>[]>(
    () => [
      serialColumn<ShuttleOperator>({ page, pageSize: PAGE_SIZE }),
      {
        header: 'Code',
        accessorKey: 'code',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold">{row.original.code}</span>
        )
      },
      { header: 'Name', accessorKey: 'name' },
      {
        header: 'KYB',
        accessorKey: 'kybStatus',
        cell: ({ row }) => <StatusBadge status={row.original.kybStatus} />
      },
      {
        header: 'Live',
        accessorKey: 'goLive',
        cell: ({ row }) => (
          <Badge tone={row.original.goLive ? 'success' : 'neutral'}>
            {row.original.goLive ? 'Live' : 'Not live'}
          </Badge>
        )
      },
      { header: 'City', accessorKey: 'city', cell: ({ row }) => row.original.city ?? '—' },
      { header: 'Phone', accessorKey: 'phone', cell: ({ row }) => row.original.phone ?? '—' },
      {
        header: 'Actions',
        id: 'actions',
        cell: ({ row }) => {
          const op = row.original;
          return (
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <Button variant="ghost" size="sm" onClick={() => setDetail(op)}>
                Details
              </Button>
              {writable && op.kybStatus !== 'APPROVED' ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setPendingAction({
                      op,
                      action: 'approve',
                      run: () => approveShuttleOperatorKyb(op.id)
                    })
                  }
                >
                  Approve KYB
                </Button>
              ) : null}
              {writable && op.kybStatus === 'APPROVED' && !op.goLive ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setPendingAction({ op, action: 'golive', run: () => goLiveShuttleOperator(op.id) })
                  }
                >
                  Go live
                </Button>
              ) : null}
              {writable && op.kybStatus === 'APPROVED' ? (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setPendingAction({
                        op,
                        action: 'suspend',
                        run: () => setShuttleOperatorSuspended(op.id, true)
                      })
                    }
                  >
                    Suspend
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setPendingAction({
                        op,
                        action: 'unsuspend',
                        run: () => setShuttleOperatorSuspended(op.id, false)
                      })
                    }
                  >
                    Unsuspend
                  </Button>
                </>
              ) : null}
            </div>
          );
        }
      }
    ],
    [page, writable]
  );

  return (
    <PadlerShell>
      <PageHeader
        eyebrow="Shuttle"
        title="Operators"
        subtitle={`${total} fleet operators onboarded onto the Shuttle service`}
        actions={
          <Button variant="secondary" onClick={() => void load()}>
            Refresh
          </Button>
        }
      />

      <FilterBar onSubmit={() => { setPage(0); setAppliedSearch(search.trim()); }}>
        <label className="flex min-w-[260px] flex-1 flex-col gap-1 text-xs font-semibold text-slate-500">
          Search by code or name
          <input
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-600"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="e.g. NPD-SVC"
          />
        </label>
        <Button type="submit" variant="primary">
          Search
        </Button>
      </FilterBar>

      {loading && items.length === 0 ? <StatePanel kind="loading" /> : null}
      {forbidden ? <StatePanel kind="forbidden" /> : null}
      {error && !forbidden ? <StatePanel kind="error" message={error} /> : null}
      {!loading && !forbidden && !error && items.length === 0 ? (
        <StatePanel kind="empty" message="No operators found." />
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
        title={detail ? `Operator ${detail.code}` : 'Operator'}
        size="sm"
        footer={
          <>
            {writable && detail?.goLive ? (
              <Button
                variant="secondary"
                onClick={() => {
                  if (!detail) return;
                  setPendingAction({
                    op: detail,
                    action: 'suspend',
                    run: () => setShuttleOperatorSuspended(detail.id, true)
                  });
                  setDetail(null);
                }}
              >
                Suspend
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => setDetail(null)}>
              Close
            </Button>
          </>
        }
      >
        {detail ? (
          <dl className="grid grid-cols-[110px_1fr] gap-y-2 text-sm">
            <dt className="font-semibold text-slate-500">Name</dt>
            <dd>{detail.name}</dd>
            <dt className="font-semibold text-slate-500">KYB</dt>
            <dd>{formatStatusLabel(detail.kybStatus)}</dd>
            <dt className="font-semibold text-slate-500">Live</dt>
            <dd>{detail.goLive ? 'Yes' : 'No'}</dd>
            <dt className="font-semibold text-slate-500">Owner</dt>
            <dd className="break-all">{detail.ownerUserId ?? '—'}</dd>
            <dt className="font-semibold text-slate-500">City</dt>
            <dd>{detail.city ?? '—'}</dd>
            <dt className="font-semibold text-slate-500">Phone</dt>
            <dd>{detail.phone ?? '—'}</dd>
            {detail.logoUrl ? (
              <>
                <dt className="font-semibold text-slate-500">Logo</dt>
                <dd className="break-all">{detail.logoUrl}</dd>
              </>
            ) : null}
          </dl>
        ) : null}
      </Modal>

      <Modal
        open={!!pendingAction}
        onOpenChange={(open) => !open && !busy && setPendingAction(null)}
        title={pendingAction ? `Confirm ${ACTION_LABELS[pendingAction.action]}` : 'Confirm'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingAction(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant={pendingAction?.action === 'suspend' ? 'danger' : 'primary'}
              onClick={() => pendingAction && void act(pendingAction)}
              disabled={busy}
            >
              {busy ? 'Working…' : 'Confirm'}
            </Button>
          </>
        }
      >
        {pendingAction ? (
          <p className="text-sm text-slate-600">
            {pendingAction.action === 'suspend'
              ? `Suspend ${pendingAction.op.name} (${pendingAction.op.code})? They will stop receiving new bookings until unsuspended.`
              : pendingAction.action === 'golive'
                ? `Move ${pendingAction.op.name} (${pendingAction.op.code}) live?`
                : pendingAction.action === 'unsuspend'
                  ? `Unsuspend ${pendingAction.op.name} (${pendingAction.op.code})?`
                  : `Approve KYB for ${pendingAction.op.name} (${pendingAction.op.code})?`}
          </p>
        ) : null}
      </Modal>
    </PadlerShell>
  );
}
