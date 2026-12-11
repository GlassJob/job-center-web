<script setup lang="ts">
import { ArrowDown, ArrowUp, Delete, InfoFilled, Plus } from '@element-plus/icons-vue'
import {
    ElButton,
    ElDatePicker,
    ElFormItem,
    ElIcon,
    ElInput,
    ElInputNumber,
    ElOption,
    ElSelect,
    ElSwitch,
    ElTimePicker,
    ElTooltip,
} from 'element-plus'
import { computed, ref, watch } from 'vue'
import { child, clone, kind, obj, own, propertyKeys, put, safeProps, seed, uiFor, unsupported, visible } from './core'
import type { Issue, Json, Schema, SchemaObject, UISchema, Widgets } from './types'

const p = withDefaults(
  defineProps<{
    schema: Schema
    modelValue?: Json
    root?: Json
    path: string
    ui: UISchema
    widgets: Widgets
    errors: Issue[]
    readonly?: boolean
    disabled?: boolean
    required?: boolean
    depth?: number
    maxDepth: number
    /** Hide outer label; used for array item editors. */
    compact?: boolean
  }>(),
  { depth: 0, compact: false },
)
const emit = defineEmits<{ 'update:modelValue': [Json | undefined]; blur: [] }>()
const s = computed<SchemaObject>(() => (typeof p.schema === 'object' ? p.schema : {}))
const cfg = computed(() => uiFor(p.schema, p.path, p.ui))
const props = computed(() => safeProps(cfg.value))
const ro = computed(() => p.readonly || s.value.readOnly || cfg.value.readonly)
const off = computed(() => !!(ro.value || p.disabled || cfg.value.disabled))
const canClear = computed(() => !p.required && !off.value)
const controlProps = computed((): Record<string, unknown> => {
  const base = props.value
  const clearable = typeof base.clearable === 'boolean' ? base.clearable : canClear.value
  return { ...base, clearable }
})
const type = computed(() => kind(p.schema))
const valueFormat = computed(() => {
  const raw = props.value.valueFormat
  return typeof raw === 'string' ? raw : undefined
})
const w = computed(() => cfg.value.widget ?? (s.value.format === 'date-time' ? 'datetime' : s.value.format ?? ''))
const custom = computed(() => p.widgets[w.value])
const show = computed(() => visible(cfg.value, p.root))
const fallback = computed(
  () =>
    p.depth >= p.maxDepth ||
    (!custom.value && unsupported(p.schema)) ||
    type.value === 'json' ||
    w.value === 'json' ||
    (p.modelValue !== undefined &&
      ((type.value === 'object' && !obj(p.modelValue)) || (type.value === 'array' && !Array.isArray(p.modelValue)))),
)
const keys = computed(() => propertyKeys(s.value, p.path, p.ui))
const data = computed(() => (obj(p.modelValue) ? p.modelValue : {}))
const arr = computed(() => (Array.isArray(p.modelValue) ? p.modelValue : []))
const error = computed(() => p.errors.filter((e) => e.path === p.path).map((e) => e.message).join('; '))
const title = computed(
  () => s.value.title ?? p.path.split('/').at(-1)?.replace(/~1/g, '/').replace(/~0/g, '~') ?? '',
)
const fieldLabel = computed(() => (p.compact || p.path === '' ? '' : title.value))
const dateTypes = ['date', 'datetime', 'daterange', 'datetimerange', 'dates', 'week', 'month', 'monthrange', 'year', 'yearrange']
const timeTypes = ['time', 'timerange']
/** date-time / datetime 控件；写出格式优先 x-ui.props.valueFormat（Element Plus），未指定时再落 RFC3339。 */
const isDateTimeWidget = computed(
  () =>
    s.value.format === 'date-time' ||
    w.value === 'datetime' ||
    w.value === 'datetimerange',
)
/** 传给 el-date-picker 的 value-format；与 EP 一致，有则原样下发。 */
const dateFormat = computed(() => {
  if (valueFormat.value) return valueFormat.value
  if (isDateTimeWidget.value) return undefined
  return (
    {
      date: 'YYYY-MM-DD',
      daterange: 'YYYY-MM-DD',
      dates: 'YYYY-MM-DD',
      week: 'GGGG-[W]WW',
      month: 'YYYY-MM',
      monthrange: 'YYYY-MM',
      year: 'YYYY',
      yearrange: 'YYYY',
    } as Record<string, string>
  )[w.value]
})

function hasTz(s: string) {
  return /([Zz]|[+-]\d{2}:?\d{2})$/.test(s)
}

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

/** 本地墙钟 + offset，如 2026-12-11T16:00:00.000+08:00（Ajv date-time 合法）。 */
function formatLocalDateTime(d: Date): string {
  const offMin = -d.getTimezoneOffset()
  const sign = offMin >= 0 ? '+' : '-'
  const abs = Math.abs(offMin)
  return (
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}` +
    `T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}` +
    `.${String(d.getMilliseconds()).padStart(3, '0')}` +
    `${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`
  )
}

/** 规范为带时区的 RFC3339（保留所选本地时刻）。 */
function toRfc3339(v: unknown): string | undefined {
  if (v == null || v === '') return undefined
  if (v instanceof Date) {
    return Number.isNaN(v.getTime()) ? undefined : formatLocalDateTime(v)
  }
  if (typeof v === 'string') {
    const raw = v.trim()
    if (!raw) return undefined
    if (hasTz(raw)) {
      const d = new Date(raw)
      // 已有时区：按瞬时点转回本地墙钟展示，避免重复偏移
      return Number.isNaN(d.getTime()) ? raw : formatLocalDateTime(d)
    }
    const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T')
    const d = new Date(normalized)
    return Number.isNaN(d.getTime()) ? raw : formatLocalDateTime(d)
  }
  return undefined
}

function toRfc3339Value(v: unknown): Json | undefined {
  if (Array.isArray(v)) {
    const out = v.map((x) => toRfc3339(x) ?? null)
    return out as Json
  }
  return toRfc3339(v)
}

function asPickerDate(v: unknown): Date | undefined {
  if (v == null || v === '') return undefined
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? undefined : v
  if (typeof v === 'string') {
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? undefined : d
  }
  return undefined
}

const datePickerValue = computed(() => {
  if (!isDateTimeWidget.value || dateFormat.value) return p.modelValue as unknown
  const v = p.modelValue
  if (Array.isArray(v)) return v.map((x) => asPickerDate(x) ?? null)
  return asPickerDate(v)
})

const itemSchema = computed(() => s.value.items ?? true)
const itemKind = computed(() => kind(itemSchema.value))
const simpleItems = computed(() =>
  ['string', 'number', 'integer', 'boolean', 'enum', 'null'].includes(itemKind.value) &&
  !unsupported(itemSchema.value),
)
const canAdd = computed(() => !off.value && arr.value.length < (s.value.maxItems ?? Infinity))
const canRemove = computed(() => !off.value && arr.value.length > (s.value.minItems ?? 0))

const set = (v: unknown) => {
  if (off.value) return
  if (v === undefined || v === null || (canClear.value && v === '')) {
    emit('update:modelValue', undefined)
    return
  }
  emit('update:modelValue', clone(v as Json))
}
const setKey = (k: string, v: Json | undefined) => set(put(clone(data.value), k, v))
const updateItem = (i: number, v: Json | undefined) => {
  const a = clone(arr.value)
  a[i] = v ?? null
  set(a)
}
let serial = 0
const ids = ref<number[]>([])
watch(
  () => arr.value.length,
  (n) => {
    while (ids.value.length < n) ids.value.push(++serial)
    if (ids.value.length > n) ids.value.splice(n)
  },
  { immediate: true },
)

function add() {
  if (!canAdd.value) return
  set([...arr.value, seed(itemSchema.value)])
}

function remove(i: number) {
  if (!canRemove.value) return
  ids.value.splice(i, 1)
  set(arr.value.filter((_, j) => j !== i))
}

function move(i: number, j: number) {
  if (off.value || j < 0 || j >= arr.value.length) return
  const a = clone(arr.value)
  ;[a[i], a[j]] = [a[j], a[i]]
  ;[ids.value[i], ids.value[j]] = [ids.value[j], ids.value[i]]
  set(a)
}

const raw = ref('')
const rawError = ref('')
watch(
  () => p.modelValue,
  (v) => {
    raw.value = v === undefined ? '' : JSON.stringify(v, null, 2)
    rawError.value = ''
  },
  { immediate: true, deep: true },
)

function applyRaw() {
  try {
    set(raw.value.trim() === '' ? undefined : JSON.parse(raw.value))
    rawError.value = ''
  } catch {
    rawError.value = 'JSON 语法错误'
  }
}

const enumIndex = computed(
  () => s.value.enum?.findIndex((v) => JSON.stringify(v) === JSON.stringify(p.modelValue)) ?? -1,
)

function enumOptionLabel(option: Json, index: number): string {
  const labels = cfg.value.enumLabels
  if (Array.isArray(labels)) {
    const byIndex = labels[index]
    if (typeof byIndex === 'string' && byIndex) return byIndex
  } else if (labels && typeof labels === 'object') {
    const key =
      typeof option === 'string' || typeof option === 'number' || typeof option === 'boolean'
        ? String(option)
        : JSON.stringify(option)
    const byValue = labels[key]
    if (typeof byValue === 'string' && byValue) return byValue
  }
  return typeof option === 'string' ? option : JSON.stringify(option)
}

const inputText = computed(() => (typeof p.modelValue === 'string' ? p.modelValue : undefined))
const inputNumber = computed(() => (typeof p.modelValue === 'number' ? p.modelValue : undefined))

function dateSet(v: unknown) {
  if (v === null || v === '') {
    set(undefined)
    return
  }
  // 与 Element Plus 对齐：有 valueFormat 时 EP 已按该格式吐字符串；否则 date-time 补本地 offset RFC3339
  if (isDateTimeWidget.value && !valueFormat.value) {
    set(toRfc3339Value(v))
    return
  }
  set(v as Json)
}

function timeSet(v: unknown) {
  if (v === null || v === '') {
    set(undefined)
    return
  }
  // Ajv format:time 也要求带时区；补本地 offset
  if (typeof v === 'string' && !hasTz(v)) {
    const d = new Date(`1970-01-01T${v}`)
    if (!Number.isNaN(d.getTime())) {
      const off = -d.getTimezoneOffset()
      const sign = off >= 0 ? '+' : '-'
      const abs = Math.abs(off)
      const hh = String(Math.floor(abs / 60)).padStart(2, '0')
      const mm = String(abs % 60).padStart(2, '0')
      set(`${v}${sign}${hh}:${mm}`)
      return
    }
  }
  if (Array.isArray(v)) {
    set(
      v.map((item) => {
        if (typeof item === 'string' && !hasTz(item)) {
          const d = new Date(`1970-01-01T${item}`)
          if (!Number.isNaN(d.getTime())) {
            const off = -d.getTimezoneOffset()
            const sign = off >= 0 ? '+' : '-'
            const abs = Math.abs(off)
            const hh = String(Math.floor(abs / 60)).padStart(2, '0')
            const mm = String(abs % 60).padStart(2, '0')
            return `${item}${sign}${hh}:${mm}`
          }
        }
        return item
      }) as Json,
    )
    return
  }
  set(v as Json)
}
</script>

<template>
  <div
    v-if="show"
    class="gs-field"
    :class="{ 'gs-field--compact': compact }"
    :style="{ gridColumn: `span ${Math.max(1, Math.min(24, cfg.span ?? 24))}` }"
    :data-path="path"
  >
    <el-form-item
      :required="required"
      :error="error || rawError"
      :class="{ 'gs-item--compact': compact, 'gs-item--nolabel': !fieldLabel }"
    >
      <template v-if="fieldLabel" #label>
        <span class="gs-label">
          <span>{{ fieldLabel }}</span> 
          <el-tooltip v-if="s.description" :content="s.description" placement="top" :show-after="200">
            <el-icon class="gs-label-tip" :size="14"><InfoFilled /></el-icon>
          </el-tooltip>
        </span>
      </template>
      <div class="gs-control">
        <component
          v-if="custom && depth < maxDepth"
          :is="custom"
          :model-value="modelValue"
          :schema="schema"
          :path="path"
          :root-data="root"
          :readonly="ro"
          :disabled="off"
          :required="required"
          :errors="errors.filter((e) => e.path === path)"
          :ui-schema="cfg"
          v-bind="props"
          @update:model-value="set"
          @blur="emit('blur')"
        />
        <template v-else-if="fallback">
          <el-input v-model="raw" type="textarea" :rows="4" :disabled="off" @blur="emit('blur')" />
          <el-button v-if="!off" size="small" @click="applyRaw">应用 JSON</el-button>
          <small v-if="unsupported(schema)">此结构使用 JSON 编辑，仍执行完整 Schema 校验。</small>
        </template>
        <el-date-picker
          v-else-if="dateTypes.includes(w)"
          :model-value="datePickerValue as any"
          v-bind="controlProps"
          :type="w as any"
          :value-format="dateFormat"
          :disabled="off"
          @update:model-value="dateSet"
          @blur="emit('blur')"
        />
        <el-time-picker
          v-else-if="timeTypes.includes(w)"
          :model-value="modelValue as any"
          v-bind="controlProps"
          :is-range="w === 'timerange'"
          :value-format="valueFormat ?? 'HH:mm:ssZ'"
          :disabled="off"
          @update:model-value="timeSet"
          @blur="emit('blur')"
        />
        <template v-else-if="type === 'object'">
          <div class="gs-grid">
            <SchemaField
              v-for="k in keys"
              :key="k"
              :schema="s.properties![k]"
              :model-value="own(data, k) ? data[k] : undefined"
              :path="child(path, k)"
              :root="root"
              :ui="ui"
              :widgets="widgets"
              :errors="errors"
              :readonly="ro"
              :disabled="off"
              :required="s.required?.includes(k)"
              :depth="depth + 1"
              :max-depth="maxDepth"
              @update:model-value="(v) => setKey(k, v)"
              @blur="emit('blur')"
            />
          </div>
          <small v-if="Object.keys(data).some((k) => !keys.includes(k))">额外字段已保留，可在 JSON 模式编辑。</small>
        </template>
        <template v-else-if="type === 'array'">
          <div class="gs-array" :class="simpleItems ? 'gs-array--simple' : 'gs-array--complex'">
            <div
              v-for="(item, i) in arr"
              :key="ids[i] ?? i"
              class="gs-array-item"
              :class="simpleItems ? 'gs-array-item--simple' : 'gs-array-item--complex'"
            >
              <span class="gs-array-index">{{ i + 1 }}</span>
              <div class="gs-array-body">
                <SchemaField
                  compact
                  :schema="itemSchema"
                  :model-value="item"
                  :path="child(path, i)"
                  :root="root"
                  :ui="ui"
                  :widgets="widgets"
                  :errors="errors"
                  :readonly="ro"
                  :disabled="off"
                  :depth="depth + 1"
                  :max-depth="maxDepth"
                  @update:model-value="(v) => updateItem(i, v)"
                  @blur="emit('blur')"
                />
              </div>
              <div class="gs-array-actions">
                <el-button
                  text
                  size="small"
                  :icon="ArrowUp"
                  :disabled="off || i === 0"
                  title="上移"
                  @click="move(i, i - 1)"
                />
                <el-button
                  text
                  size="small"
                  :icon="ArrowDown"
                  :disabled="off || i === arr.length - 1"
                  title="下移"
                  @click="move(i, i + 1)"
                />
                <el-button
                  text
                  size="small"
                  type="danger"
                  :icon="Delete"
                  :disabled="!canRemove"
                  title="删除"
                  @click="remove(i)"
                />
              </div>
            </div>
            <el-button class="gs-array-add" plain :icon="Plus" :disabled="!canAdd" @click="add">添加条目</el-button>
          </div>
        </template>
        <el-select
          v-else-if="type === 'enum'"
          :model-value="enumIndex < 0 ? undefined : enumIndex"
          v-bind="controlProps"
          :disabled="off"
          @update:model-value="(i) => set(typeof i === 'number' ? s.enum?.[i] : undefined)"
          @blur="emit('blur')"
        >
          <el-option
            v-for="(option, i) in s.enum"
            :key="i"
            :value="i"
            :label="enumOptionLabel(option, i)"
          />
        </el-select>
        <span v-else-if="type === 'const'">{{ JSON.stringify(s.const) }}</span>
        <el-input-number
          v-else-if="type === 'integer' || type === 'number'"
          :model-value="inputNumber"
          v-bind="controlProps"
          :min="s.minimum"
          :max="s.maximum"
          :precision="type === 'integer' ? 0 : undefined"
          :disabled="off"
          @update:model-value="set"
          @blur="emit('blur')"
        />
        <el-switch
          v-else-if="type === 'boolean'"
          :model-value="modelValue === true"
          :disabled="off"
          @update:model-value="set"
        />
        <el-button v-else-if="type === 'null'" :disabled="off" @click="set(null)">设置为 null</el-button>
        <el-input
          v-else
          :model-value="inputText"
          v-bind="controlProps"
          :type="w === 'password' ? 'password' : w === 'textarea' ? 'textarea' : 'text'"
          :show-password="w === 'password'"
          :disabled="off"
          @update:model-value="set"
          @blur="emit('blur')"
        />
      </div>
    </el-form-item>
  </div>
</template>
