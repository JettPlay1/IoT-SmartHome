import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getDevices } from '../api/devices'
import { getTelemetry } from '../api/telemetry'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import { format } from 'date-fns'

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6']
const HOURS_OPTIONS = [1, 6, 24, 72, 168]

export function Telemetry() {
  const { data: devices = [] } = useQuery({ queryKey: ['devices'], queryFn: getDevices })
  const [selectedId, setSelectedId] = useState('')
  const [hours, setHours] = useState(24)
  const [metric, setMetric] = useState('')

  const { data: points = [], isLoading } = useQuery({
    queryKey: ['telemetry', selectedId, hours, metric],
    queryFn: () => getTelemetry(selectedId, metric || undefined, hours),
    enabled: !!selectedId,
  })

  // Сгруппировать по времени и транспонировать для recharts
  const metrics = [...new Set(points.map((p) => p.metric))]

  const chartData = (() => {
    if (!points.length) return []
    const byTime: Record<string, Record<string, number>> = {}
    for (const p of points) {
      if (p.value == null) continue
      const t = format(new Date(p.timestamp), 'dd.MM HH:mm')
      byTime[t] = { ...byTime[t], [p.metric]: p.value }
    }
    return Object.entries(byTime)
      .map(([time, vals]) => ({ time, ...vals }))
      .reverse()
  })()

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-white">Телеметрия</h1>

      {/* Controls */}
      <div className="flex flex-wrap gap-3">
        <select
          value={selectedId}
          onChange={(e) => { setSelectedId(e.target.value); setMetric('') }}
          className="rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
        >
          <option value="">— выберите устройство —</option>
          {devices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>

        <select
          value={metric}
          onChange={(e) => setMetric(e.target.value)}
          disabled={!selectedId}
          className="rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none disabled:opacity-40"
        >
          <option value="">Все метрики</option>
          {[...new Set(points.map((p) => p.metric))].map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>

        <div className="flex rounded-lg overflow-hidden border border-gray-700">
          {HOURS_OPTIONS.map((h) => (
            <button
              key={h}
              onClick={() => setHours(h)}
              className={`px-3 py-2 text-sm transition-colors ${hours === h ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:bg-gray-700'}`}
            >
              {h < 24 ? `${h}ч` : `${h / 24}д`}
            </button>
          ))}
        </div>
      </div>

      {/* Chart */}
      {!selectedId && (
        <div className="rounded-xl border border-dashed border-gray-700 p-12 text-center">
          <p className="text-gray-500">Выберите устройство для просмотра данных.</p>
        </div>
      )}

      {selectedId && isLoading && <p className="text-gray-500">Загрузка данных...</p>}

      {selectedId && !isLoading && chartData.length === 0 && (
        <div className="rounded-xl border border-dashed border-gray-700 p-12 text-center">
          <p className="text-gray-500">Нет данных за выбранный период.</p>
        </div>
      )}

      {chartData.length > 0 && (
        <div className="rounded-xl border border-gray-800 bg-gray-900 p-5">
          <ResponsiveContainer width="100%" height={350}>
            <LineChart data={chartData} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
              <XAxis
                dataKey="time"
                tick={{ fill: '#9ca3af', fontSize: 11 }}
                interval="preserveStartEnd"
              />
              <YAxis tick={{ fill: '#9ca3af', fontSize: 11 }} />
              <Tooltip
                contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: '8px' }}
                labelStyle={{ color: '#e5e7eb' }}
                itemStyle={{ color: '#d1d5db' }}
              />
              <Legend wrapperStyle={{ color: '#9ca3af' }} />
              {metrics.map((m, i) => (
                <Line
                  key={m}
                  type="monotone"
                  dataKey={m}
                  stroke={COLORS[i % COLORS.length]}
                  dot={false}
                  strokeWidth={2}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Raw table */}
      {points.length > 0 && (
        <div className="rounded-xl border border-gray-800 bg-gray-900 overflow-auto max-h-64">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800">
                <th className="px-4 py-2 text-left text-gray-400">Время</th>
                <th className="px-4 py-2 text-left text-gray-400">Метрика</th>
                <th className="px-4 py-2 text-right text-gray-400">Значение</th>
              </tr>
            </thead>
            <tbody>
              {points.slice(0, 100).map((p, i) => (
                <tr key={i} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                  <td className="px-4 py-1.5 text-gray-400 font-mono text-xs">
                    {format(new Date(p.timestamp), 'dd.MM.yyyy HH:mm:ss')}
                  </td>
                  <td className="px-4 py-1.5 text-gray-300">{p.metric}</td>
                  <td className="px-4 py-1.5 text-right text-white font-mono">
                    {p.value != null ? p.value.toFixed(2) : p.value_str ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
