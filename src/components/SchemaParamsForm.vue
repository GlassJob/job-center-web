<template>
  <div class="schema-params">
    <template v-if="fields">
      <div class="bar">
        <span class="label">{{ label }}</span>
        <span class="spacer" />
        <el-button v-if="clearable" link type="primary" @click="clear">清空</el-button>
      </div>
      <div class="fields">
        <div v-for="field in fields" :key="field.name" class="field">
          <label class="field-label">
            <span>{{ field.title || field.name }}</span>
            <span v-if="field.required" class="req">*</span>
          </label>
          <el-select
            v-if="isChoiceArray(field)"
            :model-value="arrayValue(field)"
            multiple
            clearable
            filterable
            collapse-tags
            collapse-tags-tooltip
            :max-collapse-tags="8"
            :placeholder="field.description || '请选择'"
            style="width: 100%"
            @update:model-value="(v: JsonValue[] | undefined) => setArray(field, v)"
          >
            <el-option
              v-for="item in arrayOptions(field)"
              :key="String(item)"
              :label="String(item)"
              :value="item"
            />
          </el-select>
          <el-input-tag
            v-else-if="field.type === 'array'"
            :model-value="arrayTags(field)"
            :delimiter="arrayDelimiter"
            :placeholder="field.description || '回车添加，逗号或空格分隔'"
            save-on-blur
            clearable
            collapse-tags
            collapse-tags-tooltip
            :max-collapse-tags="8"
            style="width: 100%"
            @update:model-value="(v: string[]) => setArrayTags(field, v)"
          />
          <el-select
            v-else-if="field.enumValues"
            :model-value="enumValue(field)"
            clearable
            filterable
            :placeholder="field.description || '请选择'"
            style="width: 100%"
            @update:model-value="(v: JsonValue | undefined) => setField(field.name, v ?? undefined)"
          >
            <el-option
              v-for="item in field.enumValues"
              :key="String(item)"
              :label="String(item)"
              :value="item"
            />
          </el-select>
          <el-switch
            v-else-if="field.type === 'boolean'"
            :model-value="boolValue(field)"
            @change="(v: boolean | string | number) => setField(field.name, Boolean(v))"
          />
          <el-input-number
            v-else-if="field.type === 'integer' || field.type === 'number'"
            :model-value="numberValue(field)"
            :step="field.type === 'integer' ? 1 : undefined"
            :precision="field.type === 'integer' ? 0 : undefined"
            :controls="false"
            style="width: 100%"
            @update:model-value="(v: number | undefined) => setField(field.name, v ?? undefined)"
          />
          <el-input
            v-else
            :model-value="stringValue(field)"
            :placeholder="field.description || ''"
            @update:model-value="(v: string) => setField(field.name, v)"
          />
          <div v-if="field.description" class="desc">{{ field.description }}</div>
          <div v-if="errors[field.name]" class="err">{{ errors[field.name] }}</div>
        </div>
      </div>
    </template>
    <JsonEditor
      v-else
      ref="jsonEditor"
      v-model="jsonText"
      :label="label"
      :clearable="clearable"
      :empty-as="emptyAs"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { JsonObject, JsonValue } from '@/api/types'
import JsonEditor from '@/components/JsonEditor.vue'
import { prettyJson } from '@/utils/json'
import {
  isEmptyParams,
  parseParamsSchema,
  validateSchemaParams,
  type ParamSchemaField,
} from '@/utils/paramsSchema'

const props = withDefaults(
  defineProps<{
    label?: string
    clearable?: boolean
    emptyAs?: 'object' | 'null'
    schema?: JsonObject | null
  }>(),
  {
    label: '参数',
    clearable: false,
    emptyAs: 'object',
    schema: null,
  },
)

const model = defineModel<JsonObject | null>({ default: null })
const jsonEditor = ref<InstanceType<typeof JsonEditor>>()
const jsonText = ref('')
const errors = reactive<Record<string, string>>({})

const fields = computed(() => parseParamsSchema(props.schema))
const arrayDelimiter = /[,，\s]+/

function clearErrors() {
  for (const key of Object.keys(errors)) delete errors[key]
}

function currentObject(): JsonObject {
  return model.value && typeof model.value === 'object' && !Array.isArray(model.value) ? { ...model.value } : {}
}

function setField(name: string, value: JsonValue | undefined) {
  const next = currentObject()
  if (value === undefined) delete next[name]
  else next[name] = value
  delete errors[name]
  model.value = next
}

function enumValue(field: ParamSchemaField): JsonValue | undefined {
  const value = currentObject()[field.name]
  return value === undefined ? undefined : value
}

function boolValue(field: ParamSchemaField): boolean {
  return currentObject()[field.name] === true
}

function numberValue(field: ParamSchemaField): number | undefined {
  const value = currentObject()[field.name]
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function stringValue(field: ParamSchemaField): string {
  const value = currentObject()[field.name]
  return typeof value === 'string' ? value : value == null ? '' : String(value)
}

function isChoiceArray(field: ParamSchemaField): boolean {
  return field.type === 'array' && (field.enumValues !== undefined || field.itemType === 'boolean')
}

function arrayOptions(field: ParamSchemaField): JsonValue[] {
  if (field.type !== 'array') return []
  if (field.enumValues) return field.enumValues
  if (field.itemType === 'boolean') return [true, false]
  return []
}

function arrayValue(field: ParamSchemaField): JsonValue[] {
  const value = currentObject()[field.name]
  return Array.isArray(value) ? value : []
}

function arrayTags(field: ParamSchemaField): string[] {
  return arrayValue(field).map((item) => String(item))
}

function setArray(field: ParamSchemaField, value: JsonValue[] | undefined) {
  setField(field.name, value?.length ? value : undefined)
}

function coerceArrayItem(raw: string, itemType: 'string' | 'number' | 'integer' | 'boolean'): JsonValue {
  const text = raw.trim()
  if (itemType === 'string') return text
  if (itemType === 'boolean') {
    if (text === 'true') return true
    if (text === 'false') return false
    return text
  }
  if (itemType === 'integer') {
    if (/^-?\d+$/.test(text)) {
      const parsed = Number(text)
      if (Number.isSafeInteger(parsed)) return parsed
    }
    return text
  }
  if (text !== '' && Number.isFinite(Number(text))) return Number(text)
  return text
}

function setArrayTags(field: ParamSchemaField, tags: string[]) {
  if (field.type !== 'array') return
  const items = tags
    .map((tag) => tag.trim())
    .filter((tag) => tag !== '')
    .map((tag) => coerceArrayItem(tag, field.itemType))
  setField(field.name, items.length ? items : undefined)
}

function syncJsonText() {
  if (fields.value) return
  jsonText.value = model.value == null ? '' : prettyJson(model.value) || '{}'
}

function clear() {
  clearErrors()
  model.value = props.emptyAs === 'null' ? null : {}
  if (!fields.value) jsonText.value = ''
}

watch(
  () => [fields.value, model.value] as const,
  () => {
    syncJsonText()
  },
  { immediate: true, deep: true },
)

function validate(): JsonObject | null {
  clearErrors()
  if (fields.value) {
    const raw = currentObject()
    if (props.emptyAs === 'null' && isEmptyParams(raw)) {
      model.value = null
      return null
    }
    const result = validateSchemaParams(fields.value, raw, props.label)
    if (result.errors.length) {
      for (const item of result.errors) errors[item.name] = item.message
      throw new Error(result.errors[0]?.message || '参数无效')
    }
    model.value = result.value
    return result.value
  }
  const parsed = jsonEditor.value?.validate() ?? (props.emptyAs === 'null' ? null : {})
  model.value = parsed
  return parsed
}

defineExpose({ validate })
</script>

<style scoped>
.schema-params {
  width: 100%;
}
.bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.label {
  font-weight: 600;
  font-size: 13px;
}
.spacer {
  flex: 1;
}
.fields {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.field-label {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 4px;
  font-size: 13px;
  color: var(--jc-text, inherit);
}
.req {
  color: var(--jc-danger);
}
.desc {
  margin-top: 4px;
  color: var(--jc-text-muted, var(--jc-text-secondary));
  font-size: 12px;
}
.err {
  margin-top: 4px;
  color: var(--jc-danger);
  font-size: 12px;
}
</style>
