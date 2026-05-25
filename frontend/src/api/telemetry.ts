import { apiClient } from './client'
import type { TelemetryPoint } from '../types'

export const getTelemetry = async (
  deviceId: string,
  metric?: string,
  hours = 24,
  limit = 500
): Promise<TelemetryPoint[]> => {
  const params: Record<string, unknown> = { hours, limit }
  if (metric) params.metric = metric
  const { data } = await apiClient.get<TelemetryPoint[]>(`/telemetry/${deviceId}`, { params })
  return data
}
