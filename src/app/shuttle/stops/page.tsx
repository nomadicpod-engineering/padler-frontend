'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { DataTableColumn } from '@/components/ui/data-table';
import { PadlerShell } from '@/app/components/PadlerShell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable, serialColumn } from '@/components/ui/data-table';
import { Input } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { FilterBar, PageHeader, Pagination, StatePanel } from '@/components/ui/page';
import {
  archiveShuttleStop,
  createShuttleStop,
  listShuttleStops,
  updateShuttleStop
} from '@/lib/api/shuttle';
import { getAuthSession } from '@/lib/auth';
import type { ShuttleStop, ShuttleStopWrite } from '@/lib/shuttle-types';
import { canAdminAll, type Role } from '@/lib/types';

const PAGE_SIZE = 20;

interface StopForm {
  name: string;
  city: string;
  lat: string;
  lng: string;
  landmark: string;
}

const emptyForm: StopForm = { name: '', city: '', lat: '', lng: '', landmark: '' };

export default function ShuttleStopsPage() {
  const [writable, setWritable] = useState(false);
  const [items, setItems] = useState<ShuttleStop[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(0);
  const [city, setCity] = useState('');
  const [appliedCity, setAppliedCity] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ShuttleStop | null>(null);
  const [form, setForm] = useState<StopForm>(emptyForm);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setWritable(canAdminAll(getAuthSession()?.designation as Role | undefined));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const res = await listShuttleStops(page, PAGE_SIZE, appliedCity || undefined);
      setItems(res.content);
      setTotal(res.totalElements);
      setTotalPages(res.totalPages);
    } catch (e) {
      setItems([]);
      setError(e instanceof Error ? e.message : 'Failed to load stops');
      if ((e as { status?: number })?.status === 403) setForbidden(true);
    } finally {
      setLoading(false);
    }
  }, [appliedCity, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEdit = (s: ShuttleStop) => {
    setEditing(s);
    setForm({ name: s.name, city: s.city ?? '', lat: '', lng: '', landmark: s.landmark ?? '' });
    setDialogOpen(true);
  };

  const save = async () => {
    if (!form.name.trim()) {
      toast.warning('Stop name is required');
      return;
    }
    const body: ShuttleStopWrite = {
      name: form.name.trim(),
      city: form.city.trim() || undefined,
      lat: form.lat ? Number(form.lat) : undefined,
      lng: form.lng ? Number(form.lng) : undefined,
      landmark: form.landmark.trim() || undefined
    };
    setSaving(true);
    try {
      if (editing) await updateShuttleStop(editing.id, body);
      else await createShuttleStop(body);
      toast.success(editing ? 'Stop updated' : 'Stop created');
      setDialogOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const archive = async (s: ShuttleStop) => {
    if (!window.confirm(`Archive stop "${s.name}"?`)) return;
    try {
      await archiveShuttleStop(s.id);
      toast.success('Stop archived');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Archive failed');
    }
  };

  const columns = useMemo<DataTableColumn<ShuttleStop>[]>(() => {
    const cols: DataTableColumn<ShuttleStop>[] = [
      serialColumn<ShuttleStop>({ page, pageSize: PAGE_SIZE }),
      { header: 'Name', accessorKey: 'name' },
      { header: 'City', accessorKey: 'city', cell: ({ row }) => row.original.city ?? '—' },
      {
        header: 'Landmark',
        accessorKey: 'landmark',
        cell: ({ row }) => row.original.landmark ?? '—'
      }
    ];
    if (writable) {
      cols.push({
        header: 'Actions',
        id: 'actions',
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <Button variant="ghost" size="sm" onClick={() => openEdit(row.original)}>
              Edit
            </Button>
            <Button variant="danger" size="sm" onClick={() => void archive(row.original)}>
              Archive
            </Button>
          </div>
        )
      });
    }
    return cols;
  }, [page, writable]);

  return (
    <PadlerShell>
      <PageHeader
        eyebrow="Shuttle"
        title="Stops"
        subtitle={`${total} pickup and drop-off points used by corridors`}
        actions={
          <>
            <Button variant="secondary" onClick={() => void load()}>
              Refresh
            </Button>
            {writable ? (
              <Button variant="primary" onClick={openCreate}>
                New stop
              </Button>
            ) : null}
          </>
        }
      />

      <FilterBar
        onSubmit={() => {
          setPage(0);
          setAppliedCity(city.trim());
        }}
      >
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
          Filter by city
          <input
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-600"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="e.g. Lagos"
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
        <StatePanel kind="empty" message="No stops found." />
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
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editing ? `Edit stop — ${editing.name}` : 'New stop'}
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
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          className="space-y-3"
        >
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
            Name
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
              City
              <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
              Landmark
              <Input
                value={form.landmark}
                onChange={(e) => setForm({ ...form, landmark: e.target.value })}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
              Latitude
              <Input
                type="number"
                step="any"
                value={form.lat}
                onChange={(e) => setForm({ ...form, lat: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
              Longitude
              <Input
                type="number"
                step="any"
                value={form.lng}
                onChange={(e) => setForm({ ...form, lng: e.target.value })}
              />
            </label>
          </div>
        </form>
      </Modal>
    </PadlerShell>
  );
}
