import { apiClient } from './client'
import type { AlertConfig } from '../types'

export const getAlertConfig = () =>
  apiClient.get<AlertConfig>('/alerts/config').then((r: { data: AlertConfig }) => r.data)

export const updateAlertConfig = (data: AlertConfig) =>
  apiClient.put<AlertConfig>('/alerts/config', data).then((r: { data: AlertConfig }) => r.data)

export const sendTestMessage = (chatIds?: string[]) =>
  apiClient
    .post<{ sent_to: string[] }>('/alerts/test', { chat_ids: chatIds ?? null })
    .then((r: { data: { sent_to: string[] } }) => r.data)
