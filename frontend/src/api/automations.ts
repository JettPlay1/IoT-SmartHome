import { apiClient } from './client'
import type { Automation, AutomationCreate, AutomationUpdate } from '../types'

export const getAutomations = async (): Promise<Automation[]> => {
  const { data } = await apiClient.get<Automation[]>('/automations')
  return data
}

export const createAutomation = async (body: AutomationCreate): Promise<Automation> => {
  const { data } = await apiClient.post<Automation>('/automations', body)
  return data
}

export const updateAutomation = async (id: string, body: AutomationUpdate): Promise<Automation> => {
  const { data } = await apiClient.put<Automation>(`/automations/${id}`, body)
  return data
}

export const deleteAutomation = async (id: string): Promise<void> => {
  await apiClient.delete(`/automations/${id}`)
}
