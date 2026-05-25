import { apiClient } from './client'
import type { Device, DeviceCreate, DeviceUpdate } from '../types'

export const getDevices = async (): Promise<Device[]> => {
  const { data } = await apiClient.get<Device[]>('/devices')
  return data
}

export const getDevice = async (id: string): Promise<Device> => {
  const { data } = await apiClient.get<Device>(`/devices/${id}`)
  return data
}

export const createDevice = async (body: DeviceCreate): Promise<Device> => {
  const { data } = await apiClient.post<Device>('/devices', body)
  return data
}

export const updateDevice = async (id: string, body: DeviceUpdate): Promise<Device> => {
  const { data } = await apiClient.put<Device>(`/devices/${id}`, body)
  return data
}

export const deleteDevice = async (id: string): Promise<void> => {
  await apiClient.delete(`/devices/${id}`)
}

export const sendCommand = async (id: string, state: Record<string, unknown>): Promise<void> => {
  await apiClient.post(`/devices/${id}/command`, { state })
}

export interface ZigbeeDiscovered {
  friendly_name: string
  ieee_address: string
  model_id: string
  vendor: string
  description: string
  mqtt_topic: string
  interview_completed: boolean
}

export const getZigbeeDiscovered = async (): Promise<ZigbeeDiscovered[]> => {
  const { data } = await apiClient.get<ZigbeeDiscovered[]>('/devices/zigbee/discovered')
  return data
}
