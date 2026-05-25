import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getDevices } from '../api/devices'
import { getAutomations } from '../api/automations'
import { useWebSocket } from '../hooks/useWebSocket'
import type { WsMessage, Device } from '../types'
import { formatDistanceToNow } from 'date-fns'
import { ru } from 'date-fns/locale'

function StatCard({ title, value, icon }: { title: string; value: string | number; icon: string }) {
  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900 p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-400">{title}</p>
        <span className="text-xl">{icon}</span>
      </div>
      <p className="mt-2 text-3xl font-bold text-white">{value}</p>
    </div>
  )
}

function isOnline(last_seen: string | null): boolean {
  if (!last_seen) return false
  return Date.now() - new Date(last_seen).getTime() < 5 * 60 * 1000
}

export function Dashboard() {
  const qc = useQueryClient()
  const { data: devices = [] } = useQuery({ queryKey: ['devices'], queryFn: getDevices })
  const { data: automations = [] } = useQuery({ queryKey: ['automations'], queryFn: getAutomations })

  useWebSocket((msg: WsMessage) => {
    if (msg.type === 'device_state') {
      qc.setQueryData<Device[]>(['devices'], (prev) =>
        prev?.map((d) =>
          d.id === msg.device_id ? { ...d, state: msg.state as Record<string, unknown>, last_seen: new Date().toISOString() } : d
        )
      )
    }
  })

  const onlineCount = devices.filter((d) => isOnline(d.last_seen)).length
  const enabledAutomations = automations.filter((a) => a.enabled).length

  // Найти последние значения температуры и влажности
  const tempDevice = devices.find((d) => ['dht11', 'temperature_sensor', 'zigbee_sensor'].includes(d.device_type))
  const temperature = tempDevice?.state.temperature as number | undefined
  const humidity = tempDevice?.state.humidity as number | undefined

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-white">Дашборд</h1>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard title="Устройств всего" value={devices.length} icon="📡" />
        <StatCard title="Онлайн" value={onlineCount} icon="🟢" />
        <StatCard title="Автоматизаций" value={enabledAutomations} icon="⚡" />
        <StatCard title="Температура" value={temperature != null ? `${temperature.toFixed(1)}°C` : '—'} icon="🌡️" />
      </div>

      {/* Device quick overview */}
      <div>
        <h2 className="mb-3 text-lg font-semibold text-white">Устройства</h2>
        {devices.length === 0 ? (
          <p className="text-gray-500">Нет устройств. Добавьте их в разделе «Устройства».</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {devices.map((device) => (
              <div
                key={device.id}
                className="flex items-center justify-between rounded-lg border border-gray-800 bg-gray-900 px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${isOnline(device.last_seen) ? 'bg-green-500' : 'bg-gray-600'}`}
                  />
                  <div>
                    <p className="font-medium text-white">{device.name}</p>
                    {device.last_seen && (
                      <p className="text-xs text-gray-500">
                        {formatDistanceToNow(new Date(device.last_seen), { addSuffix: true, locale: ru })}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right text-sm text-gray-400">
                  {device.state.temperature != null && (
                    <span>{String(device.state.temperature)}°</span>
                  )}
                  {device.state.humidity != null && (
                    <span className="ml-2">{String(device.state.humidity)}%</span>
                  )}
                  {device.state.power != null && (
                    <span
                      className={device.state.power === 'on' ? 'text-green-400' : 'text-gray-500'}
                    >
                      {device.state.power === 'on' ? 'Вкл' : 'Выкл'}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent automations */}
      {automations.length > 0 && (
        <div>
          <h2 className="mb-3 text-lg font-semibold text-white">Последние автоматизации</h2>
          <div className="space-y-2">
            {automations.slice(0, 5).map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-lg border border-gray-800 bg-gray-900 px-4 py-3"
              >
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${a.enabled ? 'bg-green-500' : 'bg-gray-600'}`} />
                  <span className="font-medium text-white">{a.name}</span>
                </div>
                {a.last_triggered && (
                  <span className="text-xs text-gray-500">
                    {formatDistanceToNow(new Date(a.last_triggered), { addSuffix: true, locale: ru })}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
