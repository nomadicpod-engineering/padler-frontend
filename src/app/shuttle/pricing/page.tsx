'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { PadlerShell } from '@/app/components/PadlerShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { PageHeader, StatePanel } from '@/components/ui/page';
import {
  getShuttleCorridorCatalog,
  getShuttleFleetVehicles,
  getShuttlePriceEngine,
  updateShuttlePriceEngine
} from '@/lib/api/shuttle';
import { getAuthSession } from '@/lib/auth';
import type {
  CorridorCatalog,
  FleetVehicleOption,
  PriceEngineConfig,
  PriceEngineCorridorBase,
  PriceEngineFee,
  PriceEngineMode,
  PriceEngineVehicleBase
} from '@/lib/shuttle-types';
import { canAdminAll, type Role } from '@/lib/types';
import { fleetVehicleTypeCode, mergeFleetVehicleBaseRows, normVehicleType } from '@/lib/vehicle-base-rows';
import { cn, formatDateTime } from '@/lib/utils';

const MODES: { value: PriceEngineMode; label: string }[] = [
  { value: 'STANDARD', label: 'Standard' },
  { value: 'FREEFORM', label: 'Freeform' }
];

const emptyConfig = (mode: PriceEngineMode): PriceEngineConfig => ({
  currency: 'NGN',
  surgeMultiplier: 1,
  congestionMultiplier: 1,
  active: true,
  vehicleBases: [],
  corridorBases: [],
  fees: [],
  pricingMode: mode
});

const num = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const cellInput = 'h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-blue-600';

const normType = normVehicleType;

type CapacityTab = number | 'other';

export default function ShuttlePricingPage() {
  const [writable, setWritable] = useState(false);
  const [mode, setMode] = useState<PriceEngineMode>('STANDARD');
  const [config, setConfig] = useState<PriceEngineConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [fleetVehicles, setFleetVehicles] = useState<FleetVehicleOption[]>([]);
  const [corridorCatalog, setCorridorCatalog] = useState<CorridorCatalog | null>(null);
  const [capacityTab, setCapacityTab] = useState<CapacityTab | null>(null);
  const [corridorSearch, setCorridorSearch] = useState('');

  useEffect(() => {
    setWritable(canAdminAll(getAuthSession()?.designation as Role | undefined));
  }, []);

  const load = useCallback(async (m: PriceEngineMode) => {
    setLoading(true);
    setError(null);
    try {
      const data = await getShuttlePriceEngine(m);
      const base = { ...emptyConfig(m), ...data };
      setConfig(
        fleetVehicles.length > 0
          ? { ...base, vehicleBases: mergeFleetVehicleBaseRows(base.vehicleBases ?? [], fleetVehicles) }
          : base
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load price engine');
      setConfig(emptyConfig(m));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(mode);
  }, [mode, load]);

  useEffect(() => {
    if (fleetVehicles.length === 0) return;
    setConfig((c) => {
      if (!c) return c;
      const merged = mergeFleetVehicleBaseRows(c.vehicleBases ?? [], fleetVehicles);
      return merged === c.vehicleBases ? c : { ...c, vehicleBases: merged };
    });
  }, [fleetVehicles]);

  useEffect(() => {
    getShuttleFleetVehicles()
      .then(setFleetVehicles)
      .catch(() => setFleetVehicles([]));
    getShuttleCorridorCatalog(undefined, true)
      .then(setCorridorCatalog)
      .catch(() => setCorridorCatalog(null));
  }, []);

  const patch = (partial: Partial<PriceEngineConfig>) =>
    setConfig((c) => (c ? { ...c, ...partial } : c));

  const save = async () => {
    if (!config) return;
    setSaving(true);
    try {
      const saved = await updateShuttlePriceEngine(mode, {
        currency: config.currency,
        surgeMultiplier: config.surgeMultiplier,
        congestionMultiplier: config.congestionMultiplier,
        active: config.active,
        vehicleBases: config.vehicleBases,
        corridorBases: config.corridorBases,
        fees: config.fees
      });
      setConfig({ ...config, ...saved });
      toast.success('Price engine saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const setVehicleBase = (i: number, p: Partial<PriceEngineVehicleBase>) =>
    setConfig((c) =>
      c ? { ...c, vehicleBases: c.vehicleBases.map((v, idx) => (idx === i ? { ...v, ...p } : v)) } : c
    );
  const setCorridorBase = (i: number, p: Partial<PriceEngineCorridorBase>) =>
    setConfig((c) =>
      c ? { ...c, corridorBases: c.corridorBases.map((v, idx) => (idx === i ? { ...v, ...p } : v)) } : c
    );
  const setFee = (i: number, p: Partial<PriceEngineFee>) =>
    setConfig((c) => (c ? { ...c, fees: c.fees.map((f, idx) => (idx === i ? { ...f, ...p } : f)) } : c));

  const removeAt = <T,>(arr: T[], i: number) => arr.filter((_, idx) => idx !== i);

  // vehicleType -> distinct seat capacities observed in the active fleet
  const syncFleetTypeRows = () => {
    if (!config) return;
    const merged = mergeFleetVehicleBaseRows(config.vehicleBases ?? [], fleetVehicles);
    if (merged.length === config.vehicleBases.length) {
      toast.message('Every fleet vehicle type already has a base row');
      return;
    }
    patch({ vehicleBases: merged });
    toast.success('Added base rows for fleet vehicle types — set amounts and save');
  };

  const typeToCapacities = useMemo(() => {
    const map = new Map<string, Set<number>>();
    fleetVehicles.forEach((v) => {
      const type = fleetVehicleTypeCode(v);
      if (!type || !v.capacity) return;
      const set = map.get(type) ?? new Set<number>();
      set.add(v.capacity);
      map.set(type, set);
    });
    return map;
  }, [fleetVehicles]);

  const capacitiesFor = useCallback(
    (vehicleType: string) => typeToCapacities.get(normType(vehicleType)) ?? new Set<number>(),
    [typeToCapacities]
  );

  const capacityTabs = useMemo(() => {
    const set = new Set<number>();
    typeToCapacities.forEach((caps) => caps.forEach((c) => set.add(c)));
    return [...set].sort((a, b) => a - b);
  }, [typeToCapacities]);

  const hasUnmappedRows = useMemo(
    () =>
      !!config?.vehicleBases.some((v) => capacitiesFor(v.vehicleType).size === 0),
    [config, capacitiesFor]
  );

  const activeCapacityTab: CapacityTab =
    capacityTab !== null &&
    (capacityTab === 'other' ? hasUnmappedRows : capacityTabs.includes(capacityTab))
      ? capacityTab
      : capacityTabs[0] ?? 'other';

  const visibleVehicleBases = useMemo(
    () =>
      (config?.vehicleBases ?? [])
        .map((row, index) => ({ row, index }))
        .filter(({ row }) => {
          if (capacityTabs.length === 0) return true;
          const caps = capacitiesFor(row.vehicleType);
          if (activeCapacityTab === 'other') return caps.size === 0;
          return caps.has(activeCapacityTab);
        }),
    [config, capacityTabs, activeCapacityTab, capacitiesFor]
  );

  interface CorridorCardEntry {
    key: string;
    code: string;
    name?: string;
    origin?: string;
    destination?: string;
    inCatalog: boolean;
    baseIndex: number;
  }

  const corridorCards = useMemo(() => {
    const q = corridorSearch.trim().toLowerCase();
    const indexByCode = new Map<string, number>();
    (config?.corridorBases ?? []).forEach((row, i) => {
      const code = row.corridorCode?.trim();
      if (code && !indexByCode.has(code)) indexByCode.set(code, i);
    });
    const cards: CorridorCardEntry[] = [];
    const catalogCodes = new Set<string>();
    corridorCatalog?.zones?.forEach((z) =>
      z.corridors?.forEach((c) => {
        catalogCodes.add(c.code);
        cards.push({
          key: `cat:${c.code}`,
          code: c.code,
          name: c.name,
          origin: c.origin,
          destination: c.destination,
          inCatalog: true,
          baseIndex: indexByCode.get(c.code) ?? -1
        });
      })
    );
    (config?.corridorBases ?? []).forEach((row, i) => {
      const code = row.corridorCode?.trim() ?? '';
      if (code && catalogCodes.has(code) && indexByCode.get(code) === i) return;
      cards.push({
        key: `row:${i}`,
        code: row.corridorCode ?? '',
        inCatalog: false,
        baseIndex: i
      });
    });
    if (!q) return cards;
    return cards.filter((c) =>
      [c.code, c.name, c.origin, c.destination, `${c.origin ?? ''} ${c.destination ?? ''}`]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [config, corridorCatalog, corridorSearch]);

  const setCorridorBaseByCode = (code: string, patch: Partial<PriceEngineCorridorBase>) =>
    setConfig((c) => {
      if (!c) return c;
      const bases = [...c.corridorBases];
      const idx = bases.findIndex((r) => (r.corridorCode ?? '').trim() === code);
      if (idx >= 0) {
        bases[idx] = { ...bases[idx], ...patch };
      } else {
        bases.push({ corridorCode: code, baseAmount: 0, ...patch });
      }
      return { ...c, corridorBases: bases };
    });

  const capacityLabel = (caps: Set<number>) =>
    caps.size === 0 ? '—' : `${[...caps].sort((a, b) => a - b).join('/')} seats`;

  return (
    <PadlerShell>
      <PageHeader
        eyebrow="Shuttle"
        title="Price engine"
        subtitle={`Shuttle fare configuration${config?.updatedAt ? ` · last updated ${formatDateTime(config.updatedAt)}` : ''}`}
        actions={
          writable ? (
            <Button variant="primary" onClick={() => void save()} disabled={saving || loading || !config}>
              {saving ? 'Saving…' : 'Save changes'}
            </Button>
          ) : undefined
        }
      />

      <div className="mb-5 flex gap-2">
        {MODES.map((m) => (
          <button
            key={m.value}
            type="button"
            onClick={() => setMode(m.value)}
            className={cn(
              'rounded-full border px-4 py-1.5 text-sm font-semibold transition',
              mode === m.value
                ? 'border-blue-700 bg-blue-700 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            )}
          >
            {m.label}
          </button>
        ))}
      </div>

      {loading && !config ? <StatePanel kind="loading" skeleton="detail" /> : null}
      {error ? <StatePanel kind="error" message={error} /> : null}

      {config && !loading ? (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>General</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
                Currency
                <Input
                  className="h-9 w-28"
                  value={config.currency}
                  disabled={!writable}
                  onChange={(e) => patch({ currency: e.target.value.toUpperCase() })}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
                Surge multiplier
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  className="h-9 w-40"
                  value={config.surgeMultiplier}
                  disabled={!writable}
                  onChange={(e) => patch({ surgeMultiplier: num(e.target.value) })}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
                Congestion multiplier
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  className="h-9 w-44"
                  value={config.congestionMultiplier}
                  disabled={!writable}
                  onChange={(e) => patch({ congestionMultiplier: num(e.target.value) })}
                />
              </label>
              <button
                type="button"
                disabled={!writable}
                onClick={() => patch({ active: !config.active })}
                className="mb-0.5"
              >
                <Badge tone={config.active ? 'success' : 'neutral'}>
                  {config.active ? 'Active' : 'Inactive'}
                </Badge>
              </button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between gap-3">
              <CardTitle>Vehicle base fares</CardTitle>
              {writable ? (
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={syncFleetTypeRows}>
                    Add fleet types
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      patch({
                        vehicleBases: [
                          ...config.vehicleBases,
                          { vehicleType: '', label: '', baseAmount: 0 }
                        ]
                      })
                    }
                  >
                    Custom row
                  </Button>
                </div>
              ) : null}
            </CardHeader>
            <p className="px-6 pb-2 text-xs text-slate-500">
              Match <span className="font-mono">vehicle_type</span> on fleet buses (default{' '}
              <span className="font-mono">SEATS_&lt;capacity&gt;</span>, e.g. SEATS_21). One row per
              type in each engine mode (Standard / Freeform).
            </p>
            <CardContent className="space-y-3">
              {capacityTabs.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {capacityTabs.map((cap) => (
                    <button
                      key={cap}
                      type="button"
                      onClick={() => setCapacityTab(cap)}
                      className={cn(
                        'rounded-full border px-3.5 py-1 text-xs font-semibold transition',
                        activeCapacityTab === cap
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      )}
                    >
                      {cap} seats
                    </button>
                  ))}
                  {hasUnmappedRows ? (
                    <button
                      type="button"
                      onClick={() => setCapacityTab('other')}
                      className={cn(
                        'rounded-full border px-3.5 py-1 text-xs font-semibold transition',
                        activeCapacityTab === 'other'
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      )}
                    >
                      Other
                    </button>
                  ) : null}
                </div>
              ) : null}

              <div className="max-h-80 space-y-2 overflow-auto">
                {visibleVehicleBases.map(({ row, index }) => (
                  <div
                    key={index}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2"
                  >
                    <input
                      className={cn(cellInput, 'w-32')}
                      placeholder="SEATS_21"
                      list="shuttle-vehicle-type-suggestions"
                      value={row.vehicleType}
                      disabled={!writable}
                      onChange={(e) => setVehicleBase(index, { vehicleType: e.target.value.toUpperCase() })}
                    />
                    <input
                      className={cn(cellInput, 'min-w-40 flex-1')}
                      placeholder="Label"
                      value={row.label}
                      disabled={!writable}
                      onChange={(e) => setVehicleBase(index, { label: e.target.value })}
                    />
                    <Badge tone="neutral">{capacityLabel(capacitiesFor(row.vehicleType))}</Badge>
                    <input
                      type="number"
                      className={cn(cellInput, 'w-32')}
                      placeholder="Base fare"
                      value={row.baseAmount}
                      disabled={!writable}
                      onChange={(e) => setVehicleBase(index, { baseAmount: num(e.target.value) })}
                    />
                    {writable ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          patch({ vehicleBases: removeAt(config.vehicleBases, index) })
                        }
                      >
                        Remove
                      </Button>
                    ) : null}
                  </div>
                ))}
                <datalist id="shuttle-vehicle-type-suggestions">
                  {[...new Set(fleetVehicles.map((v) => fleetVehicleTypeCode(v)))].map((t) => (
                    <option key={t} value={t} />
                  ))}
                  <option value="BUS" />
                  <option value="MINIBUS" />
                  <option value="COASTER" />
                  <option value="DEFAULT" />
                </datalist>
                {visibleVehicleBases.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-400">
                    {capacityTabs.length > 0
                      ? 'No vehicle bases for this capacity.'
                      : 'No vehicle bases configured.'}
                  </p>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between gap-3">
              <CardTitle>Corridor base fares</CardTitle>
              {writable ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    patch({
                      corridorBases: [...config.corridorBases, { corridorCode: '', baseAmount: 0 }]
                    })
                  }
                >
                  Add
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-3">
              <input
                type="search"
                className="min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm shadow-sm outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                placeholder="Search by corridor code or origin → destination"
                value={corridorSearch}
                onChange={(e) => setCorridorSearch(e.target.value)}
              />
              {corridorCatalog === null ? (
                <p className="text-xs text-amber-600">
                  Corridor catalog unavailable — only configured corridor bases are shown.
                </p>
              ) : null}
              <div className="grid max-h-96 gap-3 overflow-auto pr-1 sm:grid-cols-2 xl:grid-cols-3">
                {corridorCards.map((card) => {
                  const row = card.baseIndex >= 0 ? config?.corridorBases[card.baseIndex] : undefined;
                  return (
                    <div
                      key={card.key}
                      className="flex flex-col rounded-xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {card.inCatalog ? (
                            <div className="px-1 py-0.5 font-mono text-xs font-bold tracking-wide text-slate-800">
                              {card.code}
                            </div>
                          ) : (
                            <input
                              className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 font-mono text-xs font-bold tracking-wide text-slate-800 outline-none transition hover:border-slate-200 focus:border-blue-600 focus:bg-white"
                              value={card.code}
                              placeholder="Corridor code"
                              disabled={!writable}
                              onChange={(e) =>
                                setCorridorBase(card.baseIndex, { corridorCode: e.target.value })
                              }
                            />
                          )}
                          <div className="mt-0.5 truncate px-1 text-sm text-slate-600">
                            {card.inCatalog
                              ? `${card.origin ?? '—'} → ${card.destination ?? '—'}`
                              : 'Not in corridor catalog'}
                          </div>
                        </div>
                        {writable && row ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              patch({ corridorBases: removeAt(config.corridorBases, card.baseIndex) })
                            }
                          >
                            Remove
                          </Button>
                        ) : null}
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-500">Base fare</span>
                        <input
                          type="number"
                          className={cn(cellInput, 'w-32')}
                          value={row ? row.baseAmount : ''}
                          placeholder="Not set"
                          disabled={!writable}
                          onChange={(e) =>
                            card.inCatalog
                              ? setCorridorBaseByCode(card.code, {
                                  baseAmount: num(e.target.value)
                                })
                              : setCorridorBase(card.baseIndex, {
                                  baseAmount: num(e.target.value)
                                })
                          }
                        />
                        {row ? null : (
                          <span className="text-[11px] text-slate-400">no base fare</span>
                        )}
                      </div>
                    </div>
                  );
                })}
                {corridorCards.length === 0 ? (
                  <p className="col-span-full py-6 text-center text-sm text-slate-400">
                    {corridorSearch.trim()
                      ? 'No corridors match your search.'
                      : corridorCatalog === null
                        ? 'Corridor catalog unavailable.'
                        : 'No corridors in catalog.'}
                  </p>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Fees</CardTitle>
              {writable ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    patch({ fees: [...config.fees, { code: '', label: '', amount: 0, enabled: true }] })
                  }
                >
                  Add
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="max-h-72 overflow-auto p-0 [&_th]:sticky [&_th]:top-0 [&_th]:bg-white [&_th]:z-10">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
                    <th className="px-4 py-2">Code</th>
                    <th className="px-4 py-2">Label</th>
                    <th className="px-4 py-2">Amount</th>
                    <th className="px-4 py-2">Enabled</th>
                    {writable ? <th className="px-4 py-2" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {config.fees.map((f, i) => (
                    <tr key={i} className="border-b border-slate-50">
                      <td className="px-4 py-2">
                        <input
                          className={cellInput}
                          value={f.code}
                          disabled={!writable}
                          onChange={(e) => setFee(i, { code: e.target.value })}
                        />
                      </td>
                      <td className="px-4 py-2">
                        <input
                          className={cellInput}
                          value={f.label}
                          disabled={!writable}
                          onChange={(e) => setFee(i, { label: e.target.value })}
                        />
                      </td>
                      <td className="px-4 py-2">
                        <input
                          type="number"
                          className={cn(cellInput, 'w-32')}
                          value={f.amount}
                          disabled={!writable}
                          onChange={(e) => setFee(i, { amount: num(e.target.value) })}
                        />
                      </td>
                      <td className="px-4 py-2">
                        <input
                          type="checkbox"
                          checked={f.enabled}
                          disabled={!writable}
                          onChange={(e) => setFee(i, { enabled: e.target.checked })}
                        />
                      </td>
                      {writable ? (
                        <td className="px-4 py-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => patch({ fees: removeAt(config.fees, i) })}
                          >
                            Remove
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                  {config.fees.length === 0 ? (
                    <tr>
                      <td
                        colSpan={writable ? 5 : 4}
                        className="px-4 py-6 text-center text-sm text-slate-400"
                      >
                        No fees configured.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </PadlerShell>
  );
}
