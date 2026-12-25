'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { PadlerShell } from '@/app/components/PadlerShell';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader, StatePanel } from '@/components/ui/page';
import { isForbiddenError } from '@/lib/api';
import {
  approveShuttlerOperatorKyb,
  fetchShuttlerHeldBookings,
  fetchShuttlerHub,
  fetchShuttlerOperators,
  goLiveShuttlerOperator,
  suspendShuttlerOperator,
  unsuspendShuttlerOperator
} from '@/lib/api/shuttler-tools';

export default function ShuttlerToolsHubPage() {
  const [hub, setHub] = useState<Record<string, unknown> | null>(null);
  const [operators, setOperators] = useState<Record<string, unknown>[]>([]);
  const [held, setHeld] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const [nextHub, nextOperators, nextHeld] = await Promise.all([
        fetchShuttlerHub(),
        fetchShuttlerOperators(),
        fetchShuttlerHeldBookings()
      ]);
      setHub(nextHub);
      setOperators(nextOperators);
      setHeld(nextHeld);
    } catch (e) {
      if (isForbiddenError(e)) setForbidden(true);
      else setError(e instanceof Error ? e.message : 'Unable to load Npod Shuttle');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runAction = async (
    userId: string,
    action: 'approve' | 'go-live' | 'suspend' | 'unsuspend'
  ) => {
    const key = `${userId}:${action}`;
    setBusyId(key);
    setError(null);
    setMessage(null);
    try {
      if (action === 'approve') {
        await approveShuttlerOperatorKyb(userId);
        setMessage(`Approved KYB for user ${userId}`);
      } else if (action === 'go-live') {
        await goLiveShuttlerOperator(userId);
        setMessage(`Operator for user ${userId} is live`);
      } else if (action === 'suspend') {
        await suspendShuttlerOperator(userId);
        setMessage(`Suspended operator for user ${userId}`);
      } else {
        await unsuspendShuttlerOperator(userId);
        setMessage(`Unsuspended operator for user ${userId}`);
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PadlerShell>
      <PageHeader
        eyebrow="Fix problems"
        title="Npod Shuttle"
        subtitle="Approve operator KYB, go live, suspend operators, and inspect HELD bookings. Link CX cases in Padler Cases, then store the case number on the shuttle incident (padlerCaseNumber) from the provider Incidents screen."
        actions={
          <Button type="button" onClick={() => void load()} disabled={loading}>
            {loading ? 'Loading…' : 'Refresh'}
          </Button>
        }
      />
      <p className="mb-4 text-sm text-slate-500">
        <Link href="/tools" className="font-semibold text-blue-700 hover:underline">
          ← Tools
        </Link>
      </p>
      {forbidden ? <StatePanel kind="forbidden" /> : null}
      {loading ? <StatePanel kind="loading" skeleton="cards" /> : null}
      {error ? (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          {error}
        </div>
      ) : null}
      {message ? (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
          {message}
        </div>
      ) : null}
      {!loading && !forbidden && hub ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Operators</CardTitle>
              <CardDescription>
                {String(hub.operatorCount ?? operators.length)} from shuttler-service
                {hub.configured === false ? ' · SHUTTLER_SERVICE_URL is empty' : ''}
              </CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Held bookings</CardTitle>
              <CardDescription>
                {String(hub.heldBookingCount ?? held.length)} waiting on wallet settlement
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      ) : null}
      {!loading && operators.length > 0 ? (
        <ul className="mt-4 space-y-2 text-sm">
          {operators.map((row) => {
            const userId = String(row.ownerUserId ?? '').trim();
            const rowKey = userId || String(row.id ?? row.code ?? '');
            const kyb = String(row.kybStatus ?? '—').toUpperCase();
            const isLive = Boolean(row.goLive);
            const canAct = userId.length > 0;
            const approveBusy = busyId === `${userId}:approve`;
            const liveBusy = busyId === `${userId}:go-live`;
            const suspendBusy = busyId === `${userId}:suspend`;
            const unsuspendBusy = busyId === `${userId}:unsuspend`;
            const isSuspended = kyb === 'SUSPENDED';
            return (
              <li
                key={rowKey}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2"
              >
                <div>
                  <strong>{String(row.name ?? row.code)}</strong>
                  <span className="text-slate-500">
                    {' '}
                    · KYB {String(row.kybStatus ?? '—')} · {isLive ? 'LIVE' : 'not live'}
                    {userId ? ` · ${userId}` : ''}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={!canAct || busyId != null || kyb === 'APPROVED' || isSuspended}
                    onClick={() => void runAction(userId, 'approve')}
                  >
                    {approveBusy ? 'Approving…' : 'Approve KYB'}
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    disabled={!canAct || busyId != null || isLive || kyb !== 'APPROVED'}
                    onClick={() => void runAction(userId, 'go-live')}
                  >
                    {liveBusy ? 'Going live…' : 'Go live'}
                  </Button>
                  {isSuspended ? (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={!canAct || busyId != null}
                      onClick={() => void runAction(userId, 'unsuspend')}
                    >
                      {unsuspendBusy ? 'Restoring…' : 'Unsuspend'}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={!canAct || busyId != null}
                      onClick={() => void runAction(userId, 'suspend')}
                    >
                      {suspendBusy ? 'Suspending…' : 'Suspend'}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      {!loading && held.length > 0 ? (
        <ul className="mt-4 space-y-2 text-sm">
          {held.map((row) => (
            <li key={String(row.bookingCode)} className="rounded-xl border border-amber-200 px-3 py-2">
              {String(row.bookingCode)} · {String(row.status)} · ref {String(row.paymentReference ?? 'none')} · qty{' '}
              {String(row.quantity ?? '')}
            </li>
          ))}
        </ul>
      ) : null}
    </PadlerShell>
  );
}
