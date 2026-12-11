<template>
  <div class="login">
    <div class="panel">
      <div class="brand">
        <img src="/logo.svg" width="36" height="36" alt="" />
        <div>
          <div class="wordmark">任务中心</div>
          <div class="sub">配置管理端客户端后进入控制台</div>
        </div>
      </div>

      <el-form label-position="top" @submit.prevent="onEnter">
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
        <el-form-item label="操作者名称">
          <el-input v-model="operatorName" placeholder="可选，写入审计" clearable />
        </el-form-item>
        <el-form-item label="操作者 ID">
          <el-input v-model="operatorId" placeholder="可选" clearable />
        </el-form-item>
        <el-button type="primary" class="enter" :loading="busy" native-type="submit">
          验证并进入
        </el-button>
      </el-form>

      <p class="note">凭证只存在本机浏览器，不会上传到构建产物。请使用任务中心「API 客户端」中的管理端凭据。</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { healthApi, servicesApi } from '@/api'
import { useSettingsStore } from '@/stores/settings'
import { toastError } from '@/utils/feedback'
import { ElMessage } from 'element-plus'
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const settings = useSettingsStore()
const router = useRouter()
const route = useRoute()

const clientId = ref(settings.settings.clientId)
const clientSecret = ref(settings.settings.clientSecret)
const operatorId = ref(settings.settings.operatorId)
const operatorName = ref(settings.settings.operatorName)
const busy = ref(false)

async function onEnter() {
  const id = clientId.value.trim()
  const secret = clientSecret.value
  if (!id || !secret) {
    ElMessage.warning('请填写客户端 ID 和密钥')
    return
  }
  busy.value = true
  try {
    settings.save({
      clientId: id,
      clientSecret: secret,
      operatorId: operatorId.value,
      operatorName: operatorName.value,
    })
    await healthApi.live()
    await servicesApi.list({ page: 1, limit: 1 })
    ElMessage.success('连接成功')
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    await router.replace(redirect.startsWith('/') ? redirect : '/')
  } catch (err) {
    toastError(err, '无法进入：凭证无效或后端不可达')
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.login {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background:
    radial-gradient(900px 420px at 15% -10%, rgba(113, 71, 232, 0.14), transparent 55%),
    radial-gradient(700px 360px at 90% 100%, rgba(113, 71, 232, 0.08), transparent 50%),
    var(--jc-bg);
}

.panel {
  width: 100%;
  max-width: 420px;
  background: var(--jc-card);
  border: 1px solid var(--jc-border);
  border-radius: 12px;
  box-shadow: var(--jc-shadow-md);
  padding: 28px 28px 24px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 22px;
}

.wordmark {
  font-size: 18px;
  font-weight: 650;
  letter-spacing: -0.02em;
  color: var(--jc-text);
}

.sub {
  margin-top: 2px;
  font-size: 13px;
  color: var(--jc-text-secondary);
}

.enter {
  width: 100%;
}

.note {
  margin: 16px 0 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--jc-text-muted);
}
</style>
