import { toolsGet, toolsPost } from './tools-shared';

export async function fetchShuttlerHub(): Promise<Record<string, unknown>> {
  return toolsGet('/api/v1/admin/shuttler/hub', 'Unable to load Npod Shuttle hub');
}

export async function fetchShuttlerOperators(): Promise<Record<string, unknown>[]> {
  const data = await toolsGet<Record<string, unknown>[]>(
    '/api/v1/admin/shuttler/operators',
    'Unable to load shuttle operators'
  );
  return Array.isArray(data) ? data : [];
}

export async function fetchShuttlerHeldBookings(): Promise<Record<string, unknown>[]> {
  const data = await toolsGet<Record<string, unknown>[]>(
    '/api/v1/admin/shuttler/bookings/held',
    'Unable to load held shuttle bookings'
  );
  return Array.isArray(data) ? data : [];
}

export async function approveShuttlerOperatorKyb(
  userId: string
): Promise<Record<string, unknown>> {
  return toolsPost(
    `/api/v1/admin/shuttler/operators/${encodeURIComponent(userId)}/kyb/approve`,
    {},
    'Unable to approve shuttle operator KYB'
  );
}

export async function goLiveShuttlerOperator(userId: string): Promise<Record<string, unknown>> {
  return toolsPost(
    `/api/v1/admin/shuttler/operators/${encodeURIComponent(userId)}/go-live`,
    {},
    'Unable to go live for shuttle operator'
  );
}

export async function suspendShuttlerOperator(userId: string): Promise<Record<string, unknown>> {
  return toolsPost(
    `/api/v1/admin/shuttler/operators/${encodeURIComponent(userId)}/suspend`,
    {},
    'Unable to suspend shuttle operator'
  );
}

export async function unsuspendShuttlerOperator(userId: string): Promise<Record<string, unknown>> {
  return toolsPost(
    `/api/v1/admin/shuttler/operators/${encodeURIComponent(userId)}/unsuspend`,
    {},
    'Unable to unsuspend shuttle operator'
  );
}
