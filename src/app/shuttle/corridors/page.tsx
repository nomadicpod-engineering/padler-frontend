'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PadlerShell } from '@/app/components/PadlerShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { PageHeader, StatePanel } from '@/components/ui/page';
import {
  createShuttleCorridor,
  deleteShuttleCorridor,
  getShuttleCorridorCatalog,
  importShuttleCorridors,
  listAllShuttleStops,
  setShuttleCorridorActive,
  updateShuttleCorridor
} from '@/lib/api/shuttle';
import { getAuthSession } from '@/lib/auth';
import type {
  CorridorCatalog,
  CorridorWrite,
  ShuttleCorridor,
  ShuttleStop
} from '@/lib/shuttle-types';
import { canAdminAll, type Role } from '@/lib/types';
import { cn } from '@/lib/utils';

interface WaypointForm {
  label: string;
  stopId: string;
  fareAmount: string;
}

interface CorridorForm {
  code: string;
  name: string;
  zonePrefix: string;
  zoneName: string;
  city: string;
  active: boolean;
  waypoints: WaypointForm[];
}

const emptyForm: CorridorForm = {
  code: '',
  name: '',
  zonePrefix: '',
  zoneName: '',
  city: '',
  active: true,
  waypoints: []
};

const cellInput =
  'h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-blue-600 disabled:bg-slate-50';

export default function ShuttleCorridorsPage() {
  const [writable, setWritable] = useState(false);
  const [catalog, setCatalog] = useState<CorridorCatalog | null>(null);
  const [includeInactive, setIncludeInactive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [stops, setStops] = useState<ShuttleStop[]>([]);
  const [openZones, setOpenZones] = useState<Record<string, boolean>>({});

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ShuttleCorridor | null>(null);
  const [form, setForm] = useState<CorridorForm>(emptyForm);
  const [saving, setSaving] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importJson, setImportJson] = useState('');
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    setWritable(canAdminAll(getAuthSession()?.designation as Role | undefined));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const [cat, stopList] = await Promise.all([
        getShuttleCorridorCatalog(undefined, includeInactive),
        listAllShuttleStops().catch(() => [] as ShuttleStop[])
      ]);
      setCatalog(cat);
      setStops(stopList);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load corridors');
      if ((e as { status?: number })?.status === 403) setForbidden(true);
    } finally {
      setLoading(false);
    }
  }, [includeInactive]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (catalog) {
      setOpenZones((prev) => {
        const next = { ...prev };
        for (const z of catalog.zones) {
          if (next[z.codePrefix] === undefined) next[z.codePrefix] = catalog.zones.length <= 3;
        }
        return next;
      });
    }
  }, [catalog]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEdit = (c: ShuttleCorridor) => {
    setEditing(c);
    setForm({
      code: c.code,
      name: c.name,
      zonePrefix: '',
      zoneName: '',
      city: '',
      active: c.active,
      waypoints: c.waypoints.map((w) => ({
        label: w.label,
        stopId: w.stopId != null ? String(w.stopId) : '',
        fareAmount: w.fareAmount != null ? String(w.fareAmount) : ''
      }))
    });
    setDialogOpen(true);
  };

  const setWaypoint = (i: number, patch: Partial<WaypointForm>) =>
    setForm((f) => ({
      ...f,
      waypoints: f.waypoints.map((w, idx) => (idx === i ? { ...w, ...patch } : w))
    }));

  const save = async () => {
    if (!form.code.trim() || !form.name.trim() || !form.zonePrefix.trim()) {
      toast.warning('Code, name and zone prefix are required');
      return;
    }
    const body: CorridorWrite = {
      code: form.code.trim(),
      name: form.name.trim(),
      zonePrefix: form.zonePrefix.trim(),
      zoneName: form.zoneName.trim() || undefined,
      city: form.city.trim() || undefined,
      active: form.active,
      waypoints: form.waypoints
        .filter((w) => w.label.trim())
        .map((w) => ({
          label: w.label.trim(),
          stopId: w.stopId ? Number(w.stopId) : undefined,
          fareAmount: w.fareAmount ? Number(w.fareAmount) : undefined
        }))
    };
    setSaving(true);
    try {
      if (editing) await updateShuttleCorridor(editing.code, body);
      else await createShuttleCorridor(body);
      toast.success(editing ? 'Corridor updated' : 'Corridor created');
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

  const toggleActive = async (c: ShuttleCorridor) => {
    try {
      await setShuttleCorridorActive(c.code, !c.active);
      toast.success(c.active ? `${c.code} deactivated` : `${c.code} activated`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const remove = async (c: ShuttleCorridor) => {
    if (!window.confirm(`Delete corridor ${c.code}?`)) return;
    try {
      await deleteShuttleCorridor(c.code);
      toast.success('Corridor deleted');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const runImport = async () => {
    let doc: unknown;
    try {
      doc = JSON.parse(importJson);
    } catch {
      toast.warning('Import payload is not valid JSON');
      return;
    }
    setImporting(true);
    try {
      const res = await importShuttleCorridors(doc);
      toast.success(`Import complete — ${res.upserted} corridors across ${res.zones} zones`);
      setImportOpen(false);
      setImportJson('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  return (
    <PadlerShell>
      <PageHeader
        eyebrow="Shuttle"
        title="Corridor catalog"
        subtitle={
          catalog
            ? `Version ${catalog.version} · shared across shuttle operators`
            : 'Shuttle corridor definitions shared across operators'
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => void load()}>
              Refresh
            </Button>
            {writable ? (
              <>
                <Button variant="secondary" onClick={() => setImportOpen(true)}>
                  Import JSON
                </Button>
                <Button variant="primary" onClick={openCreate}>
                  <Plus size={16} /> New corridor
                </Button>
              </>
            ) : null}
          </>
        }
      />

      <button
        type="button"
        onClick={() => setIncludeInactive((v) => !v)}
        className="mb-4"
      >
        <Badge tone="info">
          {includeInactive ? 'Showing active + inactive' : 'Showing active only'}
        </Badge>
      </button>

      {loading ? <StatePanel kind="loading" skeleton="cards" /> : null}
      {forbidden ? <StatePanel kind="forbidden" /> : null}
      {error && !forbidden ? <StatePanel kind="error" message={error} /> : null}
      {!loading && !forbidden && !error && (!catalog || catalog.zones.length === 0) ? (
        <StatePanel kind="empty" message="No corridors in the catalog." />
      ) : null}

      {!loading && !forbidden && !error && catalog && catalog.zones.length > 0 ? (
        <div className="space-y-3">
          {catalog.zones.map((zone) => {
            const open = openZones[zone.codePrefix] ?? catalog.zones.length <= 3;
            return (
              <Card key={zone.codePrefix} className="overflow-hidden p-0">
                <button
                  type="button"
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50"
                  onClick={() =>
                    setOpenZones((prev) => ({ ...prev, [zone.codePrefix]: !open }))
                  }
                >
                  {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  <span className="font-semibold">{zone.name}</span>
                  <Badge tone="neutral">{zone.codePrefix}</Badge>
                  {zone.city ? <span className="text-sm text-slate-500">{zone.city}</span> : null}
                  <span className="ml-auto text-sm text-slate-500">
                    {zone.corridors.length} corridors
                  </span>
                </button>
                {open ? (
                  <div className="max-h-[26rem] overflow-auto border-t border-slate-100">
                    <table className="w-full text-sm [&_th]:sticky [&_th]:top-0 [&_th]:bg-white [&_th]:z-10">
                      <thead>
                        <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
                          <th className="px-4 py-2">Code</th>
                          <th className="px-4 py-2">Name</th>
                          <th className="px-4 py-2">Route</th>
                          <th className="px-4 py-2">Waypoints</th>
                          <th className="px-4 py-2">Operators</th>
                          <th className="px-4 py-2">Status</th>
                          {writable ? <th className="px-4 py-2 text-right">Actions</th> : null}
                        </tr>
                      </thead>
                      <tbody>
                        {zone.corridors.map((c) => (
                          <tr key={c.code} className="border-b border-slate-50 hover:bg-slate-50/60">
                            <td className="px-4 py-2 font-mono text-xs font-semibold">
                              {c.code}
                            </td>
                            <td className="px-4 py-2">{c.name}</td>
                            <td className="px-4 py-2 text-slate-600">
                              {c.origin || c.destination
                                ? `${c.origin ?? '—'} → ${c.destination ?? '—'}`
                                : '—'}
                            </td>
                            <td className="px-4 py-2 tabular-nums">{c.waypoints.length}</td>
                            <td className="px-4 py-2 tabular-nums">{c.activatedOperatorCount}</td>
                            <td className="px-4 py-2">
                              <Badge tone={c.active ? 'success' : 'neutral'}>
                                {c.active ? 'Active' : 'Inactive'}
                              </Badge>
                            </td>
                            {writable ? (
                              <td className="px-4 py-2">
                                <div className="flex items-center justify-end gap-1.5">
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => void toggleActive(c)}
                                  >
                                    {c.active ? 'Deactivate' : 'Activate'}
                                  </Button>
                                  <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
                                    Edit
                                  </Button>
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    onClick={() => void remove(c)}
                                  >
                                    Delete
                                  </Button>
                                </div>
                              </td>
                            ) : null}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      ) : null}

      <Modal
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editing ? `Edit corridor ${editing.code}` : 'New corridor'}
        size="lg"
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
        <form onSubmit={saveFromForm} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
              Code
              <Input
                required
                className="font-mono"
                value={form.code}
                disabled={!!editing}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="e.g. LAG-MDL-001"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
              Name
              <Input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
              Zone prefix
              <Input
                required
                className="font-mono"
                value={form.zonePrefix}
                disabled={!!editing}
                onChange={(e) => setForm({ ...form, zonePrefix: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
              Zone name
              <Input
                value={form.zoneName}
                onChange={(e) => setForm({ ...form, zoneName: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
              City
              <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </label>
          </div>
          <div className="flex items-center gap-2">
            <input
              id="corridor-active"
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
            <label htmlFor="corridor-active" className="text-sm text-slate-600">
              Active
            </label>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Waypoints
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    waypoints: [...f.waypoints, { label: '', stopId: '', fareAmount: '' }]
                  }))
                }
              >
                <Plus size={14} /> Add waypoint
              </Button>
            </div>
            {form.waypoints.length === 0 ? (
              <p className="text-sm text-slate-400">No waypoints yet.</p>
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {form.waypoints.map((w, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      className={cn(cellInput, 'flex-1')}
                      placeholder="Label"
                      value={w.label}
                      onChange={(e) => setWaypoint(i, { label: e.target.value })}
                    />
                    <Select
                      className="h-9 min-w-[200px]"
                      value={w.stopId}
                      onChange={(e) => setWaypoint(i, { stopId: e.target.value })}
                    >
                      <option value="">— none —</option>
                      {stops.map((s) => (
                        <option key={s.id} value={String(s.id)}>
                          {s.name}
                          {s.city ? ` (${s.city})` : ''}
                        </option>
                      ))}
                    </Select>
                    <input
                      type="number"
                      className={cn(cellInput, 'w-28')}
                      placeholder="Fare"
                      value={w.fareAmount}
                      onChange={(e) => setWaypoint(i, { fareAmount: e.target.value })}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          waypoints: f.waypoints.filter((_, idx) => idx !== i)
                        }))
                      }
                    >
                      <Trash2 size={16} />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>
      </Modal>

      <Modal
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Import corridor catalog"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void runImport()}
              disabled={importing || !importJson.trim()}
            >
              {importing ? 'Importing…' : 'Import'}
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-500">
          Paste the corridor catalog JSON document. Existing corridors are upserted.
        </p>
        <textarea
          className="h-72 w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-xs outline-none focus:border-blue-600"
          value={importJson}
          onChange={(e) => setImportJson(e.target.value)}
          placeholder='{"version": "...", "zones": [...]}'
        />
      </Modal>
    </PadlerShell>
  );
}
