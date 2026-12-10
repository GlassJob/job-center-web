<template>
  <div class="schema-params">
    <div class="bar">
      <span class="label">{{ label }}</span>
      <span class="spacer" />
      <el-button v-if="clearable" link type="primary" @click="clear">清空</el-button>
    </div>
    <JsonSchemaForm
      :key="formKey"
      ref="formRef"
      :schema="effectiveSchema"
      :model-value="formModel"
      :mode="editorMode"
      show-mode-switch
      label-position="top"
      @update:model-value="onUpdate"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { JsonObject } from '@/api/types'
import { JsonSchemaForm } from '@/components/schema-form'
import type { Json, Schema } from '@/components/schema-form'
import { isEmptyParams } from '@/utils/paramsSchema'

const LOOSE_OBJECT_SCHEMA: Schema = { type: 'object', additionalProperties: true }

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
const formRef = ref<InstanceType<typeof JsonSchemaForm>>()
const formKey = ref(0)

const hasVisualSchema = computed(() => {
  const schema = props.schema
  if (!schema || Array.isArray(schema)) return false
  const properties = schema.properties
  return (
    !!properties &&
    typeof properties === 'object' &&
    !Array.isArray(properties) &&
    Object.keys(properties).length > 0
  )
})

const effectiveSchema = computed<Schema>(() => {
  if (!props.schema || Array.isArray(props.schema) || Object.keys(props.schema).length === 0) {
    return LOOSE_OBJECT_SCHEMA
  }
  return props.schema as Schema
})

const editorMode = computed<'form' | 'json'>(() => (hasVisualSchema.value ? 'form' : 'json'))

const formModel = computed<Json | undefined>(() => (model.value == null ? {} : (model.value as Json)))

function asObject(value: Json | undefined): JsonObject {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return value as JsonObject
  }
  return {}
}

function onUpdate(value: Json | undefined) {
  model.value = asObject(value)
}

function clear() {
  const empty = props.emptyAs === 'null' ? null : {}
  model.value = empty
  formKey.value += 1
}

async function validate(): Promise<JsonObject | null> {
  const result = await formRef.value?.validate()
  if (!result?.valid) {
    throw new Error(result?.errors?.[0]?.message || '参数不符合结构')
  }
  const data = asObject(formRef.value?.getData())
  if (props.emptyAs === 'null' && isEmptyParams(data)) {
    model.value = null
    return null
  }
  model.value = data
  return data
}

watch(
  () => props.schema,
  () => {
    formKey.value += 1
  },
)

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
</style>
