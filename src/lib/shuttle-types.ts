export interface ShuttlePageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
  sort?: string;
}

export interface ShuttleOperator {
  id: number;
  code: string;
  name: string;
  kybStatus?: string;
  goLive: boolean;
  ownerUserId?: string;
  logoUrl?: string;
  phone?: string;
  city?: string;
}

export interface ShuttleBooking {
  id: number;
  bookingCode: string;
  tripInstanceId?: number;
  status: string;
  payerType?: string;
  paymentMode?: string;
  quantity: number;
  unitFare?: number;
  totalAmount?: number;
  currency?: string;
  corridorCode?: string;
  organizationId?: string;
  riderUserId?: string;
  paymentReference?: string;
  refundStatus?: string;
  refundedAmount?: number;
  holdExpiresAt?: string;
  confirmedAt?: string;
  cancelledAt?: string;
  createdAt?: string;
  poolClaim?: boolean;
  fareSettled?: boolean;
  operatorId?: number;
  operatorCode?: string;
  operatorName?: string;
  serviceDate?: string;
  pickupStopName?: string;
  dropStopName?: string;
  vehiclePlate?: string;
}

export type ShuttleBookingDetail = ShuttleBooking;

export interface ShuttleStop {
  id: number;
  name: string;
  city?: string;
  landmark?: string;
}

export interface ShuttleStopWrite {
  name: string;
  city?: string;
  lat?: number;
  lng?: number;
  landmark?: string;
}

export interface CorridorWaypoint {
  sequence: number;
  label: string;
  stopId?: number;
  fareAmount?: number;
}

export interface ShuttleCorridor {
  code: string;
  name: string;
  active: boolean;
  activatedOperatorCount: number;
  origin?: string;
  destination?: string;
  waypoints: CorridorWaypoint[];
}

export interface CorridorZone {
  codePrefix: string;
  name: string;
  city?: string;
  corridors: ShuttleCorridor[];
}

export interface CorridorCatalog {
  version: string;
  zones: CorridorZone[];
}

export interface CorridorWaypointWrite {
  label: string;
  stopId?: number;
  fareAmount?: number;
}

export interface CorridorWrite {
  code: string;
  name: string;
  zonePrefix?: string;
  zoneName?: string;
  city?: string;
  active?: boolean;
  waypoints: CorridorWaypointWrite[];
}

export interface CorridorImportResult {
  version: string;
  upserted: number;
  zones: number;
}

export interface ShuttleGuestEvent {
  fulfillmentId: number;
  organizationId: string;
  eventName: string;
  corridorName: string;
  startDate?: string;
  endDate?: string;
  scheduleId?: number | null;
  guestMaxSeatsPerBooking: number;
  status: string;
  settlementMode?: string;
}

export interface ShuttleEntitlement {
  id: number;
  organizationId: string;
  kind: string;
  active: boolean;
  startsOn?: string;
  endsOn?: string;
  note?: string;
  createdByUserId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface EntitlementWrite {
  organizationId: string;
  kind: string;
  startsOn?: string;
  endsOn?: string;
  note?: string;
}

export interface ShuttleOrganization {
  organizationId: string;
  displayName?: string;
  industry?: string;
  mobilityProfile?: string;
  service?: string;
  activatedAt?: string;
}

export interface FleetVehicleOption {
  id: number;
  name: string;
  capacity: number;
  vehicleType?: string;
}

export interface PriceEngineVehicleBase {
  vehicleType: string;
  label: string;
  baseAmount: number;
}

export interface PriceEngineCorridorBase {
  corridorCode: string;
  baseAmount: number;
}

export interface PriceEngineFee {
  code: string;
  label: string;
  amount: number;
  enabled: boolean;
}

export interface PriceEngineConfig {
  id?: number;
  pricingMode?: string;
  currency: string;
  surgeMultiplier: number;
  congestionMultiplier: number;
  active: boolean;
  updatedAt?: string;
  vehicleBases: PriceEngineVehicleBase[];
  corridorBases: PriceEngineCorridorBase[];
  fees: PriceEngineFee[];
}

export type PriceEngineMode = 'STANDARD' | 'FREEFORM';

export interface ShuttleBookingFilters {
  status?: string;
  operatorId?: number | string;
  corridorCode?: string;
  organizationId?: string;
  riderUserId?: string;
  serviceDateFrom?: string;
  serviceDateTo?: string;
  page?: number;
  size?: number;
  sort?: string;
}
