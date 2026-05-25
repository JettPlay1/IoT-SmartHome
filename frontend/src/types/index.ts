export interface User {
  id: string
  email: string
  is_active: boolean
  is_admin: boolean
  created_at: string
}

export interface Device {
  id: string
  name: string
  device_type: string
  protocol: string
  mqtt_topic: string | null
  config: Record<string, unknown>
  state: Record<string, unknown>
  last_seen: string | null
  created_at: string
  owner_id: string
}

export type DeviceCreate = Omit<Device, 'id' | 'state' | 'last_seen' | 'created_at' | 'owner_id'>
export type DeviceUpdate = Partial<DeviceCreate>

export interface TriggerTime {
  type: 'time'
  cron: string
}
export interface TriggerThreshold {
  type: 'sensor_threshold'
  device_id: string
  metric: string
  operator: 'gt' | 'lt' | 'gte' | 'lte' | 'eq'
  value: number
}
export interface TriggerDeviceState {
  type: 'device_state'
  device_id: string
  key: string
  value: string
}
export type Trigger = TriggerTime | TriggerThreshold | TriggerDeviceState

export interface ConditionTimeRange {
  type: 'time_range'
  start: string  // "HH:MM"
  end: string    // "HH:MM"
}
export interface ConditionDeviceState {
  type: 'device_state'
  device_id: string
  key: string
  value: string
}
export type Condition = ConditionTimeRange | ConditionDeviceState

export interface ActionSetDeviceState {
  type: 'set_device_state'
  device_id: string
  state: Record<string, unknown>
}
export interface ActionPublishMqtt {
  type: 'publish_mqtt'
  topic: string
  payload: Record<string, unknown>
}
export interface ActionWait {
  type: 'wait'
  seconds: number
}
export interface ActionSendTelegram {
  type: 'send_telegram'
  message: string
}
export type Action = ActionSetDeviceState | ActionPublishMqtt | ActionWait | ActionSendTelegram

export interface Automation {
  id: string
  name: string
  enabled: boolean
  trigger: Trigger
  conditions: Condition[]
  actions: Action[]
  last_triggered: string | null
  created_at: string
  owner_id: string
}

export type AutomationCreate = Omit<Automation, 'id' | 'last_triggered' | 'created_at' | 'owner_id'>
export type AutomationUpdate = Partial<AutomationCreate>

export interface TelemetryPoint {
  metric: string
  value: number | null
  value_str: string | null
  timestamp: string
}

export interface WsMessage {
  type: 'auth' | 'ping' | 'device_state' | 'automation_triggered'
  [key: string]: unknown
}

export interface AlertConfig {
  telegram_bot_token: string | null
  telegram_chat_ids: string[]
  enabled: boolean
  notify_automation_trigger: boolean
  notify_device_offline: boolean
  offline_threshold_minutes: number
  proxy_url: string | null
}
