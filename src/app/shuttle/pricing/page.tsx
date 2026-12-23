'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { PadlerShell } from '@/app/components/PadlerShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { PageHeader, StatePanel } from '@/components/ui/page';
import { getShuttlePriceEngine, updateShuttlePriceEngine } from '@/lib/api/shuttle';
import { getAuthSession } from '@/lib/auth';
import type {
  PriceEngineConfig,
  PriceEngineCorridorBase,
  PriceEngineFee,
  PriceEngineMode,
  PriceEngineVehicleBase
} from '@/lib/shuttle-types';
import { canAdminAll, type Role } from '@/lib/types';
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

export default function ShuttlePricingPage() {
  const [writable, setWritable] = useState(false);
  const [mode, setMode] = useState<PriceEngineMode>('STANDARD');
  const [config, setConfig] = useState<PriceEngineConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setWritable(canAdminAll(getAuthSession()?.designation as Role | undefined));
  }, []);

  const load = useCallback(async (m: PriceEngineMode) => {
    setLoading(true);
    setError(null);
    try {
      const data = await getShuttlePriceEngine(m);
      setConfig({ ...emptyConfig(m), ...data });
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
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Vehicle base fares</CardTitle>
              {writable ? (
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
                  Add
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="max-h-72 overflow-auto p-0 [&_th]:sticky [&_th]:top-0 [&_th]:bg-white [&_th]:z-10">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
                    <th className="px-4 py-2">Vehicle type</th>
                    <th className="px-4 py-2">Label</th>
                    <th className="px-4 py-2">Base amount</th>
                    {writable ? <th className="px-4 py-2" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {config.vehicleBases.map((v, i) => (
                    <tr key={i} className="border-b border-slate-50">
                      <td className="px-4 py-2">
                        <input
                          className={cellInput}
                          value={v.vehicleType}
                          disabled={!writable}
                          onChange={(e) => setVehicleBase(i, { vehicleType: e.target.value })}
                        />
                      </td>
                      <td className="px-4 py-2">
                        <input
                          className={cellInput}
                          value={v.label}
                          disabled={!writable}
                          onChange={(e) => setVehicleBase(i, { label: e.target.value })}
                        />
                      </td>
                      <td className="px-4 py-2">
                        <input
                          type="number"
                          className={cn(cellInput, 'w-32')}
                          value={v.baseAmount}
                          disabled={!writable}
                          onChange={(e) => setVehicleBase(i, { baseAmount: num(e.target.value) })}
                        />
                      </td>
                      {writable ? (
                        <td className="px-4 py-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              patch({ vehicleBases: removeAt(config.vehicleBases, i) })
                            }
                          >
                            Remove
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                  {config.vehicleBases.length === 0 ? (
                    <tr>
                      <td
                        colSpan={writable ? 4 : 3}
                        className="px-4 py-6 text-center text-sm text-slate-400"
                      >
                        No vehicle bases configured.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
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
            <CardContent className="max-h-72 overflow-auto p-0 [&_th]:sticky [&_th]:top-0 [&_th]:bg-white [&_th]:z-10">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
                    <th className="px-4 py-2">Corridor code</th>
                    <th className="px-4 py-2">Base amount</th>
                    {writable ? <th className="px-4 py-2" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {config.corridorBases.map((v, i) => (
                    <tr key={i} className="border-b border-slate-50">
                      <td className="px-4 py-2">
                        <input
                          className={cellInput}
                          value={v.corridorCode}
                          disabled={!writable}
                          onChange={(e) => setCorridorBase(i, { corridorCode: e.target.value })}
                        />
                      </td>
                      <td className="px-4 py-2">
                        <input
                          type="number"
                          className={cn(cellInput, 'w-32')}
                          value={v.baseAmount}
                          disabled={!writable}
                          onChange={(e) => setCorridorBase(i, { baseAmount: num(e.target.value) })}
                        />
                      </td>
                      {writable ? (
                        <td className="px-4 py-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              patch({ corridorBases: removeAt(config.corridorBases, i) })
                            }
                          >
                            Remove
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                  {config.corridorBases.length === 0 ? (
                    <tr>
                      <td
                        colSpan={writable ? 3 : 2}
                        className="px-4 py-6 text-center text-sm text-slate-400"
                      >
                        No corridor bases configured.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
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
