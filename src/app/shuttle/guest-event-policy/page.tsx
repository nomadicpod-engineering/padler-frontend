'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { PadlerShell } from '@/app/components/PadlerShell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { PageHeader, StatePanel } from '@/components/ui/page';
import {
  getShuttleGuestEventPolicy,
  updateShuttleGuestEventPolicy,
  type ShuttleGuestEventPolicy
} from '@/lib/api/shuttle';
import { getAuthSession } from '@/lib/auth';
import { canAdminAll, type Role } from '@/lib/types';

export default function GuestEventPolicyPage() {
  const [writable, setWritable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [policy, setPolicy] = useState<ShuttleGuestEventPolicy | null>(null);
  const [postpone, setPostpone] = useState('');
  const [closeAmt, setCloseAmt] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = await getShuttleGuestEventPolicy();
      setPolicy(p);
      setPostpone(String(p.latePostponeAmount ?? 0));
      setCloseAmt(String(p.lateCloseAmount ?? 0));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load policy');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setWritable(canAdminAll(getAuthSession()?.designation as Role | undefined));
    void load();
  }, [load]);

  const save = async () => {
    const lp = parseFloat(postpone);
    const lc = parseFloat(closeAmt);
    if (!Number.isFinite(lp) || !Number.isFinite(lc) || lp < 0 || lc < 0) {
      toast.error('Enter valid non-negative amounts');
      return;
    }
    setSaving(true);
    try {
      const p = await updateShuttleGuestEventPolicy({
        latePostponeAmount: lp,
        lateCloseAmount: lc,
        currency: policy?.currency ?? 'NGN'
      });
      setPolicy(p);
      toast.success('Guest event policy saved');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PadlerShell>
      <PageHeader
        eyebrow="Shuttle"
        title="Guest event policies"
        subtitle="Late fees when an organisation postpones or closes a freeform departure within 24 hours of departure. These amounts are not added to passenger fare quotes."
      />
      {loading ? (
        <StatePanel variant="loading" />
      ) : (
        <Card className="max-w-lg space-y-4 p-6">
          <p className="text-sm text-slate-600">
            Currency: <strong>{policy?.currency ?? 'NGN'}</strong>
          </p>
          <label className="block text-sm font-medium text-slate-700">
            Late postpone fee (within 24h)
            <Input className="mt-1" value={postpone} onChange={(e) => setPostpone(e.target.value)} disabled={!writable} />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Late close departure fee (within 24h)
            <Input className="mt-1" value={closeAmt} onChange={(e) => setCloseAmt(e.target.value)} disabled={!writable} />
          </label>
          {writable ? (
            <Button onClick={() => void save()} disabled={saving}>
              {saving ? 'Saving…' : 'Save policy'}
            </Button>
          ) : null}
        </Card>
      )}
    </PadlerShell>
  );
}