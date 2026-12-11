<template>
  <div class="jc-page">
    <PageHeader title="连接设置" description="服务地址由构建配置决定；此处只管理本机 HMAC 凭证。" />

    <div class="jc-card form-card">
      <el-form label-width="140px" @submit.prevent="onSave">
        <el-form-item label="服务地址">
          <el-input :model-value="baseUrlDisplay" disabled />
          <div class="hint">
            打包时由 <code>VITE_JC_BASE_URL</code> 注入（当前构建值
            <code>{{ baseUrlRaw || '（空，相对路径）' }}</code>）。
            生产常用 <code>getCurrentDomain</code>；开发留空则走 Vite 代理
            <code>{{ proxyTarget }}</code>。运行时不可在此修改。
          </div>
        </el-form-item>
        <el-form-item label="客户端 ID" required>
          <el-input v-model="clientId" placeholder="管理端客户端 ID" clearable />
        </el-form-item>
        <el-form-item label="客户端密钥" required>
          <el-input
            v-model="clientSecret"
            type="password"
            show-password
            placeholder="仅保存在本机浏览器"
            autocomplete="off"
          />
        </el-form-item>
        <el-form-item label="操作者 ID">
          <el-input v-model="operatorId" placeholder="写入审计的操作者 ID" clearable />
        </el-form-item>
        <el-form-item label="操作者名称">
          <el-input v-model="operatorName" placeholder="写入审计的操作者名称" clearable />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="saving" native-type="submit">保存</el-button>
          <el-button :loading="testing" @click="onTest">测试连接</el-button>
          <el-button type="danger" plain @click="onLogout">清除凭证并退出</el-button>
        </el-form-item>
      </el-form>

      <div v-if="testResult" class="result" :class="testResult.ok ? 'ok' : 'bad'">
        <div class="result-title">{{ testResult.ok ? '连接成功' : '连接失败' }}</div>
        <pre class="json-pre">{{ testResult.detail }}</pre>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { healthApi, servicesApi } from '@/api'
import PageHeader from '@/components/PageHeader.vue'
import { configuredBaseUrlRaw, useSettingsStore } from '@/stores/settings'
import { toastError } from '@/utils/feedback'
import { prettyJson } from '@/utils/json'
import { ElMessage, ElMessageBox } from 'element-plus'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'

const settings = useSettingsStore()
const router = useRouter()
const clientId = ref(settings.settings.clientId)
const clientSecret = ref(settings.settings.clientSecret)
const operatorId = ref(settings.settings.operatorId)
const operatorName = ref(settings.settings.operatorName)
const saving = ref(false)
const testing = ref(false)
const testResult = ref<{ ok: boolean; detail: string } | null>(null)
const proxyTarget = import.meta.env.VITE_JC_PROXY_TARGET || 'http://127.0.0.1:8080'
const baseUrlRaw = configuredBaseUrlRaw()
const baseUrlDisplay = computed(() => settings.resolvedBaseUrl || '（相对路径 / 当前站点）')

function creds() {
  return {
    clientId: clientId.value,
    clientSecret: clientSecret.value,
    operatorId: operatorId.value,
    operatorName: operatorName.value,
  }
}

function onSave() {
  if (!clientId.value.trim() || !clientSecret.value) {
    ElMessage.warning('客户端 ID 和密钥不能为空')
    return
  }
  saving.value = true
  try {
    settings.save(creds())
    ElMessage.success('已保存到本机浏览器')
  } finally {
    saving.value = false
  }
}

async function onLogout() {
  try {
    await ElMessageBox.confirm('将清除本机保存的客户端凭证，并返回连接配置页。', '清除凭证', {
      type: 'warning',
      confirmButtonText: '清除并退出',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  settings.clearCredentials()
  await router.replace({ name: 'login' })
}

async function onTest() {
  settings.save(creds())
  testing.value = true
  testResult.value = null
  try {
    const live = await healthApi.live()
    const ready = await healthApi.ready()
    const lines = [
      `GET /health/live  → ${JSON.stringify(live)}`,
      `GET /health/ready → ${JSON.stringify(ready)}`,
    ]
    if (!settings.hasCredentials) {
      testResult.value = {
        ok: live.status === 'ok',
        detail: `${lines.join('\n')}\n\n未填写 Client 凭证，已跳过签名接口探测。`,
      }
      return
    }
    const list = await servicesApi.list({ page: 1, limit: 1 })
    lines.push(`GET /v1/admin/services?limit=1 → total=${list.total}`)
    if (list.list[0]) lines.push(prettyJson(list.list[0]))
    testResult.value = { ok: true, detail: lines.join('\n') }
    ElMessage.success('连接与签名校验通过')
  } catch (err) {
    toastError(err, '测试连接失败')
    testResult.value = {
      ok: false,
      detail: err instanceof Error ? err.message : String(err),
    }
  } finally {
    testing.value = false
  }
}
</script>

<style scoped>
.form-card {
  padding: 24px 28px 28px;
  max-width: 760px;
}
.hint {
  margin-top: 6px;
  color: var(--jc-text-secondary);
  font-size: 12px;
  line-height: 1.6;
}
.hint code {
  background: #f3f4f6;
  padding: 0 4px;
  border-radius: 4px;
  font-size: 12px;
}
.result {
  margin-top: 8px;
  padding-top: 8px;
}
.result-title {
  font-weight: 600;
  margin-bottom: 8px;
}
.result.ok .result-title {
  color: var(--jc-success);
}
.result.bad .result-title {
  color: var(--jc-danger);
}
</style>
