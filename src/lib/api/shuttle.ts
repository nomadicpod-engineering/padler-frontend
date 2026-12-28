import axios from 'axios';
import { padlerApi } from '../axios-client';
import { PadlerApiError } from '../api';
import type {
  CorridorCatalog,
  CorridorImportResult,
  CorridorWrite,
  EntitlementWrite,
  FleetVehicleOption,
  PriceEngineConfig,
  PriceEngineMode,
  ShuttleBooking,
  ShuttleBookingDetail,
  ShuttleBookingFilters,
  ShuttleCorridor,
  ShuttleEntitlement,
  ShuttleGuestEvent,
  ShuttleOperator,
  ShuttleOrganization,
  ShuttlePageResponse,
  ShuttleStop,
  ShuttleStopWrite
} from '../shuttle-types';

const BASE = '/api/v1/admin/shuttle';

type PadlerEnvelope<T> = {
  success?: boolean;
  message?: string;
  detail?: string;
  data?: T;
  statusCode?: number;
};

async function unwrap<T>(promise: Promise<{ data: PadlerEnvelope<T> }>): Promise<T> {
  try {
    const { data: json } = await promise;
    if (json?.success === false) {
      throw new PadlerApiError(json?.message ?? json?.detail ?? 'Shuttle request failed');
    }
    return json?.data as T;
  } catch (e) {
    if (e instanceof PadlerApiError) throw e;
    if (axios.isAxiosError(e)) {
      const data = e.response?.data as { message?: string; detail?: string } | undefined;
      throw new PadlerApiError(
        data?.message ?? data?.detail ?? e.message ?? 'Shuttle request failed',
        e.response?.status
      );
    }
    if (e instanceof Error) throw new PadlerApiError(e.message);
    throw new PadlerApiError('Shuttle request failed');
  }
}

function pageParams(page: number, size: number, extra?: Record<string, string | number | boolean | undefined>) {
  const params: Record<string, string | number | boolean | undefined> = { page, size, ...extra };
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
  );
}

// --- Operators ---

export function listShuttleOperators(q: string, page: number, size: number, sort?: string) {
  return unwrap(
    padlerApi.get<PadlerEnvelope<ShuttlePageResponse<ShuttleOperator>>>(`${BASE}/operators`, {
      params: pageParams(page, size, { q, sort })
    })
  );
}

export function getShuttleOperator(id: number) {
  return unwrap(padlerApi.get<PadlerEnvelope<ShuttleOperator>>(`${BASE}/operators/${id}`));
}

export function approveShuttleOperatorKyb(id: number) {
  return unwrap(
    padlerApi.post<PadlerEnvelope<ShuttleOperator>>(`${BASE}/operators/${id}/kyb/approve`)
  );
}

export function goLiveShuttleOperator(id: number) {
  return unwrap(padlerApi.post<PadlerEnvelope<ShuttleOperator>>(`${BASE}/operators/${id}/go-live`));
}

export function setShuttleOperatorSuspended(id: number, suspend: boolean) {
  return unwrap(
    padlerApi.post<PadlerEnvelope<ShuttleOperator>>(
      `${BASE}/operators/${id}/${suspend ? 'suspend' : 'unsuspend'}`
    )
  );
}

// --- Bookings ---

export function listShuttleBookings(filters: ShuttleBookingFilters) {
  return unwrap(
    padlerApi.get<PadlerEnvelope<ShuttlePageResponse<ShuttleBooking>>>(`${BASE}/bookings`, {
      params: pageParams(filters.page ?? 0, filters.size ?? 20, {
        status: filters.status,
        operatorId: filters.operatorId,
        corridorCode: filters.corridorCode,
        organizationId: filters.organizationId,
        riderUserId: filters.riderUserId,
        serviceDateFrom: filters.serviceDateFrom,
        serviceDateTo: filters.serviceDateTo,
        sort: filters.sort
      })
    })
  );
}

export function getShuttleBooking(code: string) {
  return unwrap(
    padlerApi.get<PadlerEnvelope<ShuttleBookingDetail>>(
      `${BASE}/bookings/${encodeURIComponent(code)}`
    )
  );
}

export function cancelShuttleBooking(code: string) {
  return unwrap(
    padlerApi.post<PadlerEnvelope<ShuttleBookingDetail>>(
      `${BASE}/bookings/${encodeURIComponent(code)}/cancel`
    )
  );
}

// --- Stops ---

export function listShuttleStops(page: number, size: number, city?: string, zone?: string, sort?: string) {
  return unwrap(
    padlerApi.get<PadlerEnvelope<ShuttlePageResponse<ShuttleStop>>>(`${BASE}/stops`, {
      params: pageParams(page, size, { city, zone, sort })
    })
  );
}

export async function listAllShuttleStops(size = 500): Promise<ShuttleStop[]> {
  const res = await listShuttleStops(0, size);
  return res.content;
}

export function createShuttleStop(body: ShuttleStopWrite) {
  return unwrap(padlerApi.post<PadlerEnvelope<ShuttleStop>>(`${BASE}/stops`, body));
}

export function updateShuttleStop(id: number, body: ShuttleStopWrite) {
  return unwrap(padlerApi.put<PadlerEnvelope<ShuttleStop>>(`${BASE}/stops/${id}`, body));
}

export function archiveShuttleStop(id: number) {
  return unwrap(padlerApi.post<PadlerEnvelope<ShuttleStop>>(`${BASE}/stops/${id}/archive`));
}

// --- Corridor catalog ---

export function getShuttleCorridorCatalog(zonePrefix?: string, includeInactive = false) {
  return unwrap(
    padlerApi.get<PadlerEnvelope<CorridorCatalog>>(`${BASE}/corridors`, {
      params: { zonePrefix, includeInactive }
    })
  );
}

export function getShuttleCorridor(code: string) {
  return unwrap(
    padlerApi.get<PadlerEnvelope<ShuttleCorridor>>(`${BASE}/corridors/${encodeURIComponent(code)}`)
  );
}

export function createShuttleCorridor(body: CorridorWrite) {
  return unwrap(padlerApi.post<PadlerEnvelope<ShuttleCorridor>>(`${BASE}/corridors`, body));
}

export function updateShuttleCorridor(code: string, body: CorridorWrite) {
  return unwrap(
    padlerApi.put<PadlerEnvelope<ShuttleCorridor>>(`${BASE}/corridors/${encodeURIComponent(code)}`, body)
  );
}

export function setShuttleCorridorActive(code: string, active: boolean) {
  return unwrap(
    padlerApi.put<PadlerEnvelope<ShuttleCorridor>>(`${BASE}/corridors/${encodeURIComponent(code)}/active`, null, {
      params: { active }
    })
  );
}

export function deleteShuttleCorridor(code: string) {
  return unwrap(
    padlerApi.delete<PadlerEnvelope<void>>(`${BASE}/corridors/${encodeURIComponent(code)}`)
  );
}

export function importShuttleCorridors(document: unknown) {
  return unwrap(
    padlerApi.post<PadlerEnvelope<CorridorImportResult>>(`${BASE}/corridors/import`, document)
  );
}

// --- Entitlements ---

export function listShuttleEntitlements() {
  return unwrap(padlerApi.get<PadlerEnvelope<ShuttleEntitlement[]>>(`${BASE}/entitlements`));
}

export function createShuttleEntitlement(body: EntitlementWrite) {
  return unwrap(padlerApi.post<PadlerEnvelope<ShuttleEntitlement>>(`${BASE}/entitlements`, body));
}

export function updateShuttleEntitlement(id: number, body: EntitlementWrite) {
  return unwrap(
    padlerApi.put<PadlerEnvelope<ShuttleEntitlement>>(`${BASE}/entitlements/${id}`, body)
  );
}

export function setShuttleEntitlementActive(id: number, active: boolean) {
  return unwrap(
    padlerApi.put<PadlerEnvelope<ShuttleEntitlement>>(`${BASE}/entitlements/${id}/active`, null, {
      params: { active }
    })
  );
}

export function deleteShuttleEntitlement(id: number) {
  return unwrap(padlerApi.delete<PadlerEnvelope<void>>(`${BASE}/entitlements/${id}`));
}

// --- Organisations ---

export function listShuttleOrganizations(service?: string) {
  return unwrap(
    padlerApi.get<PadlerEnvelope<ShuttleOrganization[]>>(`${BASE}/organizations`, {
      params: { service: service || undefined }
    })
  );
}

// --- Guest events ---

export function listShuttleGuestEvents(params?: {
  organizationId?: string;
  freeformOnly?: boolean;
}) {
  return unwrap(
    padlerApi.get<PadlerEnvelope<ShuttleGuestEvent[]>>(`${BASE}/guest-events`, {
      params: {
        organizationId: params?.organizationId,
        freeformOnly: params?.freeformOnly ? true : undefined
      }
    })
  );
}

export type ShuttleGuestEventPolicy = {
  countryCode: string;
  latePostponeAmount: number;
  lateCloseAmount: number;
  currency: string;
  updatedAt?: string;
};

export function getShuttleGuestEventPolicy() {
  return unwrap(
    padlerApi.get<PadlerEnvelope<ShuttleGuestEventPolicy>>(`${BASE}/guest-events/policy`)
  );
}

export function updateShuttleGuestEventPolicy(body: {
  latePostponeAmount: number;
  lateCloseAmount: number;
  currency?: string;
}) {
  return unwrap(
    padlerApi.put<PadlerEnvelope<ShuttleGuestEventPolicy>>(`${BASE}/guest-events/policy`, body)
  );
}

export function updateShuttleGuestEventMaxSeats(
  fulfillmentId: number,
  guestMaxSeatsPerBooking: number
) {
  return unwrap(
    padlerApi.patch<PadlerEnvelope<ShuttleGuestEvent>>(
      `${BASE}/guest-events/${fulfillmentId}`,
      { guestMaxSeatsPerBooking }
    )
  );
}

// --- Fleet vehicles ---

export function getShuttleFleetVehicles() {
  return unwrap(padlerApi.get<PadlerEnvelope<FleetVehicleOption[]>>(`${BASE}/fleet-vehicles`));
}

// --- Price engine ---

export function getShuttlePriceEngine(mode: PriceEngineMode = 'STANDARD') {
  return unwrap(
    padlerApi.get<PadlerEnvelope<PriceEngineConfig>>(`${BASE}/price-engine`, { params: { mode } })
  );
}

export function updateShuttlePriceEngine(
  mode: PriceEngineMode,
  body: {
    currency: string;
    surgeMultiplier: number;
    congestionMultiplier: number;
    active: boolean;
    vehicleBases: PriceEngineConfig['vehicleBases'];
    corridorBases: PriceEngineConfig['corridorBases'];
    fees: PriceEngineConfig['fees'];
  }
) {
  return unwrap(
    padlerApi.put<PadlerEnvelope<PriceEngineConfig>>(`${BASE}/price-engine`, body, {
      params: { mode }
    })
  );
}
