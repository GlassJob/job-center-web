<template>
  <el-dialog
    v-model="visible"
    :title="title"
    width="560px"
    :close-on-click-modal="false"
    @closed="onClosed"
  >
    <el-alert
      type="warning"
      :closable="false"
      show-icon
      title="请立即复制并妥善保存。关闭后无法再次查看明文。"
      style="margin-bottom: 16px"
    />
    <div v-if="name" class="row">
      <span class="k">名称</span>
      <span>{{ name }}</span>
    </div>
    <div v-if="id" class="row">
      <span class="k">ID</span>
      <span class="jc-code">{{ id }}</span>
      <button type="button" class="copy-btn" @click="copy(id)">复制</button>
    </div>
    <div v-if="secret" class="block">
      <div class="block-label">密钥</div>
      <div class="secret-box">
        <pre class="json-pre">{{ secret }}</pre>
        <button type="button" class="copy-btn on-box" @click="copy(secret)">复制</button>
      </div>
    </div>
    <div v-if="token" class="block">
      <template v-if="showToken">
        <div class="block-label">联调令牌</div>
        <div class="secret-box">
          <pre class="json-pre">{{ token }}</pre>
          <button type="button" class="copy-btn on-box" @click="copy(token)">复制</button>
        </div>
        <p class="hint">格式为 jcs_&lt;id&gt;.&lt;secret&gt;，只用于 HTTP 联调。执行器 WebSocket 请使用上面的密钥。</p>
      </template>
      <button v-else type="button" class="copy-btn" @click="showToken = true">查看联调令牌</button>
    </div>
    <template #footer>
      <el-button type="primary" @click="visible = false">我已保存，关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

const props = defineProps<{
  title?: string
  name?: string
  id?: string
  secret?: string
  token?: string
}>()

const visible = defineModel<boolean>({ default: false })
const title = computed(() => props.title || '请保存一次性密钥')
const showToken = ref(false)

watch(visible, (open) => {
  if (open) showToken.value = false
})

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success('已复制')
  } catch {
    ElMessage.warning('复制失败，请手动选择文本')
  }
}

function onClosed() {
  emit('dismissed')
}

const emit = defineEmits<{
  dismissed: []
}>()
</script>

<style scoped>
.row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.k {
  width: 64px;
  flex-shrink: 0;
  color: var(--jc-text-muted);
}
.block {
  margin-top: 14px;
}
.block-label {
  margin-bottom: 6px;
  font-weight: 600;
}
.secret-box {
  position: relative;
}
.secret-box .json-pre {
  margin: 0;
  padding-right: 64px;
}
.copy-btn {
  border: 0;
  background: transparent;
  padding: 0;
  color: var(--jc-primary);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
}
.copy-btn:hover {
  color: var(--jc-primary-hover);
}
.copy-btn.on-box {
  position: absolute;
  top: 10px;
  right: 12px;
}
.hint {
  margin: 6px 0 0;
  color: var(--jc-text-secondary);
  font-size: 12px;
}
</style>
