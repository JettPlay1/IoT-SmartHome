import { apiClient } from './client'

export interface ZigbeeBridgeStatus {
  permit_join: boolean
  permit_join_timeout: number | null
  version: string
  connected: boolean
  coordinator: Record<string, unknown>
}

export interface ZigbeeDevice {
  friendly_name: string
  ieee_address: string
  model_id: string
  vendor: string
  description: string
  mqtt_topic: string
  interview_completed: boolean
  last_seen: string | null
  registered: boolean
  registered_as: string | null
}

export const getZigbeeStatus = () =>
  apiClient.get<ZigbeeBridgeStatus>('/zigbee/status').then(r => r.data)

export const setPermitJoin = (enable: boolean, duration = 254) =>
  apiClient.post('/zigbee/permit_join', { enable, duration }).then(r => r.data)

export const getZigbeeDevices = () =>
  apiClient.get<ZigbeeDevice[]>('/zigbee/devices').then(r => r.data)

export const addZigbeeDevice = (payload: {
  current_name: string
  friendly_name: string
  device_name: string
}) => apiClient.post<{ id: string; name: string; mqtt_topic: string; renamed_in_z2m: boolean }>(
  '/zigbee/device/add', payload
).then(r => r.data)
