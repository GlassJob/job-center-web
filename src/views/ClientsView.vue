<template>
  <div class="jc-page">
    <PageHeader title="API 客户端" description="管理调用管理接口的 HMAC 客户端、权限范围、任务级资源绑定与密钥轮换。">
      <el-button type="primary" @click="openCreate">新建 API 客户端</el-button>
    </PageHeader>

    <div class="jc-card table-card">
      <div class="jc-toolbar">
        <el-input v-model="keyword" clearable placeholder="搜索名称" @keyup.enter="reload" @clear="reload" />
        <el-select v-model="status" clearable placeholder="状态" style="width: 140px" @change="reload">
          <el-option label="启用" value="ACTIVE" />
          <el-option label="已吊销" value="REVOKED" />
          <el-option label="停用" value="DISABLED" />
        </el-select>
        <el-button @click="reload">查询</el-button>
      </div>

      <el-table v-loading="loading" :data="list" @row-click="openEdit">
        <el-table-column label="客户端" min-width="200">
          <template #default="{ row }">
            <div class="name">{{ row.name }}</div>
            <div class="jc-code">{{ row.id }}</div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }"><StatusTag :status="row.status" /></template>
        </el-table-column>
        <el-table-column label="权限范围" min-width="200">
          <template #default="{ row }">
            <div class="scopes">
              <el-tag v-for="scope in row.scopes || []" :key="scope" size="small" effect="plain" :title="scope">{{ scopeLabel(scope) }}</el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="资源范围" min-width="180">
          <template #default="{ row }">
            <span class="muted">{{ allowedJobsSummary(row.allowed_jobs) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="密钥提示" width="130">
          <template #default="{ row }"><span class="jc-code">{{ row.secret_hint || '—' }}</span></template>
        </el-table-column>
        <el-table-column label="最近使用" width="180">
          <template #default="{ row }">{{ formatTime(row.last_used_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="240" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="openEdit(row)">编辑</el-button>
            <el-button link type="primary" @click.stop="onRotate(row)">轮换</el-button>
            <el-button v-if="row.status !== 'REVOKED'" link type="danger" @click.stop="onRevoke(row)">吊销</el-button>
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
    </div>

    <el-dialog v-model="visible" :title="editing ? '编辑客户端' : '新建客户端'" width="720px">
      <el-form label-width="96px">
        <el-form-item label="名称" required>
          <el-input v-model="form.name" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item v-if="editing" label="状态">
          <el-select v-model="form.status" style="width: 180px">
            <el-option label="启用" value="ACTIVE" />
            <el-option label="停用" value="DISABLED" />
            <el-option label="已吊销" value="REVOKED" />
          </el-select>
        </el-form-item>
        <el-form-item label="权限范围">
          <el-checkbox-group v-model="form.scopes" class="scope-group">
            <el-checkbox v-for="item in CLIENT_SCOPE_OPTIONS" :key="item.value" :value="item.value" :label="item.value">
              {{ item.label }}
              <span class="jc-code">{{ item.value }}</span>
            </el-checkbox>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item label="资源范围">
          <div class="resource-box">
            <el-radio-group v-model="form.resourceMode" @change="onResourceModeChange">
              <el-radio value="all">不限制（全部服务/任务）</el-radio>
              <el-radio value="bound">按服务绑定</el-radio>
            </el-radio-group>
            <template v-if="form.resourceMode === 'bound'">
              <div class="bind-toolbar">
                <el-select
                  v-model="addServiceId"
                  filterable
                  clearable
                  placeholder="添加服务"
                  style="width: 280px"
                >
                  <el-option
                    v-for="svc in availableServices"
                    :key="svc.id"
                    :label="`${svc.name} (${svc.code})`"
                    :value="svc.id"
                  />
                </el-select>
                <el-button :disabled="!addServiceId" @click="addBinding">添加</el-button>
              </div>
              <p class="hint">有限任务编码时不能管理该服务凭据/服务本身；「全部任务」才允许服务级写。</p>
              <div v-for="(entry, idx) in form.bindings" :key="entry.service_id" class="bind-card">
                <div class="bind-head">
                  <strong>{{ serviceLabel(entry.service_id) }}</strong>
                  <el-button link type="danger" @click="removeBinding(idx)">移除</el-button>
                </div>
                <el-radio-group v-model="entry.mode" size="small" @change="() => onBindingModeChange(entry)">
                  <el-radio-button value="all">全部任务</el-radio-button>
                  <el-radio-button value="codes">指定编码</el-radio-button>
                </el-radio-group>
                <template v-if="entry.mode === 'codes'">
                  <div class="tag-editor">
                    <el-tag
                      v-for="code in entry.jobCodes"
                      :key="code"
                      closable
                      @close="entry.jobCodes = entry.jobCodes.filter((c) => c !== code)"
                    >{{ code }}</el-tag>
                    <el-input
                      v-model="entry.draft"
                      placeholder="输入 job code 或 prefix.* 后回车"
                      @keydown.enter.prevent="addJobCode(entry)"
                    />
                  </div>
                  <div v-if="jobOptionsMap[entry.service_id]?.length" class="job-picks">
                    <button
                      v-for="code in jobOptionsMap[entry.service_id]"
                      :key="code"
                      type="button"
                      class="job-pick"
                      @click="pickJobCode(entry, code)"
                    >{{ code }}</button>
                  </div>
                </template>
              </div>
            </template>
          </div>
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
      @dismissed="secretValue = ''"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { clientsApi, jobsApi, servicesApi } from '@/api'
import {
  CLIENT_SCOPE_OPTIONS,
  DEFAULT_CLIENT_SCOPES,
  type ClientAllowedJob,
  type ClientCreated,
  type ClientView,
  type PatchClientInput,
  type ServiceDetail,
} from '@/api/types'
import { confirmAction, confirmDelete, toastError } from '@/utils/feedback'
import { scopeLabel } from '@/utils/labels'
import { formatTime } from '@/utils/time'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import SecretDialog from '@/components/SecretDialog.vue'

type BindingForm = {
  service_id: string
  mode: 'all' | 'codes'
  jobCodes: string[]
  draft: string
}

const loading = ref(false)
const saving = ref(false)
const list = ref<ClientView[]>([])
const total = ref(0)
const page = ref(1)
const limit = ref(20)
const keyword = ref('')
const status = ref('')
const visible = ref(false)
const editing = ref<ClientView | null>(null)
const services = ref<ServiceDetail[]>([])
const addServiceId = ref('')
const jobOptionsMap = reactive<Record<string, string[]>>({})

const form = reactive({
  name: '',
  description: '',
  status: 'ACTIVE',
  scopes: [] as string[],
  resourceMode: 'all' as 'all' | 'bound',
  bindings: [] as BindingForm[],
})

const secretVisible = ref(false)
const secretTitle = ref('请保存一次性密钥')
const secretName = ref('')
const secretId = ref('')
const secretValue = ref('')

const availableServices = computed(() => {
  const used = new Set(form.bindings.map((b) => b.service_id))
  return services.value.filter((s) => !used.has(s.id))
})

function serviceLabel(id: string) {
  const s = services.value.find((x) => x.id === id)
  return s ? `${s.name} (${s.code})` : id
}

function allowedJobsSummary(jobs: ClientAllowedJob[] | null | undefined) {
  if (jobs == null) return '不限制'
  if (!jobs.length) return '—'
  return `${jobs.length} 个服务`
}

function showSecret(item: ClientCreated, title: string) {
  secretTitle.value = title
  secretName.value = item.name
  secretId.value = item.id
  secretValue.value = item.secret
  secretVisible.value = true
}

async function loadServices() {
  try {
    const res = await servicesApi.list({ limit: 100 })
    services.value = res.list
  } catch {
    services.value = []
  }
}

async function loadJobOptions(serviceId: string) {
  if (jobOptionsMap[serviceId]) return
  try {
    const res = await jobsApi.list(serviceId, { limit: 100 })
    jobOptionsMap[serviceId] = res.list.map((j) => j.code).filter(Boolean)
  } catch {
    jobOptionsMap[serviceId] = []
  }
}

async function fetchList() {
  loading.value = true
  try {
    const res = await clientsApi.list({
      keyword: keyword.value.trim(),
      status: status.value,
      page: page.value,
      limit: limit.value,
    })
    list.value = res.list
    total.value = res.total
  } catch (err) {
    toastError(err, '加载客户端失败')
  } finally {
    loading.value = false
  }
}

function reload() {
  page.value = 1
  void fetchList()
}

function resetForm() {
  form.name = ''
  form.description = ''
  form.status = 'ACTIVE'
  form.scopes = [...DEFAULT_CLIENT_SCOPES]
  form.resourceMode = 'all'
  form.bindings = []
  addServiceId.value = ''
}

function openCreate() {
  editing.value = null
  resetForm()
  visible.value = true
  void loadServices()
}

function openEdit(row: ClientView) {
  editing.value = row
  form.name = row.name
  form.description = row.description || ''
  form.status = row.status
  form.scopes = [...(row.scopes || [])].filter((s) => s !== '*')
  if (row.allowed_jobs == null) {
    form.resourceMode = 'all'
    form.bindings = []
  } else {
    form.resourceMode = 'bound'
    form.bindings = row.allowed_jobs.map((e) => ({
      service_id: e.service_id,
      mode: e.job_codes == null ? 'all' : 'codes',
      jobCodes: e.job_codes ? [...e.job_codes] : [],
      draft: '',
    }))
    for (const b of form.bindings) {
      if (b.mode === 'codes') void loadJobOptions(b.service_id)
    }
  }
  addServiceId.value = ''
  visible.value = true
  void loadServices()
}

function onResourceModeChange() {
  if (form.resourceMode === 'all') {
    form.bindings = []
  }
}

function addBinding() {
  const id = addServiceId.value
  if (!id) return
  form.bindings.push({ service_id: id, mode: 'all', jobCodes: [], draft: '' })
  addServiceId.value = ''
}

function removeBinding(idx: number) {
  form.bindings.splice(idx, 1)
}

function onBindingModeChange(entry: BindingForm) {
  if (entry.mode === 'codes') {
    void loadJobOptions(entry.service_id)
  } else {
    entry.jobCodes = []
    entry.draft = ''
  }
}

function addJobCode(entry: BindingForm) {
  const code = entry.draft.trim()
  if (!code) return
  if (!entry.jobCodes.includes(code)) entry.jobCodes.push(code)
  entry.draft = ''
}

function pickJobCode(entry: BindingForm, code: string) {
  if (!entry.jobCodes.includes(code)) entry.jobCodes.push(code)
}

function buildAllowedJobs(): ClientAllowedJob[] | null {
  if (form.resourceMode === 'all') return null
  return form.bindings.map((b) => ({
    service_id: b.service_id,
    job_codes: b.mode === 'all' ? null : [...b.jobCodes],
  }))
}

async function onSubmit() {
  if (!form.name.trim()) {
    ElMessage.warning('请填写名称')
    return
  }
  if (form.scopes.length === 0) {
    ElMessage.warning('请至少选择一个权限范围')
    return
  }
  if (form.resourceMode === 'bound' && form.bindings.length === 0) {
    ElMessage.warning('请至少绑定一个服务，或不限制资源范围')
    return
  }
  saving.value = true
  try {
    const allowed = buildAllowedJobs()
    if (editing.value) {
      const body: PatchClientInput = {
        name: form.name.trim(),
        description: form.description,
        status: form.status,
        scopes: form.scopes,
      }
      if (allowed == null) body.clear_allowed_jobs = true
      else body.allowed_jobs = allowed
      await clientsApi.patch(editing.value.id, body)
      ElMessage.success('已更新')
      visible.value = false
      await fetchList()
    } else {
      const created = await clientsApi.create({
        name: form.name.trim(),
        description: form.description,
        scopes: form.scopes,
        allowed_jobs: allowed ?? undefined,
      })
      visible.value = false
      showSecret(created, '客户端已创建，请保存密钥')
      await fetchList()
    }
  } catch (err) {
    toastError(err, '保存失败')
  } finally {
    saving.value = false
  }
}

async function onRotate(row: ClientView) {
  const ok = await confirmAction(`确认轮换客户端「${row.name}」的密钥？旧密钥将立即失效。`, '轮换密钥')
  if (!ok) return
  try {
    const created = await clientsApi.rotate(row.id)
    showSecret(created, '密钥已轮换，请保存新密钥')
    await fetchList()
  } catch (err) {
    toastError(err, '轮换失败')
  }
}

async function onRevoke(row: ClientView) {
  const ok = await confirmAction(`确认吊销客户端「${row.name}」？`, '吊销客户端')
  if (!ok) return
  try {
    await clientsApi.revoke(row.id)
    ElMessage.success('已吊销')
    await fetchList()
  } catch (err) {
    toastError(err, '吊销失败')
  }
}

async function onDelete(row: ClientView) {
  const mode = await confirmDelete(row.name)
  if (!mode) return
  try {
    await clientsApi.remove(row.id, mode === 'hard')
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
.table-card { padding: 16px 16px 12px; }
.name { font-weight: 600; }
.scopes { display: flex; flex-wrap: wrap; gap: 4px; }
.muted { color: var(--el-text-color-secondary); font-size: 13px; }
.pager { display: flex; justify-content: flex-end; padding: 14px 4px 4px; }
.scope-group {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px 12px;
}
.scope-group :deep(.el-checkbox) {
  margin-right: 0;
  height: auto;
  align-items: flex-start;
  white-space: normal;
}
.resource-box { width: 100%; display: flex; flex-direction: column; gap: 10px; }
.bind-toolbar { display: flex; gap: 8px; align-items: center; }
.hint { margin: 0; font-size: 12px; color: var(--el-text-color-secondary); }
.bind-card {
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.bind-head { display: flex; justify-content: space-between; align-items: center; }
.tag-editor {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.tag-editor .el-input { width: 220px; }
.job-picks { display: flex; flex-wrap: wrap; gap: 4px; }
.job-pick {
  border: 1px dashed var(--el-border-color);
  background: transparent;
  border-radius: 4px;
  padding: 2px 8px;
  font-size: 12px;
  cursor: pointer;
  color: var(--el-text-color-regular);
}
.job-pick:hover { border-color: var(--el-color-primary); color: var(--el-color-primary); }
</style>
