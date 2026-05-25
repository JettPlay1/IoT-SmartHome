import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { getAutomations, createAutomation, updateAutomation, deleteAutomation } from '../api/automations'
import { getDevices } from '../api/devices'
import { Modal } from '../components/Modal'
import { formatDistanceToNow } from 'date-fns'
import { ru } from 'date-fns/locale'
import type { Action, Automation, AutomationCreate, Condition, Device, Trigger } from '../types'

// ── Condition editor ──────────────────────────────────────────────────────────

function emptyCondition(type: Condition['type'], devices: Device[]): Condition {
  if (type === 'time_range') return { type, start: '08:00', end: '22:00' }
  return { type: 'device_state', device_id: devices[0]?.id ?? '', key: 'power', value: 'on' }
}

function ConditionRow({
  condition,
  index,
  devices,
  onChange,
  onRemove,
}: {
  condition: Condition
  index: number
  devices: Device[]
  onChange: (c: Condition) => void
  onRemove: () => void
}) {
  const inputCls = 'w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-white text-sm focus:border-blue-500 focus:outline-none'

  return (
    <div className="rounded-xl border border-gray-700 bg-gray-800/60 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-gray-500 font-mono">Условие {index + 1}</span>
        <button onClick={onRemove} className="text-xs text-red-400 hover:text-red-300 transition-colors">
          Удалить
        </button>
      </div>

      <div>
        <label className="mb-1 block text-xs text-gray-400">Тип</label>
        <select
          value={condition.type}
          onChange={e => onChange(emptyCondition(e.target.value as Condition['type'], devices))}
          className={inputCls}
        >
          <option value="time_range">🕐 Период времени</option>
          <option value="device_state">🔌 Состояние устройства</option>
        </select>
      </div>

      {condition.type === 'time_range' && (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-xs text-gray-400">С</label>
            <input
              type="time"
              value={condition.start}
              onChange={e => onChange({ ...condition, start: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-gray-400">По</label>
            <input
              type="time"
              value={condition.end}
              onChange={e => onChange({ ...condition, end: e.target.value })}
              className={inputCls}
            />
          </div>
        </div>
      )}

      {condition.type === 'device_state' && (
        <>
          <div>
            <label className="mb-1 block text-xs text-gray-400">Устройство</label>
            <select
              value={condition.device_id}
              onChange={e => onChange({ ...condition, device_id: e.target.value })}
              className={inputCls}
            >
              <option value="">— выберите —</option>
              {devices.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-gray-400">Ключ</label>
              <input
                value={condition.key}
                onChange={e => onChange({ ...condition, key: e.target.value })}
                className={inputCls}
                placeholder="power"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-gray-400">Значение</label>
              <input
                value={condition.value}
                onChange={e => onChange({ ...condition, value: e.target.value })}
                className={inputCls}
                placeholder="on"
              />
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// ── Action editor ─────────────────────────────────────────────────────────────

type ActionType = Action['type']

const ACTION_LABELS: Record<ActionType, string> = {
  set_device_state: '🔌 Управление устройством',
  publish_mqtt: '📨 Публикация MQTT',
  send_telegram: '📩 Сообщение в Telegram',
  wait: '⏳ Пауза',
}

function emptyAction(type: ActionType, devices: Device[]): Action {
  if (type === 'set_device_state') return { type, device_id: devices[0]?.id ?? '', state: { power: 'on' } }
  if (type === 'publish_mqtt') return { type, topic: '', payload: {} }
  if (type === 'send_telegram') return { type, message: 'Сработала автоматизация' }
  return { type: 'wait', seconds: 5 }
}

function ActionRow({
  action,
  index,
  devices,
  onChange,
  onRemove,
}: {
  action: Action
  index: number
  devices: Device[]
  onChange: (a: Action) => void
  onRemove: () => void
}) {
  const inputCls = 'w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-white text-sm focus:border-blue-500 focus:outline-none'

  const handleTypeChange = (newType: ActionType) => {
    onChange(emptyAction(newType, devices))
  }

  return (
    <div className="rounded-xl border border-gray-700 bg-gray-800/60 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-gray-500 font-mono">Действие {index + 1}</span>
        <button onClick={onRemove} className="text-xs text-red-400 hover:text-red-300 transition-colors">
          Удалить
        </button>
      </div>

      <div>
        <label className="mb-1 block text-xs text-gray-400">Тип</label>
        <select value={action.type} onChange={e => handleTypeChange(e.target.value as ActionType)} className={inputCls}>
          {(Object.entries(ACTION_LABELS) as [ActionType, string][]).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </div>

      {/* set_device_state */}
      {action.type === 'set_device_state' && (
        <>
          <div>
            <label className="mb-1 block text-xs text-gray-400">Устройство</label>
            <select
              value={action.device_id}
              onChange={e => onChange({ ...action, device_id: e.target.value })}
              className={inputCls}
            >
              <option value="">— выберите —</option>
              {devices.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-gray-400">Ключ состояния</label>
              <input
                value={Object.keys(action.state)[0] ?? ''}
                onChange={e => onChange({ ...action, state: { [e.target.value]: Object.values(action.state)[0] ?? 'on' } })}
                className={inputCls}
                placeholder="power"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-gray-400">Значение</label>
              <input
                value={String(Object.values(action.state)[0] ?? '')}
                onChange={e => onChange({ ...action, state: { [Object.keys(action.state)[0] ?? 'power']: e.target.value } })}
                className={inputCls}
                placeholder="on"
              />
            </div>
          </div>
        </>
      )}

      {/* publish_mqtt */}
      {action.type === 'publish_mqtt' && (
        <>
          <div>
            <label className="mb-1 block text-xs text-gray-400">Топик</label>
            <input
              value={action.topic}
              onChange={e => onChange({ ...action, topic: e.target.value })}
              className={`${inputCls} font-mono`}
              placeholder="home/device/command"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-gray-400">Payload (JSON)</label>
            <input
              value={JSON.stringify(action.payload)}
              onChange={e => {
                try { onChange({ ...action, payload: JSON.parse(e.target.value) }) } catch { /* noop */ }
              }}
              className={`${inputCls} font-mono`}
              placeholder='{"power": "on"}'
            />
          </div>
        </>
      )}

      {/* send_telegram */}
      {action.type === 'send_telegram' && (
        <div>
          <label className="mb-1 block text-xs text-gray-400">Текст сообщения</label>
          <textarea
            value={action.message}
            onChange={e => onChange({ ...action, message: e.target.value })}
            rows={3}
            className={`${inputCls} resize-none`}
            placeholder="Температура превысила порог: {value}°C"
          />
          <p className="mt-1.5 text-xs text-gray-600">
            Переменные (для триггеров по датчику):&nbsp;
            <code className="text-gray-500">{'{value}'}</code>&nbsp;
            <code className="text-gray-500">{'{metric}'}</code>&nbsp;
            <code className="text-gray-500">{'{device_name}'}</code>
          </p>
        </div>
      )}

      {/* wait */}
      {action.type === 'wait' && (
        <div>
          <label className="mb-1 block text-xs text-gray-400">Пауза (секунды)</label>
          <input
            type="number"
            min={1}
            max={300}
            value={action.seconds}
            onChange={e => onChange({ ...action, seconds: Number(e.target.value) })}
            className={inputCls}
          />
        </div>
      )}
    </div>
  )
}

// ── Форма автоматизации ───────────────────────────────────────────────────────

function AutomationForm({
  initial,
  devices,
  onSubmit,
  loading,
}: {
  initial?: Partial<AutomationCreate>
  devices: Device[]
  onSubmit: (data: AutomationCreate) => void
  loading: boolean
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [triggerType, setTriggerType] = useState<'time' | 'sensor_threshold' | 'device_state'>(
    (initial?.trigger?.type as 'time' | 'sensor_threshold' | 'device_state') ?? 'sensor_threshold'
  )
  const [cron, setCron] = useState((initial?.trigger as { cron?: string })?.cron ?? '0 8 * * *')
  const [thresholdDevice, setThresholdDevice] = useState((initial?.trigger as { device_id?: string })?.device_id ?? '')
  const [metric, setMetric] = useState((initial?.trigger as { metric?: string })?.metric ?? 'temperature')
  const [operator, setOperator] = useState((initial?.trigger as { operator?: string })?.operator ?? 'gt')
  const [thresholdValue, setThresholdValue] = useState(String((initial?.trigger as { value?: number })?.value ?? '25'))
  const [conditions, setConditions] = useState<Condition[]>(
    initial?.conditions?.length ? (initial.conditions as Condition[]) : []
  )
  const [actions, setActions] = useState<Action[]>(
    initial?.actions?.length ? (initial.actions as Action[]) : []
  )

  const inputCls = 'w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-white text-sm focus:border-blue-500 focus:outline-none'

  const buildTrigger = (): Trigger => {
    if (triggerType === 'time') return { type: 'time', cron }
    return {
      type: 'sensor_threshold',
      device_id: thresholdDevice,
      metric,
      operator: operator as 'gt' | 'lt' | 'gte' | 'lte' | 'eq',
      value: parseFloat(thresholdValue),
    }
  }

  const addCondition = () => setConditions(prev => [...prev, emptyCondition('time_range', devices)])
  const updateCondition = (i: number, c: Condition) => setConditions(prev => prev.map((x, idx) => idx === i ? c : x))
  const removeCondition = (i: number) => setConditions(prev => prev.filter((_, idx) => idx !== i))

  const addAction = () => setActions(prev => [...prev, emptyAction('set_device_state', devices)])
  const updateAction = (i: number, a: Action) => setActions(prev => prev.map((x, idx) => idx === i ? a : x))
  const removeAction = (i: number) => setActions(prev => prev.filter((_, idx) => idx !== i))

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit({ name, enabled: true, trigger: buildTrigger(), conditions, actions })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
      {/* Название */}
      <div>
        <label className="mb-1 block text-sm text-gray-400">Название</label>
        <input value={name} onChange={e => setName(e.target.value)} required className={inputCls} placeholder="Уведомление о перегреве" />
      </div>

      {/* Триггер */}
      <div className="space-y-3">
        <p className="text-sm font-medium text-gray-300">Триггер</p>
        <div>
          <label className="mb-1 block text-xs text-gray-400">Тип</label>
          <select value={triggerType} onChange={e => setTriggerType(e.target.value as typeof triggerType)} className={inputCls}>
            <option value="sensor_threshold">📊 Порог датчика</option>
            <option value="time">⏰ По расписанию (cron)</option>
            <option value="device_state">🔌 Состояние устройства</option>
          </select>
        </div>

        {triggerType === 'time' && (
          <div>
            <label className="mb-1 block text-xs text-gray-400">Cron выражение</label>
            <input value={cron} onChange={e => setCron(e.target.value)} className={`${inputCls} font-mono`} placeholder="0 8 * * *" />
            <p className="mt-1 text-xs text-gray-600">мин час день месяц день_недели</p>
          </div>
        )}

        {triggerType === 'sensor_threshold' && (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs text-gray-400">Устройство</label>
              <select value={thresholdDevice} onChange={e => setThresholdDevice(e.target.value)} className={inputCls}>
                <option value="">— выберите —</option>
                {devices.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-xs text-gray-400">Метрика</label>
                <select value={metric} onChange={e => setMetric(e.target.value)} className={inputCls}>
                  <option value="temperature">temperature</option>
                  <option value="humidity">humidity</option>
                  <option value="illuminance">illuminance</option>
                  <option value="value">value</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-400">Оператор</label>
                <select value={operator} onChange={e => setOperator(e.target.value)} className={inputCls}>
                  <option value="gt">&gt; больше</option>
                  <option value="lt">&lt; меньше</option>
                  <option value="gte">≥ не менее</option>
                  <option value="lte">≤ не более</option>
                  <option value="eq">= равно</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-400">Значение</label>
                <input type="number" value={thresholdValue} onChange={e => setThresholdValue(e.target.value)} className={inputCls} />
              </div>
            </div>
          </div>
        )}

        {triggerType === 'device_state' && (
          <div className="text-xs text-gray-500 rounded-lg bg-gray-800 px-3 py-2">
            Триггер по состоянию устройства сохраняется в JSON-формате. Используйте API напрямую для тонкой настройки.
          </div>
        )}
      </div>

      {/* Условия */}
      <div className="space-y-3 border-t border-gray-800 pt-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-300">Условия</p>
            <p className="text-xs text-gray-600">Все условия должны выполняться (AND)</p>
          </div>
          <button type="button" onClick={addCondition} className="text-xs text-blue-400 hover:text-blue-300 transition-colors">
            + Добавить
          </button>
        </div>

        {conditions.length === 0 && (
          <p className="text-xs text-gray-600 text-center py-2">Нет условий — действие выполняется всегда</p>
        )}

        {conditions.map((cond, i) => (
          <ConditionRow
            key={i}
            condition={cond}
            index={i}
            devices={devices}
            onChange={c => updateCondition(i, c)}
            onRemove={() => removeCondition(i)}
          />
        ))}
      </div>

      {/* Действия */}
      <div className="space-y-3 border-t border-gray-800 pt-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-gray-300">Действия</p>
          <button
            type="button"
            onClick={addAction}
            className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
          >
            + Добавить
          </button>
        </div>

        {actions.length === 0 && (
          <p className="text-xs text-gray-600 text-center py-3">
            Нет действий — нажмите «+ Добавить»
          </p>
        )}

        {actions.map((action, i) => (
          <ActionRow
            key={i}
            action={action}
            index={i}
            devices={devices}
            onChange={a => updateAction(i, a)}
            onRemove={() => removeAction(i)}
          />
        ))}
      </div>

      <button type="submit" disabled={loading} className="w-full rounded-lg bg-blue-600 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition-colors">
        {loading ? 'Сохранение...' : 'Сохранить'}
      </button>
    </form>
  )
}

// ── Главный компонент ─────────────────────────────────────────────────────────

export function Automations() {
  const qc = useQueryClient()
  const { data: automations = [] } = useQuery({ queryKey: ['automations'], queryFn: getAutomations })
  const { data: devices = [] } = useQuery({ queryKey: ['devices'], queryFn: getDevices })
  const [showAdd, setShowAdd] = useState(false)
  const [editAutomation, setEditAutomation] = useState<Automation | null>(null)

  const createMutation = useMutation({
    mutationFn: createAutomation,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['automations'] }); setShowAdd(false) },
  })

  const toggleMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => updateAutomation(id, { enabled }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['automations'] }),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<AutomationCreate> }) => updateAutomation(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['automations'] }); setEditAutomation(null) },
  })

  const deleteMutation = useMutation({
    mutationFn: deleteAutomation,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['automations'] }),
  })

  const triggerLabel = (a: Automation) => {
    const t = a.trigger
    if (t.type === 'time') return `⏰ cron: ${(t as { cron: string }).cron}`
    if (t.type === 'sensor_threshold') {
      const dev = devices.find(d => d.id === (t as { device_id: string }).device_id)
      return `📊 ${dev?.name ?? '?'} › ${(t as { metric: string }).metric} ${(t as { operator: string }).operator} ${(t as { value: number }).value}`
    }
    return `🔌 ${t.type}`
  }

  const conditionsLabel = (a: Automation) => {
    if (!a.conditions.length) return null
    return a.conditions.map(c => {
      if (c.type === 'time_range') return `🕐 ${(c as { start: string }).start}–${(c as { end: string }).end}`
      if (c.type === 'device_state') {
        const dev = devices.find(d => d.id === (c as { device_id: string }).device_id)
        return `🔌 ${dev?.name ?? '?'} = ${(c as { value: string }).value}`
      }
      return (c as { type: string }).type
    }).join(' & ')
  }

  const actionsLabel = (a: Automation) => {
    if (!a.actions.length) return 'Нет действий'
    return a.actions.map(ac => {
      if (ac.type === 'set_device_state') {
        const dev = devices.find(d => d.id === (ac as { device_id: string }).device_id)
        return `🔌 ${dev?.name ?? '?'}`
      }
      if (ac.type === 'send_telegram') return '📩 Telegram'
      if (ac.type === 'publish_mqtt') return `📨 ${(ac as { topic: string }).topic}`
      if (ac.type === 'wait') return `⏳ ${(ac as { seconds: number }).seconds}с`
      return (ac as { type: string }).type
    }).join(' → ')
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Автоматизации</h1>
        <button onClick={() => setShowAdd(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors">
          + Добавить
        </button>
      </div>

      {automations.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-700 p-12 text-center">
          <p className="text-gray-500">Нет автоматизаций.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {automations.map((a) => (
            <div key={a.id} className="rounded-xl border border-gray-800 bg-gray-900 px-5 py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full flex-shrink-0 ${a.enabled ? 'bg-green-500' : 'bg-gray-600'}`} />
                    <p className="font-semibold text-white truncate">{a.name}</p>
                  </div>
                  <p className="mt-1 text-sm text-gray-500">{triggerLabel(a)}</p>
                  {conditionsLabel(a) && (
                    <p className="mt-0.5 text-xs text-gray-500">если {conditionsLabel(a)}</p>
                  )}
                  <p className="mt-0.5 text-xs text-gray-600">{actionsLabel(a)}</p>
                  {a.last_triggered && (
                    <p className="mt-0.5 text-xs text-gray-700">
                      Последний запуск: {formatDistanceToNow(new Date(a.last_triggered), { addSuffix: true, locale: ru })}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => toggleMutation.mutate({ id: a.id, enabled: !a.enabled })}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${a.enabled ? 'bg-green-900/60 text-green-400 hover:bg-green-900' : 'bg-gray-800 text-gray-400 hover:bg-gray-700'}`}
                  >
                    {a.enabled ? 'Вкл' : 'Выкл'}
                  </button>
                  <button onClick={() => setEditAutomation(a)} className="rounded-lg px-3 py-1.5 text-xs bg-gray-800 text-gray-300 hover:bg-gray-700 transition-colors">
                    Изменить
                  </button>
                  <button
                    onClick={() => { if (confirm('Удалить автоматизацию?')) deleteMutation.mutate(a.id) }}
                    className="rounded-lg px-3 py-1.5 text-xs bg-gray-800 text-gray-300 hover:bg-red-900 hover:text-red-400 transition-colors"
                  >
                    Удалить
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <Modal title="Новая автоматизация" onClose={() => setShowAdd(false)}>
          <AutomationForm devices={devices} onSubmit={d => createMutation.mutate(d)} loading={createMutation.isPending} />
        </Modal>
      )}

      {editAutomation && (
        <Modal title="Изменить автоматизацию" onClose={() => setEditAutomation(null)}>
          <AutomationForm
            initial={editAutomation}
            devices={devices}
            onSubmit={d => updateMutation.mutate({ id: editAutomation.id, data: d })}
            loading={updateMutation.isPending}
          />
        </Modal>
      )}
    </div>
  )
}
