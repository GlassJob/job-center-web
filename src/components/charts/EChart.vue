<template>
  <div ref="el" class="jc-echart" :style="{ height }" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts/core'
import { BarChart, HeatmapChart, LineChart, PieChart } from 'echarts/charts'
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { ECharts, EChartsCoreOption } from 'echarts/core'

echarts.use([
  BarChart,
  HeatmapChart,
  LineChart,
  PieChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
  CanvasRenderer,
])

const props = withDefaults(
  defineProps<{
    option: EChartsCoreOption
    height?: string
  }>(),
  { height: '280px' },
)

const emit = defineEmits<{
  chartClick: [payload: { name: string; dataIndex: number; value?: number[] }]
}>()

const el = ref<HTMLDivElement | null>(null)
let chart: ECharts | null = null
let ro: ResizeObserver | null = null

function asNumberList(raw: unknown): number[] | undefined {
  if (!Array.isArray(raw) || raw.some((item) => typeof item !== 'number')) return undefined
  return raw as number[]
}

function render() {
  if (!chart || !props.option) return
  chart.setOption(props.option, { notMerge: true })
}

onMounted(() => {
  if (!el.value) return
  chart = echarts.init(el.value)
  chart.on('click', (raw) => {
    const params = raw as { name?: string; dataIndex?: number; value?: unknown; data?: unknown }
    const value = asNumberList(params.value) ?? asNumberList(params.data)
    emit('chartClick', { name: params.name ?? '', dataIndex: params.dataIndex ?? -1, value })
  })
  render()
  ro = new ResizeObserver(() => chart?.resize())
  ro.observe(el.value)
})

watch(
  () => props.option,
  () => render(),
  { deep: true },
)

onBeforeUnmount(() => {
  ro?.disconnect()
  ro = null
  chart?.dispose()
  chart = null
})
</script>

<style scoped>
.jc-echart {
  width: 100%;
  min-height: 200px;
}
</style>
