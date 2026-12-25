import type { FleetVehicleOption, PriceEngineVehicleBase } from '@/lib/shuttle-types';

export const normVehicleType = (t?: string | null) => (t ?? '').trim().toUpperCase();

/** Effective price-engine code for a fleet row (matches shuttler {@code VehicleTypeCodes}). */
export function fleetVehicleTypeCode(v: FleetVehicleOption): string {
  const explicit = normVehicleType(v.vehicleType);
  if (explicit) return explicit;
  return v.capacity > 0 ? `SEATS_${v.capacity}` : 'DEFAULT';
}

/** Adds {@link PriceEngineVehicleBase} rows for fleet types not already in the config (local only until save). */
export function mergeFleetVehicleBaseRows(
  vehicleBases: PriceEngineVehicleBase[],
  fleet: FleetVehicleOption[]
): PriceEngineVehicleBase[] {
  const existing = new Set(vehicleBases.map((r) => normVehicleType(r.vehicleType)).filter(Boolean));
  const toAdd = new Map<string, string>();
  for (const v of fleet) {
    const code = fleetVehicleTypeCode(v);
    if (!code || code === 'DEFAULT') continue;
    if (existing.has(code) || toAdd.has(code)) continue;
    toAdd.set(code, `${v.capacity} seats`);
  }
  if (toAdd.size === 0) return vehicleBases;
  const rows = [...vehicleBases];
  for (const [vehicleType, capLabel] of toAdd) {
    rows.push({
      vehicleType,
      label: `Base (${capLabel})`,
      baseAmount: 0
    });
  }
  return rows;
}