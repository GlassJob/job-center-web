<template>
  <div>
    <div class="jc-toolbar">
      <el-input v-model="keyword" clearable placeholder="搜索凭据" @keyup.enter="reload" @clear="reload" />
      <el-select v-model="status" clearable placeholder="状态" style="width: 140px" @change="reload">
        <el-option label="启用" value="ACTIVE" />
        <el-option label="已吊销" value="REVOKED" />
      </el-select>
      <el-button @click="reload">查询</el-button>
      <span class="jc-toolbar-spacer" />
      <el-button type="primary" @click="openCreate">新建凭据</el-button>
    </div>

    <el-table v-loading="loading" :data="list" @row-click="openEdit">
      <el-table-column label="名称" min-width="160" prop="name" />
      <el-table-column label="状态" width="110">
        <template #default="{ row }"><StatusTag :status="row.status" /></template>
      </el-table-column>
      <el-table-column label="范围" min-width="200">
        <template #default="{ row }">
          <div>{{ scopeText(row.allowed_job_codes, '全部任务') }}</div>
          <div class="jc-muted">{{ scopeText(row.allowed_ips, '不限 IP') }}</div>
        </template>
      </el-table-column>
      <el-table-column label="密钥尾号" width="110">
        <template #default="{ row }"><span class="jc-code">{{ row.secret_hint || '—' }}</span></template>
      </el-table-column>
      <el-table-column label="过期时间" width="180">
        <template #default="{ row }">{{ formatTime(row.expires_at) }}</template>
      </el-table-column>
      <el-table-column label="最近使用" width="180">
        <template #default="{ row }">{{ formatTime(row.last_used_at) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="220" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click.stop="openEdit(row)">编辑</el-button>
          <el-button link type="primary" @click.stop="onRotate(row)">轮换</el-button>
          <el-button link type="danger" @click.stop="onDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>
    <div class="pager">
      <el-pagination
        v-model:current-page="page"
        v-model:page-size="limit"
        background
        layout="total, sizes, prev, pager, next"
        :total="total"
        :page-sizes="[10, 20, 50]"
        @current-change="fetchList"
        @size-change="reload"
      />
    </div>

    <el-dialog v-model="visible" :title="editing ? '编辑凭据' : '新建凭据'" width="600px">
      <el-form label-width="120px">
        <el-form-item label="名称" required>
          <el-input v-model="form.name" />
        </el-form-item>
        <el-form-item label="任务范围">
          <div class="tag-editor">
            <el-tag
              v-for="code in form.jobCodes"
              :key="code"
              closable
              @close="form.jobCodes = form.jobCodes.filter((item) => item !== code)"
            >{{ code }}</el-tag>
            <el-input
              v-model="jobDraft"
              placeholder="输入编码或 demo.* 后回车"
              @keydown.enter.prevent="addJob"
            />
          </div>
          <div v-if="jobSuggestions.length" class="suggest">
            <button
              v-for="code in jobSuggestions"
              :key="code"
              type="button"
              class="jc-chip"
              @click="addJobCode(code)"
            >{{ code }}</button>
          </div>
          <p class="hint">留空表示本服务的全部任务。可以填完整编码，也可以填 demo.* 这类前缀。</p>
        </el-form-item>
        <el-form-item label="IP 范围">
          <div class="tag-editor">
            <el-tag
              v-for="ip in form.ips"
              :key="ip"
              closable
              @close="form.ips = form.ips.filter((item) => item !== ip)"
            >{{ ip }}</el-tag>
            <el-input
              v-model="ipDraft"
              placeholder="输入 IP 或 CIDR 后回车"
              @keydown.enter.prevent="addIp"
            />
          </div>
          <p class="hint">留空不限制来源。执行器建立 WebSocket 时会按这里校验。</p>
        </el-form-item>
        <el-form-item label="过期时间">
          <el-date-picker
            v-model="form.expiresAt"
            type="datetime"
            clearable
            placeholder="不设置则长期有效"
            style="width: 100%"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="onSubmit">保存</el-button>
      </template>
    </el-dialog>

    <SecretDialog
      v-model="secretVisible"
      :title="secretTitle"
      :name="secretName"
      :id="secretId"
      :secret="secretValue"
      :token="secretToken"
      @dismissed="clearSecret"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { credentialsApi, jobsApi } from '@/api'
import type { CredentialCreated, CredentialView, PatchCredentialInput } from '@/api/types'
import { confirmAction, confirmDelete, toastError } from '@/utils/feedback'
import { formatTime, toRfc3339Utc } from '@/utils/time'
import StatusTag from '@/components/StatusTag.vue'
import SecretDialog from '@/components/SecretDialog.vue'

const props = defineProps<{ serviceId: string }>()

function toUtc(value: Date | string): string {
  return toRfc3339Utc(value instanceof Date ? value : new Date(value))
}

const loading = ref(false)
const saving = ref(false)
const list = ref<CredentialView[]>([])
const total = ref(0)
const page = ref(1)
const limit = ref(20)
const keyword = ref('')
const status = ref('')
const visible = ref(false)
const editing = ref<CredentialView | null>(null)
const form = reactive({
  name: '',
  jobCodes: [] as string[],
  ips: [] as string[],
  expiresAt: null as Date | string | null,
})
const jobDraft = ref('')
const ipDraft = ref('')
const jobOptions = ref<string[]>([])

const secretVisible = ref(false)
const secretTitle = ref('请保存一次性密钥')
const secretName = ref('')
const secretId = ref('')
const secretValue = ref('')
const secretToken = ref('')

function showSecret(item: CredentialCreated, title: string) {
  secretTitle.value = title
  secretName.value = item.name
  secretId.value = item.id
  secretValue.value = item.secret
  secretToken.value = item.token
  secretVisible.value = true
}

function clearSecret() {
  secretValue.value = ''
  secretToken.value = ''
}

async function fetchList() {
  loading.value = true
  try {
    const res = await credentialsApi.list(props.serviceId, {
      keyword: keyword.value.trim(),
      status: status.value,
      page: page.value,
      limit: limit.value,
    })
    list.value = res.list
    total.value = res.total
  } catch (err) {
    toastError(err, '加载凭据失败')
  } finally {
    loading.value = false
  }
}

function reload() {
  page.value = 1
  void fetchList()
}

function scopeText(values: string[] | null | undefined, emptyLabel: string) {
  if (!values?.length) return emptyLabel
  return values.join('、')
}

function pushTag(list: string[], raw: string) {
  const value = raw.trim()
  if (!value || list.includes(value)) return
  list.push(value)
}

function addJob() {
  pushTag(form.jobCodes, jobDraft.value)
  jobDraft.value = ''
}

function addJobCode(code: string) {
  pushTag(form.jobCodes, code)
}

function addIp() {
  pushTag(form.ips, ipDraft.value)
  ipDraft.value = ''
}

const jobSuggestions = computed(() => jobOptions.value.filter((code) => !form.jobCodes.includes(code)).slice(0, 8))

async function loadJobOptions() {
  try {
    const res = await jobsApi.list(props.serviceId, { page: 1, limit: 100 })
    jobOptions.value = res.list.map((item) => item.code).filter(Boolean)
  } catch {
    jobOptions.value = []
  }
}

function resetDrafts() {
  jobDraft.value = ''
  ipDraft.value = ''
}

function openCreate() {
  editing.value = null
  form.name = ''
  form.jobCodes = []
  form.ips = []
  form.expiresAt = null
  resetDrafts()
  visible.value = true
  void loadJobOptions()
}

function openEdit(row: CredentialView) {
  editing.value = row
  form.name = row.name
  form.jobCodes = [...(row.allowed_job_codes || [])]
  form.ips = [...(row.allowed_ips || [])]
  form.expiresAt = row.expires_at ? new Date(row.expires_at) : null
  resetDrafts()
  visible.value = true
  void loadJobOptions()
}

async function onSubmit() {
  if (!form.name.trim()) {
    ElMessage.warning('请填写名称')
    return
  }
  saving.value = true
  try {
    addJob()
    addIp()
    if (editing.value) {
      const body: PatchCredentialInput = { name: form.name.trim() }
      if (form.jobCodes.length) body.allowed_job_codes = [...form.jobCodes]
      else body.clear_allowed_job_codes = true
      if (form.ips.length) body.allowed_ips = [...form.ips]
      else body.clear_allowed_ips = true
      if (form.expiresAt) body.expires_at = toUtc(form.expiresAt)
      else body.clear_expires_at = true
      await credentialsApi.patch(props.serviceId, editing.value.id, body)
      ElMessage.success('已更新')
    } else {
      const created = await credentialsApi.create(props.serviceId, {
        name: form.name.trim(),
        allowed_job_codes: form.jobCodes.length ? form.jobCodes : undefined,
        allowed_ips: form.ips.length ? form.ips : undefined,
        expires_at: form.expiresAt ? toUtc(form.expiresAt) : undefined,
      })
      visible.value = false
      showSecret(created, '凭据已创建，请保存密钥')
      await fetchList()
      return
    }
    visible.value = false
    await fetchList()
  } catch (err) {
    toastError(err, '保存失败')
  } finally {
    saving.value = false
  }
}

async function onRotate(row: CredentialView) {
  const ok = await confirmAction(`确认轮换凭据「${row.name}」的密钥？旧密钥将立即失效。`, '轮换密钥')
  if (!ok) return
  try {
    const created = await credentialsApi.rotate(props.serviceId, row.id)
    showSecret(created, '密钥已轮换，请保存新密钥')
    await fetchList()
  } catch (err) {
    toastError(err, '轮换失败')
  }
}

async function onDelete(row: CredentialView) {
  const mode = await confirmDelete(row.name)
  if (!mode) return
  try {
    await credentialsApi.remove(props.serviceId, row.id, mode === 'hard')
    ElMessage.success(mode === 'hard' ? '已永久删除' : '已吊销')
    await fetchList()
  } catch (err) {
    toastError(err, '删除失败')
  }
}

onMounted(() => {
  void fetchList()
})
</script>

<style scoped>
.pager { display: flex; justify-content: flex-end; padding: 14px 4px 4px; }
.tag-editor {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  width: 100%;
  padding: 6px;
  border: 1px solid var(--jc-border);
  border-radius: 8px;
  background: #fff;
}
.tag-editor .el-input { flex: 1; min-width: 180px; }
.tag-editor :deep(.el-input__wrapper) {
  box-shadow: none !important;
  background: transparent;
}
.suggest { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.hint { margin: 6px 0 0; color: var(--jc-text-secondary); font-size: 12px; line-height: 1.5; }
</style>
