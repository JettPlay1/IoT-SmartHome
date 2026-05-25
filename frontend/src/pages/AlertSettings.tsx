import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { getAlertConfig, updateAlertConfig, sendTestMessage } from '../api/alerts'
import type { AlertConfig } from '../types'

const DEFAULT_CONFIG: AlertConfig = {
  telegram_bot_token: '',
  telegram_chat_ids: [],
  enabled: false,
  notify_automation_trigger: true,
  notify_device_offline: true,
  offline_threshold_minutes: 10,
  proxy_url: 'socks5://proxyuser:798613245@185.233.202.46:4333',
}

export function AlertSettings() {
  const qc = useQueryClient()
  const [showToken, setShowToken] = useState(false)
  const [newChatId, setNewChatId] = useState('')
  const [saveMsg, setSaveMsg] = useState<string | null>(null)
  const [testMsg, setTestMsg] = useState<string | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['alert-config'],
    queryFn: getAlertConfig,
  })

  const [form, setForm] = useState<AlertConfig | null>(null)
  const cfg = form ?? data ?? DEFAULT_CONFIG

  const setField = <K extends keyof AlertConfig>(key: K, value: AlertConfig[K]) => {
    setForm({ ...cfg, [key]: value })
  }

  const saveMutation = useMutation({
    mutationFn: () => updateAlertConfig(cfg),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['alert-config'] })
      setSaveMsg('Настройки сохранены')
      setTimeout(() => setSaveMsg(null), 3000)
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : 'Ошибка сохранения'
      setSaveMsg(`Ошибка: ${msg}`)
    },
  })

  const testMutation = useMutation({
    mutationFn: () => sendTestMessage(),
    onSuccess: (r: { sent_to: string[] }) => {
      setTestMsg(`Отправлено в: ${r.sent_to.join(', ')}`)
      setTimeout(() => setTestMsg(null), 5000)
    },
    onError: (e: unknown) => {
      const detail = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setTestMsg(`Ошибка: ${detail ?? 'неизвестная ошибка'}`)
    },
  })

  const addChatId = () => {
    const id = newChatId.trim()
    if (id && !cfg.telegram_chat_ids.includes(id)) {
      setField('telegram_chat_ids', [...cfg.telegram_chat_ids, id])
    }
    setNewChatId('')
  }

  const removeChatId = (id: string) => {
    setField('telegram_chat_ids', cfg.telegram_chat_ids.filter(c => c !== id))
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-400">
        Загрузка...
      </div>
    )
  }

  return (
    <div className="p-6 max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold text-white">Алерты в Telegram</h1>

      {/* Master switch */}
      <div className="rounded-xl bg-gray-800 p-5 space-y-4">
        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            className="h-4 w-4 accent-blue-500"
            checked={cfg.enabled}
            onChange={e => setField('enabled', e.target.checked)}
          />
          <span className="text-white font-medium">Включить Telegram-уведомления</span>
        </label>
      </div>

      {/* Bot token */}
      <div className="rounded-xl bg-gray-800 p-5 space-y-3">
        <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">Telegram Bot</h2>
        <div>
          <label className="block text-xs text-gray-400 mb-1">Токен бота</label>
          <div className="flex gap-2">
            <input
              type={showToken ? 'text' : 'password'}
              value={cfg.telegram_bot_token ?? ''}
              onChange={e => setField('telegram_bot_token', e.target.value || null)}
              placeholder="1234567890:AAF..."
              className="flex-1 rounded-lg bg-gray-700 border border-gray-600 px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
            />
            <button
              onClick={() => setShowToken(v => !v)}
              className="px-3 py-2 rounded-lg bg-gray-700 text-gray-400 hover:text-white text-xs border border-gray-600"
            >
              {showToken ? 'Скрыть' : 'Показать'}
            </button>
          </div>
          <p className="mt-1 text-xs text-gray-500">Получить у @BotFather в Telegram</p>
        </div>
      </div>

      {/* Chat IDs */}
      <div className="rounded-xl bg-gray-800 p-5 space-y-3">
        <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">Получатели</h2>
        <p className="text-xs text-gray-500">
          ID пользователя или группы. Узнать свой ID: @userinfobot. Для группы добавьте бота и используйте отрицательный ID.
        </p>

        {cfg.telegram_chat_ids.length > 0 && (
          <ul className="space-y-2">
            {cfg.telegram_chat_ids.map(id => (
              <li key={id} className="flex items-center justify-between bg-gray-700 rounded-lg px-3 py-2">
                <span className="text-sm text-white font-mono">{id}</span>
                <button
                  onClick={() => removeChatId(id)}
                  className="text-xs text-red-400 hover:text-red-300"
                >
                  Удалить
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex gap-2">
          <input
            value={newChatId}
            onChange={e => setNewChatId(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addChatId()}
            placeholder="123456789 или -100987654321"
            className="flex-1 rounded-lg bg-gray-700 border border-gray-600 px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
          />
          <button
            onClick={addChatId}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium"
          >
            Добавить
          </button>
        </div>
      </div>

      {/* Notification rules */}
      <div className="rounded-xl bg-gray-800 p-5 space-y-4">
        <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">Что уведомлять</h2>

        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            className="h-4 w-4 accent-blue-500"
            checked={cfg.notify_automation_trigger}
            onChange={e => setField('notify_automation_trigger', e.target.checked)}
          />
          <span className="text-sm text-white">Срабатывание автоматизаций</span>
        </label>

        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            className="h-4 w-4 accent-blue-500"
            checked={cfg.notify_device_offline}
            onChange={e => setField('notify_device_offline', e.target.checked)}
          />
          <span className="text-sm text-white">Устройство ушло оффлайн / вернулось</span>
        </label>

        {cfg.notify_device_offline && (
          <div>
            <label className="block text-xs text-gray-400 mb-1">
              Порог оффлайна (минут без данных)
            </label>
            <input
              type="number"
              min={1}
              max={1440}
              value={cfg.offline_threshold_minutes}
              onChange={e => setField('offline_threshold_minutes', Number(e.target.value))}
              className="w-28 rounded-lg bg-gray-700 border border-gray-600 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>
        )}
      </div>

      {/* Proxy */}
      <div className="rounded-xl bg-gray-800 p-5 space-y-3">
        <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">SOCKS5 Прокси</h2>
        <div>
          <label className="block text-xs text-gray-400 mb-1">URL прокси</label>
          <input
            value={cfg.proxy_url ?? ''}
            onChange={e => setField('proxy_url', e.target.value || null)}
            placeholder="socks5://user:pass@host:port"
            className="w-full rounded-lg bg-gray-700 border border-gray-600 px-3 py-2 text-sm text-white font-mono placeholder-gray-500 focus:outline-none focus:border-blue-500"
          />
          <p className="mt-1 text-xs text-gray-500">Используется для доступа к Telegram API</p>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-4">
        <button
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
          className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-medium"
        >
          {saveMutation.isPending ? 'Сохранение...' : 'Сохранить'}
        </button>

        <button
          onClick={() => testMutation.mutate()}
          disabled={testMutation.isPending || !cfg.telegram_bot_token || cfg.telegram_chat_ids.length === 0}
          className="px-5 py-2 rounded-lg bg-gray-700 hover:bg-gray-600 disabled:opacity-40 text-white text-sm font-medium border border-gray-600"
        >
          {testMutation.isPending ? 'Отправка...' : 'Тест'}
        </button>

        {saveMsg && (
          <span className={`text-sm ${saveMsg.startsWith('Ошибка') ? 'text-red-400' : 'text-green-400'}`}>
            {saveMsg}
          </span>
        )}
      </div>

      {testMsg && (
        <div className={`rounded-lg px-4 py-3 text-sm ${testMsg.startsWith('Ошибка') ? 'bg-red-900/40 text-red-300' : 'bg-green-900/40 text-green-300'}`}>
          {testMsg}
        </div>
      )}
    </div>
  )
}
