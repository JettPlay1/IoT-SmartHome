import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { getDevices, createDevice, updateDevice, deleteDevice } from '../api/devices'
import {
  getZigbeeStatus, getZigbeeDevices, setPermitJoin, addZigbeeDevice,
  type ZigbeeDevice,
} from '../api/zigbee'
import { DeviceCard } from '../components/DeviceCard'
import { Modal } from '../components/Modal'
import type { Device, DeviceCreate } from '../types'

// ── ESP32 пресеты ─────────────────────────────────────────────────────────────
const ESP32_PRESETS = [
  { id: 'relay1', label: 'Реле 1', icon: '🔌', device_type: 'relay', mqtt_topic: 'home/esp32/relay/1', hint: 'GPIO 25' },
  { id: 'relay2', label: 'Реле 2', icon: '🔌', device_type: 'relay', mqtt_topic: 'home/esp32/relay/2', hint: 'GPIO 26' },
  { id: 'relay3', label: 'Реле 3', icon: '🔌', device_type: 'relay', mqtt_topic: 'home/esp32/relay/3', hint: 'GPIO 27' },
  { id: 'dht11', label: 'DHT11', icon: '🌡️', device_type: 'dht11', mqtt_topic: 'home/esp32/sensors', hint: 'Температура и влажность' },
  { id: 'bh1750', label: 'BH1750', icon: '💡', device_type: 'bh1750', mqtt_topic: 'home/esp32/light', hint: 'Освещённость (lux)' },
]

// ── Zigbee панель ─────────────────────────────────────────────────────────────
function ZigbeePanel({ onDeviceAdded }: { onDeviceAdded: () => void }) {
  const qc = useQueryClient()
  const [addTarget, setAddTarget] = useState<ZigbeeDevice | null>(null)
  const [addError, setAddError] = useState<string | null>(null)
  const [addForm, setAddForm] = useState({ friendly_name: '', device_name: '' })

  const { data: status, refetch: refetchStatus } = useQuery({
    queryKey: ['zigbee-status'],
    queryFn: getZigbeeStatus,
    refetchInterval: (q) => (q.state.data?.permit_join ? 3000 : 10000),
  })

  const { data: devices = [], isLoading, refetch: refetchDevices } = useQuery({
    queryKey: ['zigbee-devices'],
    queryFn: getZigbeeDevices,
    refetchInterval: status?.permit_join ? 4000 : false,
  })

  const permitMutation = useMutation({
    mutationFn: (enable: boolean) => setPermitJoin(enable),
    onSuccess: () => { refetchStatus(); setTimeout(refetchDevices, 1000) },
  })

  const addMutation = useMutation({
    mutationFn: addZigbeeDevice,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['devices'] })
      qc.invalidateQueries({ queryKey: ['zigbee-devices'] })
      setAddTarget(null)
      setAddError(null)
      onDeviceAdded()
    },
    onError: (e: unknown) => {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setAddError(detail ?? 'Ошибка добавления')
    },
  })

  const openAdd = (d: ZigbeeDevice) => {
    setAddTarget(d)
    setAddError(null)
    setAddForm({
      friendly_name: d.friendly_name,
      device_name: d.vendor ? `${d.vendor} ${d.model_id || d.friendly_name}`.trim() : d.friendly_name,
    })
  }

  const permitJoinOn = status?.permit_join ?? false
  const timeout = status?.permit_join_timeout

  return (
    <div className="space-y-4">
      {/* Bridge status */}
      <div className="flex items-center justify-between rounded-xl bg-gray-800 border border-gray-700 px-4 py-3">
        <div className="flex items-center gap-3">
          <span className={`h-2.5 w-2.5 rounded-full ${status?.connected ? 'bg-green-400' : 'bg-gray-500'}`} />
          <span className="text-sm text-gray-300">
            {status?.connected ? 'Zigbee2MQTT подключён' : 'Нет данных от Z2M'}
            {status?.version && <span className="ml-2 text-gray-500 text-xs">v{status.version}</span>}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {permitJoinOn && timeout != null && (
            <span className="text-xs text-yellow-400 animate-pulse">
              ⏱ {timeout}с
            </span>
          )}
          <button
            onClick={() => permitMutation.mutate(!permitJoinOn)}
            disabled={permitMutation.isPending}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              permitJoinOn
                ? 'bg-yellow-600 hover:bg-yellow-500 text-white'
                : 'bg-blue-600 hover:bg-blue-500 text-white'
            }`}
          >
            {permitJoinOn ? 'Остановить поиск' : '🔍 Найти устройства'}
          </button>
        </div>
      </div>

      {permitJoinOn && (
        <div className="rounded-lg bg-yellow-900/30 border border-yellow-700/50 px-4 py-3 text-sm text-yellow-300">
          Режим сопряжения активен. Переведите устройство в режим сопряжения (зажмите кнопку reset 5–10 с или выньте батарейку 3 раза).
        </div>
      )}

      {/* Device list */}
      <div className="flex items-center justify-between">
        <span className="text-sm text-gray-400">Обнаруженные устройства</span>
        <button onClick={() => refetchDevices()} className="text-xs text-blue-400 hover:text-blue-300">
          Обновить
        </button>
      </div>

      {isLoading && (
        <div className="text-center py-8 text-gray-500 text-sm">Загрузка...</div>
      )}

      {!isLoading && devices.length === 0 && (
        <div className="rounded-xl border border-dashed border-gray-700 px-4 py-8 text-center text-sm text-gray-500">
          Нет устройств. Нажмите «Найти устройства» и поднесите сенсор.
        </div>
      )}

      <div className="space-y-2">
        {devices.map((d) => (
          <ZigbeeDeviceRow key={d.ieee_address} device={d} onAdd={() => openAdd(d)} />
        ))}
      </div>

      {/* Add modal */}
      {addTarget && (
        <Modal title="Добавить Zigbee устройство" onClose={() => setAddTarget(null)}>
          <div className="space-y-4">
            {/* Device info */}
            <div className="rounded-lg bg-gray-800 border border-gray-700 px-4 py-3 space-y-1 text-sm">
              <div className="font-medium text-white">{addTarget.vendor} {addTarget.model_id}</div>
              {addTarget.description && (
                <div className="text-gray-400 text-xs">{addTarget.description}</div>
              )}
              <div className="font-mono text-xs text-gray-500">{addTarget.ieee_address}</div>
            </div>

            <div>
              <label className="mb-1 block text-sm text-gray-400">
                Имя в Zigbee2MQTT
                <span className="ml-1 text-gray-600 text-xs">(станет частью MQTT топика)</span>
              </label>
              <input
                value={addForm.friendly_name}
                onChange={e => setAddForm(f => ({ ...f, friendly_name: e.target.value }))}
                className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-white font-mono text-sm focus:border-blue-500 focus:outline-none"
                placeholder="living_room_sensor"
              />
              <div className="mt-1 text-xs text-gray-500 font-mono">
                топик: zigbee2mqtt/{addForm.friendly_name || '…'}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm text-gray-400">
                Название в интерфейсе
              </label>
              <input
                value={addForm.device_name}
                onChange={e => setAddForm(f => ({ ...f, device_name: e.target.value }))}
                className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                placeholder="Датчик в гостиной"
              />
            </div>

            {addError && (
              <div className="rounded-lg bg-red-900/40 text-red-300 px-3 py-2 text-sm">
                {addError}
              </div>
            )}

            <button
              onClick={() => addMutation.mutate({
                current_name: addTarget.friendly_name,
                friendly_name: addForm.friendly_name.trim(),
                device_name: addForm.device_name.trim(),
              })}
              disabled={addMutation.isPending || !addForm.friendly_name.trim() || !addForm.device_name.trim()}
              className="w-full rounded-lg bg-blue-600 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {addMutation.isPending ? 'Добавление...' : 'Добавить в систему'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function ZigbeeDeviceRow({ device, onAdd }: { device: ZigbeeDevice; onAdd: () => void }) {
  return (
    <div className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${
      device.registered ? 'border-green-800 bg-green-900/20' : 'border-gray-700 bg-gray-800'
    }`}>
      <span className="text-xl flex-shrink-0">📡</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-white truncate">{device.friendly_name}</span>
          {!device.interview_completed && (
            <span className="text-xs text-yellow-500 flex-shrink-0">⚠ не готов</span>
          )}
        </div>
        {device.vendor && (
          <div className="text-xs text-gray-400">{device.vendor} {device.model_id}</div>
        )}
        <div className="font-mono text-xs text-gray-500 truncate">{device.mqtt_topic}</div>
      </div>
      <div className="flex-shrink-0">
        {device.registered ? (
          <span className="text-xs text-green-400">✓ {device.registered_as}</span>
        ) : (
          <button
            onClick={onAdd}
            disabled={!device.interview_completed}
            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-medium transition-colors"
          >
            Добавить
          </button>
        )}
      </div>
    </div>
  )
}

// ── Мастер добавления ─────────────────────────────────────────────────────────
type WizardSource = 'esp32' | 'zigbee' | 'manual' | null

function AddWizard({ onDone, onClose }: { onDone: (d: DeviceCreate) => void; onClose: () => void }) {
  const [source, setSource] = useState<WizardSource>(null)
  const [preset, setPreset] = useState<typeof ESP32_PRESETS[0] | null>(null)
  const [name, setName] = useState('')
  const [manualForm, setManualForm] = useState<DeviceCreate>({
    name: '', device_type: 'generic', protocol: 'mqtt', mqtt_topic: '', config: {},
  })

  if (source === null) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-gray-400">Откуда подключается устройство?</p>
        <SourceCard icon="🔲" title="ESP32" description="Реле, DHT11, BH1750 — через Wi-Fi/MQTT" onClick={() => setSource('esp32')} />
        <SourceCard icon="📡" title="Zigbee" description="Tuya, Aqara, IKEA и другие — через USB-донгл" onClick={() => setSource('zigbee')} />
        <SourceCard icon="⚙️" title="Вручную" description="Любое устройство с произвольным MQTT топиком" onClick={() => setSource('manual')} />
      </div>
    )
  }

  if (source === 'zigbee') {
    return (
      <div className="space-y-3">
        <BackBtn onClick={() => setSource(null)} />
        <ZigbeePanel onDeviceAdded={onClose} />
      </div>
    )
  }

  if (source === 'esp32' && preset === null) {
    return (
      <div className="space-y-3">
        <BackBtn onClick={() => setSource(null)} />
        <p className="text-sm text-gray-400">Выберите компонент ESP32:</p>
        {ESP32_PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => { setPreset(p); setName(p.label) }}
            className="w-full flex items-center gap-3 rounded-xl border border-gray-700 bg-gray-800 px-4 py-3 text-left hover:border-blue-500 transition-colors"
          >
            <span className="text-2xl">{p.icon}</span>
            <div>
              <div className="text-sm font-medium text-white">{p.label}</div>
              <div className="text-xs text-gray-400">{p.hint}</div>
              <div className="font-mono text-xs text-blue-400 mt-0.5">{p.mqtt_topic}</div>
            </div>
          </button>
        ))}
      </div>
    )
  }

  if (source === 'esp32' && preset) {
    return (
      <div className="space-y-4">
        <BackBtn onClick={() => setPreset(null)} />
        <div className="rounded-lg bg-gray-800 border border-gray-700 px-4 py-3">
          <div className="text-xs text-gray-400">MQTT топик</div>
          <div className="font-mono text-sm text-blue-300">{preset.mqtt_topic}</div>
        </div>
        <div>
          <label className="mb-1 block text-sm text-gray-400">Название</label>
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            autoFocus
            className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
            placeholder={preset.label}
          />
        </div>
        <button
          onClick={() => onDone({ name: name || preset.label, device_type: preset.device_type, protocol: 'mqtt', mqtt_topic: preset.mqtt_topic, config: {} })}
          className="w-full rounded-lg bg-blue-600 py-2 font-medium text-white hover:bg-blue-700 transition-colors"
        >
          Добавить
        </button>
      </div>
    )
  }

  // Manual
  return (
    <div className="space-y-4">
      <BackBtn onClick={() => setSource(null)} />
      {(['name', 'device_type', 'mqtt_topic'] as const).map((field) => (
        <div key={field}>
          <label className="mb-1 block text-sm text-gray-400">
            {field === 'name' ? 'Название' : field === 'device_type' ? 'Тип' : 'MQTT топик'}
          </label>
          <input
            value={(manualForm[field] as string) ?? ''}
            onChange={e => setManualForm(f => ({ ...f, [field]: e.target.value }))}
            className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-white font-mono text-sm focus:border-blue-500 focus:outline-none"
            placeholder={field === 'name' ? 'Мой датчик' : field === 'device_type' ? 'generic' : 'home/device/topic'}
          />
        </div>
      ))}
      <button
        onClick={() => onDone({ ...manualForm, mqtt_topic: manualForm.mqtt_topic || null })}
        disabled={!manualForm.name.trim()}
        className="w-full rounded-lg bg-blue-600 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
      >
        Добавить
      </button>
    </div>
  )
}

// ── Edit form ─────────────────────────────────────────────────────────────────
function EditForm({ initial, onSubmit, loading }: {
  initial: Device; onSubmit: (d: Partial<DeviceCreate>) => void; loading: boolean
}) {
  const [name, setName] = useState(initial.name)
  const [topic, setTopic] = useState(initial.mqtt_topic ?? '')
  return (
    <form onSubmit={e => { e.preventDefault(); onSubmit({ name, mqtt_topic: topic || null }) }} className="space-y-4">
      <div>
        <label className="mb-1 block text-sm text-gray-400">Название</label>
        <input value={name} onChange={e => setName(e.target.value)} required
          className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-white focus:border-blue-500 focus:outline-none" />
      </div>
      <div>
        <label className="mb-1 block text-sm text-gray-400">MQTT топик</label>
        <input value={topic} onChange={e => setTopic(e.target.value)}
          className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-white font-mono text-sm focus:border-blue-500 focus:outline-none" />
      </div>
      <button type="submit" disabled={loading}
        className="w-full rounded-lg bg-blue-600 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition-colors">
        {loading ? 'Сохранение...' : 'Сохранить'}
      </button>
    </form>
  )
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function SourceCard({ icon, title, description, onClick }: {
  icon: string; title: string; description: string; onClick: () => void
}) {
  return (
    <button onClick={onClick}
      className="flex items-center gap-4 rounded-xl border border-gray-700 bg-gray-800 px-4 py-4 text-left hover:border-blue-500 transition-colors w-full">
      <span className="text-3xl">{icon}</span>
      <div>
        <div className="font-medium text-white">{title}</div>
        <div className="text-sm text-gray-400">{description}</div>
      </div>
    </button>
  )
}

function BackBtn({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="text-sm text-gray-400 hover:text-white flex items-center gap-1">
      ← Назад
    </button>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
export function Devices() {
  const qc = useQueryClient()
  const { data: devices = [], isLoading } = useQuery({ queryKey: ['devices'], queryFn: getDevices })
  const [editDevice, setEditDevice] = useState<Device | null>(null)
  const [showAdd, setShowAdd] = useState(false)

  const createMutation = useMutation({
    mutationFn: createDevice,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['devices'] }); setShowAdd(false) },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<DeviceCreate> }) => updateDevice(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['devices'] }); setEditDevice(null) },
  })

  const deleteMutation = useMutation({
    mutationFn: deleteDevice,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['devices'] }),
  })

  if (isLoading) return <div className="text-gray-500 p-6">Загрузка...</div>

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Устройства</h1>
        <button onClick={() => setShowAdd(true)}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors">
          + Добавить
        </button>
      </div>

      {devices.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-700 p-12 text-center">
          <p className="text-gray-500">Нет устройств. Нажмите «+ Добавить».</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {devices.map((device) => (
            <DeviceCard key={device.id} device={device} onEdit={setEditDevice}
              onDelete={(id) => { if (confirm('Удалить устройство?')) deleteMutation.mutate(id) }} />
          ))}
        </div>
      )}

      {showAdd && (
        <Modal title="Добавить устройство" onClose={() => setShowAdd(false)}>
          <AddWizard
            onDone={(data) => createMutation.mutate(data)}
            onClose={() => setShowAdd(false)}
          />
        </Modal>
      )}

      {editDevice && (
        <Modal title="Изменить устройство" onClose={() => setEditDevice(null)}>
          <EditForm initial={editDevice}
            onSubmit={(data) => updateMutation.mutate({ id: editDevice.id, data })}
            loading={updateMutation.isPending} />
        </Modal>
      )}
    </div>
  )
}
