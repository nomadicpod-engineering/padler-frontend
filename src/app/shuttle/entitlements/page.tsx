'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { DataTableColumn } from '@/components/ui/data-table';
import { PadlerShell } from '@/app/components/PadlerShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, serialColumn } from '@/components/ui/data-table';
import { Input, Select, Textarea } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { PageHeader, StatePanel } from '@/components/ui/page';
import {
  createShuttleEntitlement,
  deleteShuttleEntitlement,
  listShuttleEntitlements,
  listShuttleOrganizations,
  setShuttleEntitlementActive,
  updateShuttleEntitlement
} from '@/lib/api/shuttle';
import { getAuthSession } from '@/lib/auth';
import type { EntitlementWrite, ShuttleEntitlement, ShuttleOrganization } from '@/lib/shuttle-types';
import { canAdminAll, type Role } from '@/lib/types';
import { formatDate } from '@/lib/utils';

interface FormState {
  organizationId: string;
  kind: string;
  startsOn: string;
  endsOn: string;
  note: string;
}

const emptyForm: FormState = { organizationId: '', kind: 'FREEFORM', startsOn: '', endsOn: '', note: '' };

export default function ShuttleEntitlementsPage() {
  const [writable, setWritable] = useState(false);
  const [items, setItems] = useState<ShuttleEntitlement[]>([]);
  const [organizations, setOrganizations] = useState<ShuttleOrganization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ShuttleEntitlement | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setWritable(canAdminAll(getAuthSession()?.designation as Role | undefined));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const [ents, orgs] = await Promise.all([
        listShuttleEntitlements(),
        listShuttleOrganizations().catch(() => [] as ShuttleOrganization[])
      ]);
      setItems(ents);
      setOrganizations(orgs);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load entitlements');
      if ((e as { status?: number })?.status === 403) setForbidden(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEdit = (e: ShuttleEntitlement) => {
    setEditing(e);
    setForm({
      organizationId: e.organizationId,
      kind: e.kind,
      startsOn: e.startsOn ?? '',
      endsOn: e.endsOn ?? '',
      note: e.note ?? ''
    });
    setDialogOpen(true);
  };

  const save = async () => {
    if (!form.organizationId.trim() || !form.kind.trim()) {
      toast.warning('Organisation and kind are required');
      return;
    }
    const body: EntitlementWrite = {
      organizationId: form.organizationId.trim(),
      kind: form.kind.trim(),
      startsOn: form.startsOn || undefined,
      endsOn: form.endsOn || undefined,
      note: form.note || undefined
    };
    setSaving(true);
    try {
      if (editing) await updateShuttleEntitlement(editing.id, body);
      else await createShuttleEntitlement(body);
      toast.success(editing ? 'Entitlement updated' : 'Entitlement created');
      setDialogOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const saveFromForm = (e: FormEvent) => {
    e.preventDefault();
    void save();
  };

  const toggleActive = async (e: ShuttleEntitlement) => {
    try {
      await setShuttleEntitlementActive(e.id, !e.active);
      toast.success(e.active ? 'Entitlement deactivated' : 'Entitlement activated');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const remove = async (e: ShuttleEntitlement) => {
    if (!window.confirm(`Delete entitlement #${e.id} for ${e.organizationId}?`)) return;
    try {
      await deleteShuttleEntitlement(e.id);
      toast.success('Entitlement deleted');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const orgName = (id: string) =>
    organizations.find((o) => o.organizationId === id)?.displayName ?? id;

  const columns = useMemo<DataTableColumn<ShuttleEntitlement>[]>(() => {
    const cols: DataTableColumn<ShuttleEntitlement>[] = [
      serialColumn<ShuttleEntitlement>({ pageSize: items.length || 1 }),
      {
        header: 'Organisation',
        accessorKey: 'organizationId',
        cell: ({ row }) => (
          <div>
            <div className="font-medium">{orgName(row.original.organizationId)}</div>
            <div className="font-mono text-xs text-slate-400">{row.original.organizationId}</div>
          </div>
        )
      },
      {
        header: 'Kind',
        accessorKey: 'kind',
        cell: ({ row }) => <Badge tone="info">{row.original.kind}</Badge>
      },
      {
        header: 'Active',
        accessorKey: 'active',
        cell: ({ row }) => (
          <Badge tone={row.original.active ? 'success' : 'neutral'}>
            {row.original.active ? 'Active' : 'Inactive'}
          </Badge>
        )
      },
      {
        header: 'Starts',
        accessorKey: 'startsOn',
        cell: ({ row }) => formatDate(row.original.startsOn)
      },
      {
        header: 'Ends',
        accessorKey: 'endsOn',
        cell: ({ row }) => formatDate(row.original.endsOn)
      },
      {
        header: 'Note',
        accessorKey: 'note',
        cell: ({ row }) => (
          <span className="line-clamp-2 max-w-[220px]">{row.original.note ?? '—'}</span>
        )
      },
      {
        header: 'Created by',
        accessorKey: 'createdByUserId',
        cell: ({ row }) => row.original.createdByUserId ?? '—'
      }
    ];
    if (writable) {
      cols.push({
        header: 'Actions',
        id: 'actions',
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void toggleActive(row.original)}
            >
              {row.original.active ? 'Deactivate' : 'Activate'}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => openEdit(row.original)}>
              Edit
            </Button>
            <Button variant="danger" size="sm" onClick={() => void remove(row.original)}>
              Delete
            </Button>
          </div>
        )
      });
    }
    return cols;
  }, [items.length, organizations, writable]);

  return (
    <PadlerShell>
      <PageHeader
        eyebrow="Shuttle"
        title="Booking entitlements"
        subtitle="Corridor/service entitlements granted to organisations"
        actions={
          <>
            <Button variant="secondary" onClick={() => void load()}>
              Refresh
            </Button>
            {writable ? (
              <Button variant="primary" onClick={openCreate}>
                New entitlement
              </Button>
            ) : null}
          </>
        }
      />

      {loading ? <StatePanel kind="loading" /> : null}
      {forbidden ? <StatePanel kind="forbidden" /> : null}
      {error && !forbidden ? <StatePanel kind="error" message={error} /> : null}
      {!loading && !forbidden && !error && items.length === 0 ? (
        <StatePanel kind="empty" message="No entitlements configured." />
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

      <Modal
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editing ? 'Edit entitlement' : 'New entitlement'}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void save()} disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save' : 'Create'}
            </Button>
          </>
        }
      >
        <form onSubmit={saveFromForm} className="space-y-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
            Organisation
            {organizations.length > 0 ? (
              <Select
                required
                value={form.organizationId}
                disabled={!!editing}
                onChange={(e) => setForm({ ...form, organizationId: e.target.value })}
              >
                <option value="">Select organisation…</option>
                {organizations.map((o) => (
                  <option key={o.organizationId} value={o.organizationId}>
                    {o.displayName ?? o.organizationId} ({o.organizationId})
                  </option>
                ))}
              </Select>
            ) : (
              <Input
                required
                className="font-mono"
                value={form.organizationId}
                onChange={(e) => setForm({ ...form, organizationId: e.target.value })}
                placeholder="Organisation ID"
              />
            )}
          </label>
          {organizations.length === 0 ? (
            <p className="text-xs text-slate-400">
              No organisations returned by the API — enter the organisation ID manually.
            </p>
          ) : null}
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
            Kind
            <Input
              required
              value={form.kind}
              onChange={(e) => setForm({ ...form, kind: e.target.value })}
              placeholder="e.g. FREEFORM, CORRIDOR, SERVICE"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
              Starts on
              <Input
                type="date"
                value={form.startsOn}
                onChange={(e) => setForm({ ...form, startsOn: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
              Ends on
              <Input
                type="date"
                value={form.endsOn}
                onChange={(e) => setForm({ ...form, endsOn: e.target.value })}
              />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
            Note
            <Textarea
              rows={2}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
            />
          </label>
        </form>
      </Modal>
    </PadlerShell>
  );
}
