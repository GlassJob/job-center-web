<template>
  <div class="schema-params">
    <template v-if="formSchema">
      <div class="bar">
        <span class="label">{{ label }}</span>
        <span class="spacer" />
        <el-button v-if="clearable" link type="primary" @click="clear">清空</el-button>
      </div>
      <VueForm
        v-model="formData"
        :schema="formSchema"
        :form-footer="formFooter"
        :form-props="formProps"
        @form-mounted="onFormMounted"
      />
      <div v-if="error" class="err">{{ error }}</div>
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
import { computed, ref, watch } from 'vue'
import VueForm, { schemaValidate } from '@lljj/vue3-form-element'
import type { JsonObject } from '@/api/types'
import JsonEditor from '@/components/JsonEditor.vue'
import { prettyJson } from '@/utils/json'
import { isEmptyParams } from '@/utils/paramsSchema'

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
const formData = ref<JsonObject>({})
const error = ref('')
const formFooter = { show: false }
const formProps = { labelPosition: 'top' as const, labelSuffix: '' }

type UiForm = { validate: () => Promise<boolean> }
let uiForm: UiForm | null = null
let syncing = false

const formSchema = computed(() => {
  const schema = props.schema
  if (!schema || Array.isArray(schema)) return null
  const properties = schema.properties
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) return null
  if (Object.keys(properties).length === 0) return null
  return schema
})

function isObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? {}) === JSON.stringify(b ?? {})
}

function onFormMounted(form: UiForm) {
  uiForm = form
}

function omitEmptyOptional(schema: JsonObject, value: JsonObject): JsonObject {
  const properties = schema.properties
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) return { ...value }
  const required = new Set(Array.isArray(schema.required) ? schema.required.filter((item) => typeof item === 'string') : [])
  const next: JsonObject = { ...value }
  for (const [key, spec] of Object.entries(properties)) {
    if (required.has(key) || !spec || typeof spec !== 'object' || Array.isArray(spec)) continue
    const current = next[key]
    const type = spec.type
    const minItems = spec.minItems
    if (type === 'array' && Array.isArray(current) && current.length === 0 && !(typeof minItems === 'number' && minItems > 0)) {
      delete next[key]
    } else if ((type === 'string' || type === undefined) && current === '') {
      delete next[key]
    }
  }
  return next
}

watch(
  model,
  (value) => {
    if (!formSchema.value) {
      jsonText.value = value == null ? '' : prettyJson(value) || '{}'
      return
    }
    if (syncing) return
    const next = isObject(value) ? value : {}
    if (sameJson(next, formData.value)) return
    formData.value = { ...next }
  },
  { immediate: true, deep: true },
)

watch(
  formData,
  (value) => {
    if (!formSchema.value || syncing) return
    if (sameJson(value, model.value ?? {})) return
    syncing = true
    model.value = value
    syncing = false
  },
  { deep: true },
)

function clear() {
  error.value = ''
  formData.value = {}
  model.value = props.emptyAs === 'null' ? null : {}
  if (!formSchema.value) jsonText.value = ''
}

function validate(): JsonObject | null {
  error.value = ''
  if (!formSchema.value) {
    const parsed = jsonEditor.value?.validate() ?? (props.emptyAs === 'null' ? null : {})
    model.value = parsed
    return parsed
  }
  const value = omitEmptyOptional(formSchema.value, isObject(formData.value) ? formData.value : {})
  let valid = false
  try {
    valid = schemaValidate.isValid(formSchema.value, value)
  } catch (err) {
    error.value = err instanceof Error ? err.message : '参数结构无法校验'
    throw new Error(error.value)
  }
  if (!valid) {
    void uiForm?.validate().catch(() => undefined)
    error.value = '参数不符合结构'
    throw new Error(error.value)
  }
  if (props.emptyAs === 'null' && isEmptyParams(value)) {
    model.value = null
    return null
  }
  model.value = value
  formData.value = value
  return value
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
.schema-params :deep(.genFromComponent) {
  width: 100%;
}
.schema-params :deep(.el-form-item) {
  margin-bottom: 12px;
}
.err {
  margin-top: 4px;
  color: var(--jc-danger);
  font-size: 12px;
}
</style>
