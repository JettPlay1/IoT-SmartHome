import { formatDistanceToNow } from 'date-fns'
import { ru } from 'date-fns/locale'
import type { Device } from '../types'
import { sendCommand } from '../api/devices'
import { useQueryClient } from '@tanstack/react-query'

const ICONS: Record<string, string> = {
  relay: '🔌',
  dht11: '🌡️',
  bh1750: '💡',
  zigbee_sensor: '📶',
  temperature_sensor: '🌡️',
  humidity_sensor: '💧',
  light_sensor: '☀️',
}

function getIcon(type: string): string {
  return ICONS[type] ?? '📟'
}

function isOnline(last_seen: string | null): boolean {
  if (!last_seen) return false
  return Date.now() - new Date(last_seen).getTime() < 5 * 60 * 1000
}

interface Props {
  device: Device
  onEdit: (d: Device) => void
  onDelete: (id: string) => void
}

export function DeviceCard({ device, onEdit, onDelete }: Props) {
  const qc = useQueryClient()
  const online = isOnline(device.last_seen)

  const toggle = async () => {
    const current = device.state.power as string | undefined
    const next = current === 'on' ? 'off' : 'on'
    await sendCommand(device.id, { power: next })
    qc.invalidateQueries({ queryKey: ['devices'] })
  }

  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900 p-4 flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <span className="text-2xl">{getIcon(device.device_type)}</span>
          <div>
            <p className="font-semibold text-white leading-tight">{device.name}</p>
            <p className="text-xs text-gray-500 capitalize">{device.device_type}</p>
          </div>
        </div>
        <span
          className={`h-2.5 w-2.5 rounded-full mt-1 ${online ? 'bg-green-500' : 'bg-gray-600'}`}
          title={online ? 'Онлайн' : 'Оффлайн'}
        />
      </div>

      {/* State — skip *_unit keys, render them as suffix instead */}
      <div className="flex flex-wrap gap-2 min-h-[28px]">
        {Object.entries(device.state)
          .filter(([k]) => !k.endsWith('_unit'))
          .map(([k, v]) => {
            const unit = device.state[`${k}_unit`] as string | undefined
            return (
              <span
                key={k}
                className="rounded-md bg-gray-800 px-2 py-0.5 text-xs text-gray-300"
              >
                {k}:{' '}
                <span className="text-white">
                  {typeof v === 'number' ? +v.toFixed(1) : String(v)}{unit ? ` ${unit}` : ''}
                </span>
              </span>
            )
          })}
        {Object.keys(device.state).filter(k => !k.endsWith('_unit')).length === 0 && (
          <span className="text-xs text-gray-600">нет данных</span>
        )}
      </div>

      {/* Last seen */}
      {device.last_seen && (
        <p className="text-xs text-gray-600">
          {formatDistanceToNow(new Date(device.last_seen), { addSuffix: true, locale: ru })}
        </p>
      )}

      {/* Actions */}
      <div className="flex gap-2 mt-auto pt-1 border-t border-gray-800">
        {device.device_type === 'relay' && (
          <button
            onClick={toggle}
            className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition-colors ${
              device.state.power === 'on'
                ? 'bg-green-600 hover:bg-green-700 text-white'
                : 'bg-gray-700 hover:bg-gray-600 text-gray-300'
            }`}
          >
            {device.state.power === 'on' ? 'Выключить' : 'Включить'}
          </button>
        )}
        <button
          onClick={() => onEdit(device)}
          className="rounded-lg px-3 py-1.5 text-xs font-medium bg-gray-800 hover:bg-gray-700 text-gray-300 transition-colors"
        >
          Изменить
        </button>
        <button
          onClick={() => onDelete(device.id)}
          className="rounded-lg px-3 py-1.5 text-xs font-medium bg-gray-800 hover:bg-red-900 text-gray-300 hover:text-red-400 transition-colors"
        >
          Удалить
        </button>
      </div>
    </div>
  )
}
