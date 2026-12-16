import type {
    ExecutionLogBucket,
    OverviewExecutionDay,
    OverviewInstanceCounts,
    ScheduleCountItem,
    ScheduleHeatCell,
    ScheduleHourPoint,
} from '@/api/types'
import { executionLinkLabel, statusLabel } from '@/utils/status'
import type { EChartsCoreOption } from 'echarts/core'

/** 与 theme.css 语义色对齐 */
const C = {
    primary: '#7147e8',
    success: '#0e9f6e',
    warning: '#d97706',
    danger: '#e02424',
    info: '#3f83f8',
    muted: '#9ca3af',
    empty: '#e5e7eb',
} as const

const EXEC_STATUS_COLOR: Record<string, string> = {
    SUCCEEDED: C.success,
    FAILED: C.danger,
    TIMED_OUT: '#c81e1e',
    CANCELLED: C.muted,
    SKIPPED: '#b0b5bf',
    RUNNING: C.primary,
    DISPATCHING: '#8b6cf0',
    QUEUED: C.info,
    PENDING: '#60a5fa',
    RETRY_WAIT: C.warning,
}

const INSTANCE_STATUS_COLOR: Record<string, string> = {
    ONLINE: C.success,
    SUSPECT: C.warning,
    OFFLINE: C.muted,
    DRAINING: '#f59e0b',
    REGISTERING: C.info,
}

const TRIGGER_STATUS_COLOR: Record<string, string> = {
    FIRED: C.success,
    SKIPPED: C.muted,
    PENDING: C.info,
    CLAIMED: C.primary,
    CANCELLED: '#b0b5bf',
}

export interface TriggerDayPoint {
    date: string
    total: number
    pending: number
    claimed: number
    fired: number
    skipped: number
    cancelled: number
}

export interface TriggerExecutionDayPoint {
    date: string
    total: number
    counts?: Record<string, number>
}

export interface ExecutionDayPoint {
    date: string
    total: number
    success: number
    failed: number
    canceled?: number
    running?: number
}

export function executionTrendOption(
    days: ExecutionDayPoint[] | OverviewExecutionDay[],
    opts: { compact?: boolean } = {},
): EChartsCoreOption {
    const compact = !!opts.compact
    const cats = days.map((d) => d.date.slice(5))
    return {
        color: [C.success, C.danger, C.muted, C.primary],
        tooltip: { trigger: 'axis' },
        legend: {
            data: ['成功', '失败', '取消', '运行中'],
            top: 0,
            itemWidth: compact ? 8 : 10,
            itemHeight: compact ? 8 : 10,
            textStyle: { color: '#6b7280', fontSize: compact ? 11 : 12 },
        },
        grid: {
            left: compact ? 32 : 40,
            right: 12,
            top: compact ? 28 : 36,
            bottom: compact ? 20 : 28,
        },
        xAxis: {
            type: 'category',
            data: cats,
            boundaryGap: true,
            axisLine: { lineStyle: { color: '#e7e8ee' } },
            axisTick: { show: false },
            axisLabel: { color: '#6b7280', fontSize: compact ? 11 : 12 },
        },
        yAxis: {
            type: 'value',
            minInterval: 1,
            splitLine: { lineStyle: { color: '#f0f1f5', type: 'dashed' } },
            axisLabel: { color: '#6b7280', fontSize: compact ? 11 : 12 },
        },
        series: [
            {
                name: '成功',
                type: 'bar',
                stack: 'exec',
                barMaxWidth: compact ? 18 : 28,
                itemStyle: { color: C.success, borderRadius: [0, 0, 0, 0] },
                emphasis: { focus: 'series' },
                data: days.map((d) => d.success),
            },
            {
                name: '失败',
                type: 'bar',
                stack: 'exec',
                barMaxWidth: compact ? 18 : 28,
                itemStyle: { color: C.danger },
                emphasis: { focus: 'series' },
                data: days.map((d) => d.failed),
            },
            {
                name: '取消',
                type: 'bar',
                stack: 'exec',
                barMaxWidth: compact ? 18 : 28,
                itemStyle: { color: C.muted },
                emphasis: { focus: 'series' },
                data: days.map((d) => ('canceled' in d ? d.canceled || 0 : 0)),
            },
            {
                name: '运行中',
                type: 'bar',
                stack: 'exec',
                barMaxWidth: compact ? 18 : 28,
                itemStyle: { color: C.primary, borderRadius: [3, 3, 0, 0] },
                emphasis: { focus: 'series' },
                data: days.map((d) => ('running' in d ? d.running || 0 : 0)),
            },
        ],
    }
}

function pieBase(extra?: Partial<EChartsCoreOption>): EChartsCoreOption {
    return {
        tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
        ...extra,
    }
}

export function instanceStatusPieOption(counts: OverviewInstanceCounts): EChartsCoreOption {
    const data = (
        [
            ['ONLINE', counts.ONLINE],
            ['SUSPECT', counts.SUSPECT],
            ['OFFLINE', counts.OFFLINE],
            ['DRAINING', counts.DRAINING],
            ['REGISTERING', counts.REGISTERING],
        ] as const
    )
        .filter(([, v]) => v > 0)
        .map(([k, v]) => ({
            name: statusLabel(k),
            value: v,
            itemStyle: { color: INSTANCE_STATUS_COLOR[k] || C.info },
        }))

    return pieBase({
        legend: {
            orient: 'vertical',
            right: 8,
            top: 'middle',
            itemWidth: 10,
            itemHeight: 10,
            textStyle: { color: '#6b7280', fontSize: 12 },
        },
        series: [
            {
                type: 'pie',
                radius: ['42%', '68%'],
                center: ['40%', '50%'],
                avoidLabelOverlap: true,
                label: { color: '#4b5563', formatter: '{b}\n{c}' },
                itemStyle: { borderColor: '#fff', borderWidth: 2 },
                data: data.length ? data : [{ name: '暂无', value: 0, itemStyle: { color: C.empty } }],
            },
        ],
    })
}

function statusPieFromMap(
    byStatus: Record<string, number>,
    colorMap: Record<string, string>,
    order: string[],
    labelOf: (status: string) => string = statusLabel,
): EChartsCoreOption {
    const keys = [
        ...order.filter((k) => (byStatus[k] || 0) > 0),
        ...Object.keys(byStatus).filter((k) => !order.includes(k) && (byStatus[k] || 0) > 0),
    ]
    const data = keys.map((k) => ({
        name: labelOf(k),
        value: byStatus[k],
        itemStyle: { color: colorMap[k] || C.info },
    }))

    return pieBase({
        legend: {
            type: 'scroll',
            bottom: 0,
            itemWidth: 10,
            itemHeight: 10,
            textStyle: { color: '#6b7280', fontSize: 12 },
        },
        series: [
            {
                type: 'pie',
                radius: ['40%', '65%'],
                center: ['50%', '45%'],
                label: { color: '#4b5563', formatter: '{b} {c}' },
                itemStyle: { borderColor: '#fff', borderWidth: 2 },
                data: data.length ? data : [{ name: '暂无', value: 0, itemStyle: { color: C.empty } }],
            },
        ],
    })
}

/** 无数据时只显示「暂无」，避免空坐标系看起来像图表没画出来。 */
export function emptyChartOption(text = '暂无'): EChartsCoreOption {
    return {
        graphic: [
            {
                type: 'text',
                left: 'center',
                top: 'middle',
                style: {
                    text,
                    fill: '#9ca3af',
                    fontSize: 14,
                    fontWeight: 500,
                },
            },
        ],
    }
}

export function statusPieOption(byStatus: Record<string, number>): EChartsCoreOption {
    return statusPieFromMap(byStatus, EXEC_STATUS_COLOR, [
        'SUCCEEDED',
        'FAILED',
        'TIMED_OUT',
        'RUNNING',
        'DISPATCHING',
        'QUEUED',
        'PENDING',
        'RETRY_WAIT',
        'CANCELLED',
        'SKIPPED',
    ])
}

export function triggerTrendOption(days: TriggerDayPoint[]): EChartsCoreOption {
    const cats = days.map((d) => d.date.slice(5))
    const seriesSpec: Array<{ name: string; key: keyof TriggerDayPoint; color: string }> = [
        { name: '已触发', key: 'fired', color: C.success },
        { name: '已跳过', key: 'skipped', color: C.muted },
        { name: '待处理', key: 'pending', color: C.info },
        { name: '已领取', key: 'claimed', color: C.primary },
        { name: '已取消', key: 'cancelled', color: '#b0b5bf' },
    ]
    return {
        color: seriesSpec.map((s) => s.color),
        tooltip: { trigger: 'axis' },
        legend: {
            data: seriesSpec.map((s) => s.name),
            top: 0,
            itemWidth: 10,
            itemHeight: 10,
            textStyle: { color: '#6b7280', fontSize: 12 },
        },
        grid: { left: 40, right: 16, top: 36, bottom: 28 },
        xAxis: {
            type: 'category',
            data: cats,
            boundaryGap: true,
            axisLine: { lineStyle: { color: '#e7e8ee' } },
            axisTick: { show: false },
            axisLabel: { color: '#6b7280' },
        },
        yAxis: {
            type: 'value',
            minInterval: 1,
            splitLine: { lineStyle: { color: '#f0f1f5', type: 'dashed' } },
            axisLabel: { color: '#6b7280' },
        },
        series: seriesSpec.map((s, i) => ({
            name: s.name,
            type: 'bar',
            stack: 'trig',
            barMaxWidth: 28,
            itemStyle: {
                color: s.color,
                borderRadius: i === seriesSpec.length - 1 ? [3, 3, 0, 0] : [0, 0, 0, 0],
            },
            emphasis: { focus: 'series' },
            data: days.map((d) => Number(d[s.key]) || 0),
        })),
    }
}

export function triggerStatusPieOption(byStatus: Record<string, number>): EChartsCoreOption {
    return statusPieFromMap(byStatus, TRIGGER_STATUS_COLOR, [
        'FIRED',
        'SKIPPED',
        'PENDING',
        'CLAIMED',
        'CANCELLED',
    ])
}

const EXECUTION_LINK_ORDER = [
    'SUCCEEDED',
    'FAILED',
    'TIMED_OUT',
    'CANCELLED',
    'SKIPPED',
    'RUNNING',
    'DISPATCHING',
    'QUEUED',
    'PENDING',
    'RETRY_WAIT',
    'UNKNOWN',
    'NONE',
]

const EXECUTION_LINK_COLOR: Record<string, string> = {
    ...EXEC_STATUS_COLOR,
    UNKNOWN: C.muted,
    NONE: '#94a3b8',
}

/** 触点按对应执行状态的堆叠趋势。NONE 单独成系列，不并入失败。 */
export function triggerExecutionTrendOption(days: TriggerExecutionDayPoint[]): EChartsCoreOption {
    const present = new Set<string>()
    for (const day of days) {
        for (const [key, value] of Object.entries(day.counts || {})) {
            if ((value || 0) > 0) present.add(key)
        }
    }
    const ordered = [
        ...EXECUTION_LINK_ORDER.filter((key) => present.has(key)),
        ...[...present].filter((key) => !EXECUTION_LINK_ORDER.includes(key)).sort(),
    ]
    const cats = days.map((day) => day.date.slice(5))
    const series = ordered.map((key, index) => ({
        name: executionLinkLabel(key),
        type: 'bar' as const,
        stack: 'exec-link',
        barMaxWidth: 28,
        itemStyle: {
            color: EXECUTION_LINK_COLOR[key] || C.info,
            borderRadius: index === ordered.length - 1 ? [3, 3, 0, 0] : [0, 0, 0, 0],
        },
        emphasis: { focus: 'series' as const },
        data: days.map((day) => Number(day.counts?.[key]) || 0),
    }))
    return {
        color: ordered.map((key) => EXECUTION_LINK_COLOR[key] || C.info),
        tooltip: { trigger: 'axis' },
        legend: {
            type: 'scroll',
            data: series.map((item) => item.name),
            top: 0,
            itemWidth: 10,
            itemHeight: 10,
            textStyle: { color: '#6b7280', fontSize: 12 },
        },
        grid: { left: 40, right: 16, top: 36, bottom: 28 },
        xAxis: {
            type: 'category',
            data: cats,
            boundaryGap: true,
            axisLine: { lineStyle: { color: '#e7e8ee' } },
            axisTick: { show: false },
            axisLabel: { color: '#6b7280' },
        },
        yAxis: {
            type: 'value',
            minInterval: 1,
            splitLine: { lineStyle: { color: '#f0f1f5', type: 'dashed' } },
            axisLabel: { color: '#6b7280' },
        },
        series: series.length
            ? series
            : [
                {
                    name: '暂无',
                    type: 'bar',
                    data: days.map(() => 0),
                    itemStyle: { color: C.empty },
                },
            ],
    }
}

export function triggerExecutionPieOption(byStatus: Record<string, number>): EChartsCoreOption {
    return statusPieFromMap(byStatus, EXECUTION_LINK_COLOR, EXECUTION_LINK_ORDER, executionLinkLabel)
}

const NEXT_FIRE_META = [
    { key: 'overdue', name: '已过期', color: C.danger },
    { key: 'within_1h', name: '1 小时内', color: C.warning },
    { key: 'within_24h', name: '1–24 小时', color: C.primary },
    { key: 'later', name: '24 小时后', color: C.info },
    { key: 'missing', name: '无下次触发', color: '#c2410c' },
    { key: 'no_cron', name: '无 Cron', color: C.muted },
] as const

export function scheduleNextFireOption(
    items: ScheduleCountItem[] | undefined,
    highlight: string[] = [],
): EChartsCoreOption {
    const counts = new Map((items || []).map((item) => [item.key, item.count]))
    const active = new Set(highlight)
    const dim = active.size > 0
    return {
        tooltip: { trigger: 'axis' },
        grid: { left: 36, right: 12, top: 16, bottom: 28 },
        xAxis: {
            type: 'category',
            data: NEXT_FIRE_META.map((item) => item.name),
            axisLine: { lineStyle: { color: '#e7e8ee' } },
            axisTick: { show: false },
            axisLabel: { color: '#6b7280', fontSize: 11 },
        },
        yAxis: {
            type: 'value',
            minInterval: 1,
            splitLine: { lineStyle: { color: '#f0f1f5', type: 'dashed' } },
            axisLabel: { color: '#6b7280', fontSize: 11 },
        },
        series: [
            {
                type: 'bar',
                barMaxWidth: 36,
                cursor: 'pointer',
                data: NEXT_FIRE_META.map((item) => ({
                    value: counts.get(item.key) || 0,
                    itemStyle: {
                        color: item.color,
                        borderRadius: [3, 3, 0, 0],
                        opacity: dim && !active.has(item.key) ? 0.28 : 1,
                    },
                })),
            },
        ],
    }
}

export function scheduleDensityOption(hours: ScheduleHourPoint[] | undefined): EChartsCoreOption {
    const points = hours || []
    const labels = points.map((item) => {
        const date = new Date(item.at)
        if (Number.isNaN(date.getTime())) return ''
        return new Intl.DateTimeFormat('zh-CN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
            timeZone: 'Asia/Shanghai',
        }).format(date)
    })
    return {
        tooltip: {
            trigger: 'axis',
            formatter(raw: unknown) {
                const row = (Array.isArray(raw) ? raw[0] : raw) as { dataIndex?: number }
                const point = points[row?.dataIndex ?? -1]
                if (!point) return ''
                const when = new Intl.DateTimeFormat('zh-CN', {
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                    timeZone: 'Asia/Shanghai',
                }).format(new Date(point.at))
                return `${when}<br/>${point.count} 个触点`
            },
        },
        grid: { left: 36, right: 12, top: 16, bottom: 48 },
        xAxis: {
            type: 'category',
            data: labels,
            axisLine: { lineStyle: { color: '#e7e8ee' } },
            axisTick: { show: false },
            axisLabel: { color: '#6b7280', fontSize: 10, rotate: 45 },
        },
        yAxis: {
            type: 'value',
            minInterval: 1,
            splitLine: { lineStyle: { color: '#f0f1f5', type: 'dashed' } },
            axisLabel: { color: '#6b7280', fontSize: 11 },
        },
        series: [
            {
                type: 'bar',
                barMaxWidth: 18,
                cursor: 'pointer',
                itemStyle: { color: C.primary, borderRadius: [3, 3, 0, 0] },
                data: points.map((item) => item.count),
            },
        ],
    }
}

export function scheduleRangeHeatOption(
    days: string[] | undefined,
    cells: ScheduleHeatCell[] | undefined,
    grain: 'minute' | 'hour',
    selected?: { date: string; hour: number; minute?: number },
    noun = '条排班',
): EChartsCoreOption {
    const axisDays = days?.length ? days : []
    const counts = new Map<string, number>()
    for (const cell of cells || []) {
        const id = grain === 'minute' ? `${cell.date}|${cell.hour}|${cell.minute ?? 0}` : `${cell.date}|${cell.hour}`
        counts.set(id, cell.count)
    }
    let max = 1
    const data: Array<{ value: [number, number, number]; itemStyle?: { borderColor: string; borderWidth: number } }> = []
    if (grain === 'minute') {
        axisDays.forEach((date, dayIndex) => {
            for (let hour = 0; hour < 24; hour++) {
                const x = dayIndex * 24 + hour
                for (let minute = 0; minute < 60; minute++) {
                    const count = counts.get(`${date}|${hour}|${minute}`) || 0
                    if (count <= 0) continue
                    if (count > max) max = count
                    const on = selected?.date === date && selected.hour === hour && selected.minute === minute
                    data.push({
                        value: [x, minute, count],
                        itemStyle: on ? { borderColor: '#1f2937', borderWidth: 1.5 } : undefined,
                    })
                }
            }
        })
    } else {
        axisDays.forEach((date, dayIndex) => {
            for (let hour = 0; hour < 24; hour++) {
                const count = counts.get(`${date}|${hour}`) || 0
                if (count <= 0) continue
                if (count > max) max = count
                const on = selected?.date === date && selected.hour === hour && selected.minute == null
                data.push({
                    value: [dayIndex, hour, count],
                    itemStyle: on ? { borderColor: '#1f2937', borderWidth: 1.5 } : undefined,
                })
            }
        })
    }
    const xLabels = grain === 'minute'
        ? axisDays.flatMap((date) => Array.from({ length: 24 }, (_, hour) => (hour === 0 || hour === 12 ? `${date.slice(5)} ${String(hour).padStart(2, '0')}` : '')))
        : axisDays.map((date) => date.slice(5))
    const yLabels = grain === 'minute'
        ? Array.from({ length: 60 }, (_, minute) => String(minute).padStart(2, '0'))
        : Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'))
    return {
        tooltip: {
            formatter(raw: unknown) {
                const row = raw as { value?: number[] }
                const value = row.value || [0, 0, 0]
                const x = value[0] ?? 0
                const y = value[1] ?? 0
                const count = value[2] ?? 0
                if (grain === 'minute') {
                    const date = axisDays[Math.floor(x / 24)] || ''
                    const hour = String(x % 24).padStart(2, '0')
                    const minute = String(y).padStart(2, '0')
                    return `${date} ${hour}:${minute}<br/>${count} ${noun}`
                }
                const date = axisDays[x] || ''
                return `${date} ${String(y).padStart(2, '0')}:00<br/>${count} ${noun}`
            },
        },
        grid: { left: 44, right: 64, top: 12, bottom: grain === 'minute' ? 48 : 36 },
        xAxis: {
            type: 'category',
            data: xLabels,
            splitArea: { show: true },
            axisLine: { lineStyle: { color: '#e7e8ee' } },
            axisTick: { show: false },
            axisLabel: {
                color: '#6b7280',
                fontSize: 10,
                interval: grain === 'minute'
                    ? (_index: number, value: string) => value !== ''
                    : Math.max(0, Math.ceil(axisDays.length / 12) - 1),
                hideOverlap: true,
                rotate: grain === 'hour' && axisDays.length > 14 ? 45 : 0,
            },
        },
        yAxis: {
            type: 'category',
            name: grain === 'minute' ? '分' : '时',
            inverse: true,
            data: yLabels,
            splitArea: { show: true },
            axisLine: { lineStyle: { color: '#e7e8ee' } },
            axisTick: { show: false },
            axisLabel: { color: '#6b7280', fontSize: 10, interval: grain === 'minute' ? 9 : 1 },
            nameTextStyle: { color: '#6b7280', fontSize: 11 },
        },
        visualMap: {
            min: 1,
            max,
            calculable: false,
            orient: 'vertical',
            right: 0,
            top: 'middle',
            itemHeight: 120,
            text: ['多', '少'],
            textStyle: { color: '#6b7280', fontSize: 11 },
            inRange: { color: ['#dbeafe', '#38bdf8', '#facc15', '#f97316', '#dc2626'] },
        },
        series: [
            {
                type: 'heatmap',
                cursor: 'pointer',
                data,
                progressive: 4000,
                emphasis: { itemStyle: { shadowBlur: 6, shadowColor: 'rgba(220,38,38,0.35)' } },
            },
        ],
    }
}

const LOG_LEVEL_COLOR: Record<string, string> = {
    DEBUG: C.muted,
    INFO: C.info,
    WARN: C.warning,
    ERROR: C.danger,
}

export function logTrendOption(buckets: ExecutionLogBucket[] | undefined): EChartsCoreOption {
    const points = buckets || []
    const cats = points.map((item) => (item.key.length > 10 ? item.key.slice(5) : item.key.slice(5)))
    const seriesSpec = [
        { name: '调试', key: 'debug' as const, color: LOG_LEVEL_COLOR.DEBUG },
        { name: '信息', key: 'info' as const, color: LOG_LEVEL_COLOR.INFO },
        { name: '警告', key: 'warn' as const, color: LOG_LEVEL_COLOR.WARN },
        { name: '错误', key: 'error' as const, color: LOG_LEVEL_COLOR.ERROR },
    ]
    return {
        color: seriesSpec.map((item) => item.color),
        tooltip: { trigger: 'axis' },
        legend: {
            data: seriesSpec.map((item) => item.name),
            top: 0,
            itemWidth: 10,
            itemHeight: 10,
            textStyle: { color: '#6b7280', fontSize: 12 },
        },
        grid: { left: 40, right: 12, top: 32, bottom: 28 },
        xAxis: {
            type: 'category',
            data: cats,
            axisLine: { lineStyle: { color: '#e7e8ee' } },
            axisTick: { show: false },
            axisLabel: { color: '#6b7280', fontSize: 11 },
        },
        yAxis: {
            type: 'value',
            minInterval: 1,
            splitLine: { lineStyle: { color: '#f0f1f5', type: 'dashed' } },
            axisLabel: { color: '#6b7280', fontSize: 11 },
        },
        series: seriesSpec.map((item, index) => ({
            name: item.name,
            type: 'bar',
            stack: 'log',
            barMaxWidth: 22,
            itemStyle: {
                color: item.color,
                borderRadius: index === seriesSpec.length - 1 ? [3, 3, 0, 0] : [0, 0, 0, 0],
            },
            emphasis: { focus: 'series' },
            data: points.map((point) => point[item.key] || 0),
        })),
    }
}

export function logLevelPieOption(byLevel: Record<string, number> | undefined): EChartsCoreOption {
    const counts = byLevel || {}
    const order = ['ERROR', 'WARN', 'INFO', 'DEBUG'] as const
    const labels: Record<string, string> = { ERROR: '错误', WARN: '警告', INFO: '信息', DEBUG: '调试' }
    const data = order
        .filter((key) => (counts[key] || 0) > 0)
        .map((key) => ({
            name: labels[key],
            value: counts[key],
            itemStyle: { color: LOG_LEVEL_COLOR[key] },
        }))
    return pieBase({
        legend: {
            bottom: 0,
            itemWidth: 10,
            itemHeight: 10,
            textStyle: { color: '#6b7280', fontSize: 12 },
        },
        series: [
            {
                type: 'pie',
                radius: ['42%', '66%'],
                center: ['50%', '44%'],
                label: { color: '#4b5563', formatter: '{b}\n{c}' },
                itemStyle: { borderColor: '#fff', borderWidth: 2 },
                data: data.length ? data : [{ name: '暂无', value: 0, itemStyle: { color: C.empty } }],
            },
        ],
    })
}
