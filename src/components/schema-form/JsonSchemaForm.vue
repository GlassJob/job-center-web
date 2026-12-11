<script setup lang="ts">
import { ElAlert, ElButton, ElForm, ElInput, ElRadioButton, ElRadioGroup } from 'element-plus'
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import SchemaField from './SchemaField.vue'
import { at, clone, defaults, validator } from './core'
import type { Issue, Json, Schema, UISchema, Widgets } from './types'

const p = withDefaults(defineProps<{
  schema: Schema;
  modelValue?: Json;
  uiSchema?: UISchema;
  widgets?: Widgets;
  readonly?: boolean;
  disabled?: boolean;
  labelWidth?: string | number;
  labelPosition?: 'top' | 'left' | 'right';
  validateTrigger?: 'change' | 'blur' | 'submit';
  showModeSwitch?: boolean;
  mode?: 'form' | 'json' | 'split';
  maxDepth?: number
}>(), {
  uiSchema: () => ({}),
  widgets: () => ({}),
  labelWidth: 'auto',
  labelPosition: 'left',
  validateTrigger: 'blur',
  maxDepth: 30,
  mode: 'form'
})
const emit = defineEmits<{
  'update:modelValue': [Json | undefined];
  change: [Json | undefined];
  validate: [ReturnType<ReturnType<typeof validator>>];
  ready: []
}>()
const data = shallowRef(defaults(p.schema, p.modelValue) as Json | undefined)
let initial = clone(data.value)
const issues = ref<Issue[]>([]);
const mode = ref(p.mode);
const raw = ref('');
const rawError = ref('');
const dirty = ref(false);
const host = ref<HTMLElement>();
const check = computed(() => validator(p.schema));

function syncRaw() {
  raw.value = data.value === undefined ? '' : JSON.stringify(data.value, null, 2);
  rawError.value = '';
  dirty.value = false
}

syncRaw();
watch(() => p.mode, v => mode.value = v);
watch(() => p.modelValue, v => {
  if (JSON.stringify(v) !== JSON.stringify(data.value)) {
    data.value = clone(v);
    syncRaw()
  }
}, {deep: true});
watch(() => p.schema, () => {
  issues.value = []
}, {deep: true})

function publish(v: Json | undefined) {
  data.value = clone(v);
  syncRaw();
  emit('update:modelValue', clone(v));
  emit('change', clone(v));
  if (p.validateTrigger === 'change') void validate()
}

function update(v: Json | undefined) {
  if (!p.readonly && !p.disabled) publish(v)
}

function applyRaw() {
  if (p.readonly || p.disabled) return false;
  try {
    publish(JSON.parse(raw.value));
    return true
  } catch {
    rawError.value = 'JSON 语法错误';
    return false
  }
}

async function validate() {
  if (dirty.value && !applyRaw()) {
    const result = {
      valid: false,
      errors: [{path: '', schemaPath: '', keyword: 'json', message: rawError.value || 'JSON 尚未应用'}]
    };
    issues.value = result.errors;
    emit('validate', result);
    return result
  }
  const result = check.value(data.value);
  issues.value = result.errors;
  emit('validate', result);
  return result
}

function onBlur() {
  if (p.validateTrigger === 'blur') void validate()
}

function changeMode(v: unknown) {
  if (dirty.value && !applyRaw()) return;
  mode.value = v as typeof mode.value
}

function resetFields() {
  update(clone(initial));
  issues.value = []
}

function setData(v: Json) {
  update(v)
}

function getData() {
  return clone(data.value)
}

function clearValidate() {
  issues.value = []
}

function getErrors() {
  return clone(issues.value)
}

function getFieldValue(path: string) {
  return clone(at(data.value, path))
}

async function scrollToField(path: string) {
  await nextTick();
  Array.from(host.value?.querySelectorAll<HTMLElement>('[data-path]') ?? []).find(e => e.dataset.path === path)?.scrollIntoView({block: 'center'})
}

nextTick(() => {
  if (!p.readonly && !p.disabled && JSON.stringify(data.value) !== JSON.stringify(p.modelValue)) emit('update:modelValue', clone(data.value));
  emit('ready')
})
defineExpose({validate, getData, setData, resetFields, clearValidate, getErrors, getFieldValue, scrollToField})
</script>
<template>
  <div ref="host" class="gs-form">
    <slot name="header"/>
    <el-radio-group v-if="showModeSwitch" :model-value="mode" @update:model-value="changeMode">
      <el-radio-button value="form">可视化</el-radio-button>
      <el-radio-button value="json">JSON</el-radio-button>
      <el-radio-button value="split">双栏</el-radio-button>
    </el-radio-group>
    <div :class="{'gs-split':mode==='split'}">
      <el-form
        v-if="mode!=='json'"
        :label-width="labelWidth"
        :label-position="mode === 'split' ? 'top' : labelPosition"
        @submit.prevent
      >
        <SchemaField :schema="schema" :model-value="data" :root="data" path="" :ui="uiSchema" :widgets="widgets"
                     :errors="issues" :readonly="readonly" :disabled="disabled" :max-depth="maxDepth"
                     @update:model-value="update" @blur="onBlur"/>
      </el-form>
      <div v-if="mode!=='form'" class="gs-json">
        <el-input :model-value="raw" type="textarea" :rows="16" :disabled="readonly||disabled"
                  @update:model-value="v=>{raw=v;dirty=true}"/>
        <el-alert v-if="rawError" :title="rawError" type="error" :closable="false"/>
        <el-button v-if="!readonly&&!disabled" @click="applyRaw">应用 JSON</el-button>
      </div>
    </div>
    <el-alert v-if="issues.length" :title="`${issues.length} 个校验问题`" type="error" :closable="false">
      <div v-for="(e,i) in issues" :key="i">{{ e.path || '根节点' }}: {{ e.message }}</div>
    </el-alert>
    <slot name="footer" :validate="validate" :data="data"/>
  </div>
</template>
