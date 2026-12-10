import type { OverviewExecutionDay, OverviewInstanceCounts } from '@/api/types'
import { statusLabel } from '@/utils/status'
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
): EChartsCoreOption {
    const keys = [
        ...order.filter((k) => (byStatus[k] || 0) > 0),
        ...Object.keys(byStatus).filter((k) => !order.includes(k) && (byStatus[k] || 0) > 0),
    ]
    const data = keys.map((k) => ({
        name: statusLabel(k),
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
