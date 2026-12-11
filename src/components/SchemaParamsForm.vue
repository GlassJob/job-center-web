<template>
  <el-card class="schema-params" shadow="never">
    <template v-if="title" #header>
      <div class="schema-params__head">
        <span class="schema-params__title">{{ title }}</span>
        <span v-if="hint" class="schema-params__hint">{{ hint }}</span>
      </div>
    </template>
    <JsonSchemaForm
      :key="formKey"
      ref="formRef"
      class="schema-params__body"
      :schema="effectiveSchema"
      :model-value="formModel"
      :mode="editorMode"
      show-mode-switch
      @update:model-value="onUpdate"
    />
  </el-card>
</template>

<script setup lang="ts">
import type { JsonObject } from '@/api/types'
import type { Json, Schema } from '@/components/schema-form'
import { JsonSchemaForm } from '@/components/schema-form'
import { isEmptyParams } from '@/utils/paramsSchema'
import { computed, ref, watch } from 'vue'

const LOOSE_OBJECT_SCHEMA: Schema = { type: 'object', additionalProperties: true }

const props = withDefaults(
  defineProps<{
    emptyAs?: 'object' | 'null'
    schema?: JsonObject | null
    title?: string
    hint?: string
  }>(),
  {
    emptyAs: 'object',
    schema: null,
    title: '参数',
    hint: '',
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
  border: 1px solid var(--jc-border);
  border-radius: var(--jc-radius);
  background: var(--jc-card);
  --el-card-padding: 0;
}

.schema-params :deep(.el-card__header) {
  padding: 10px 14px;
  border-bottom: 1px solid var(--jc-border);
  background: #fafafc;
}

.schema-params :deep(.el-card__body) {
  padding: 12px 14px 14px;
}

.schema-params__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  min-height: 22px;
}

.schema-params__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--jc-text);
  letter-spacing: -0.01em;
}

.schema-params__hint {
  font-size: 12px;
  color: var(--jc-text-muted);
}

.schema-params__body :deep(.gs-form) {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.schema-params__body :deep(.el-radio-group) {
  align-self: flex-start;
}

.schema-params__body :deep(.el-form-item) {
  margin-bottom: 14px;
}

.schema-params__body :deep(.el-form-item:last-child) {
  margin-bottom: 0;
}

.schema-params__body :deep(.gs-json .el-textarea__inner) {
  font-family: var(--jc-font-mono, ui-monospace, monospace);
  font-size: 12px;
  line-height: 1.5;
}
</style>
