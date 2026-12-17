<template>
  <el-container class="shell" :class="{ collapsed }">
    <el-aside class="sidebar" :width="asideWidth">
      <div class="brand" @click="router.push('/')" role="link" aria-label="任务中心">
        <div class="logo" aria-hidden="true">
          <img src="/logo.svg" width="28" height="28" alt="" />
        </div>
        <div v-show="!collapsed" class="brand-text">
          <div class="wordmark">任务中心</div>
          <div class="brand-sub">调度控制台</div>
        </div>
      </div>

      <nav class="nav">
        <template v-for="group in navGroups" :key="group.title">
          <div v-show="!collapsed" class="group-title">{{ group.title }}</div>
          <router-link
            v-for="item in group.items"
            :key="item.to"
            :to="item.to"
            class="nav-item"
            :class="{ active: isActive(item.to) }"
            :title="item.label"
          >
            <el-icon :size="18"><component :is="item.icon" /></el-icon>
            <span v-show="!collapsed">{{ item.label }}</span>
          </router-link>
        </template>
      </nav>
      <div class="sidebar-foot">
        <div class="foot-right">
          <span class="conn" :class="healthClass" :title="healthTitle">
            <span class="dot" />
            <span v-show="!collapsed" class="conn-text">
              {{ healthLabel }}
              <span v-if="centerVersion" class="conn-ver">{{ centerVersion }}</span>
            </span>
          </span>
          <button class="operator" type="button" title="连接设置" @click="router.push('/settings')">
            <span class="avatar">{{ operatorInitial }}</span>
            <span v-show="!collapsed" class="op-name">{{ settings.displayOperator }}</span>
          </button>
        </div>
        <button class="fold-btn" type="button" @click="collapsed = !collapsed" :title="collapsed ? '展开菜单' : '收起菜单'">
          <el-icon :size="18"><Fold v-if="!collapsed" /><Expand v-else /></el-icon>
          <span v-show="!collapsed">收起菜单</span>
        </button>
      </div>
    </el-aside>

    <el-main class="content">
      <router-view />
    </el-main>
  </el-container>
</template>

<script setup lang="ts">
import { healthApi } from '@/api'
import { useSettingsStore } from '@/stores/settings'
import {
    AlarmClock,
    Calendar,
    Clock,
    Cpu,
    Expand,
    Fold,
    Grid,
    Key,
    List,
    OfficeBuilding,
    Setting,
    Ticket,
    Warning,
} from '@element-plus/icons-vue'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const router = useRouter()
const route = useRoute()
const settings = useSettingsStore()
const collapsed = ref(false)
const asideWidth = computed(() =>
  collapsed.value ? 'var(--jc-sidebar-collapsed)' : 'var(--jc-sidebar-width)',
)

const navGroups = [
  {
    title: '调度中心',
    items: [
      { to: '/', label: '概览', icon: Grid },
      { to: '/services', label: '服务', icon: OfficeBuilding },
      { to: '/instances', label: '执行器', icon: Cpu },
      { to: '/jobs', label: '任务', icon: List },
      { to: '/schedules', label: '调度', icon: Calendar },
      { to: '/triggers', label: '触发计划', icon: AlarmClock },
      { to: '/executions', label: '执行记录', icon: Ticket },
      { to: '/logs', label: '执行日志', icon: Warning },
    ],
  },
  {
    title: '安全',
    items: [
      { to: '/clients', label: 'API 客户端', icon: Key },
      { to: '/audits', label: '审计', icon: Clock },
    ],
  },
  {
    title: '系统',
    items: [{ to: '/settings', label: '连接设置', icon: Setting }],
  },
]

function isActive(to: string): boolean {
  if (to === '/') return route.path === '/'
  if (to === '/jobs') return route.path === '/jobs' || Boolean(route.params.jobId)
  if (to === '/instances') return route.path === '/instances' || Boolean(route.params.instanceId)
  if (to === '/executions') {
    return route.path === '/executions' || Boolean(route.params.executionId)
  }
  if (to === '/schedules') return route.path === '/schedules' || route.path.startsWith('/schedules')
  if (to === '/triggers') return route.path === '/triggers' || route.path.startsWith('/triggers')
  if (to === '/services') {
    if (route.params.jobId || route.params.instanceId || route.params.executionId) return false
    return route.path === '/services' || route.path.startsWith('/services/')
  }
  return route.path === to || route.path.startsWith(`${to}/`)
}

const liveOk = ref<boolean | null>(null)
const readyOk = ref<boolean | null>(null)
const centerVersion = ref('')
let timer: number | undefined

const healthLabel = computed(() => {
  if (liveOk.value === null) return '检测中'
  if (liveOk.value && readyOk.value) return '已连接'
  if (liveOk.value && readyOk.value === false) return '存活但未就绪'
  return '无法连接'
})

const healthTitle = computed(() => {
  if (centerVersion.value) return `${healthLabel.value} · ${centerVersion.value}`
  return healthLabel.value
})

const healthClass = computed(() => {
  if (liveOk.value && readyOk.value) return 'ok'
  if (liveOk.value) return 'warn'
  if (liveOk.value === null) return 'pending'
  return 'bad'
})

const operatorInitial = computed(() => {
  const name = settings.displayOperator
  return name.slice(0, 1).toUpperCase()
})

async function probe() {
  try {
    const live = await healthApi.live()
    liveOk.value = live?.status === 'ok'
    centerVersion.value = typeof live?.version === 'string' ? live.version.trim() : ''
  } catch {
    liveOk.value = false
    readyOk.value = false
    centerVersion.value = ''
    return
  }
  try {
    const ready = await healthApi.ready()
    readyOk.value = ready?.status === 'ok'
  } catch {
    readyOk.value = false
  }
}

onMounted(() => {
  void probe()
  timer = window.setInterval(() => void probe(), 30000)
})

onUnmounted(() => {
  if (timer) window.clearInterval(timer)
})
</script>

<style scoped>
.shell {
  display: flex;
  width: 100%;
  max-width: 100%;
  height: 100vh;
  overflow: hidden;
  background:
    radial-gradient(900px 320px at 12% -8%, rgba(113, 71, 232, 0.09), transparent 60%),
    var(--jc-bg);
}
.sidebar {
  overflow: hidden;
  background:
    linear-gradient(180deg, rgba(113, 71, 232, 0.16), transparent 180px),
    var(--jc-sidebar-bg);
  border-right: 1px solid #0e0c14;
  display: flex;
  flex-direction: column;
  height: 100%;
  transition: width 0.2s ease;
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 16px 16px 14px;
  cursor: pointer;
  min-height: 64px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}
.collapsed .brand {
  justify-content: center;
  padding-left: 0;
  padding-right: 0;
}
.logo,
.logo img {
  display: block;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
}
.brand-text {
  min-width: 0;
}
.wordmark {
  font-weight: 700;
  line-height: 1.15;
  font-size: 15px;
  color: #fff;
  letter-spacing: 0.04em;
  white-space: nowrap;
}
.brand-sub {
  margin-top: 2px;
  font-size: 11px;
  font-weight: 500;
  color: var(--jc-sidebar-muted);
  letter-spacing: 0.04em;
  white-space: nowrap;
}
.nav {
  padding: 10px 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  overflow: auto;
  flex: 1;
}
.sidebar-foot {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 12px 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}
.collapsed .sidebar-foot {
  align-items: center;
  padding-left: 8px;
  padding-right: 8px;
}
.foot-right {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  width: 100%;
}
.collapsed .foot-right {
  align-items: center;
  width: auto;
}
.group-title {
  margin: 16px 10px 6px;
  font-size: 11px;
  font-weight: 600;
  color: var(--jc-sidebar-muted);
  letter-spacing: 0.08em;
}
.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  color: var(--jc-sidebar-text);
  font-weight: 500;
}
.nav-item:hover {
  background: rgba(255, 255, 255, 0.06);
  color: #fff;
}
.nav-item.active {
  background: linear-gradient(180deg, #7c56f2 0%, #6840d8 100%);
  color: #fff;
  box-shadow: 0 8px 18px rgba(90, 53, 209, 0.32);
}
.collapsed .nav-item {
  justify-content: center;
  padding: 0;
}
.fold-btn {
  border: 0;
  background: transparent;
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  color: var(--jc-sidebar-text);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 10px;
  font: inherit;
  font-weight: 500;
}
.fold-btn .el-icon {
  width: 18px;
  flex: 0 0 18px;
}
.collapsed .fold-btn {
  width: 38px;
  justify-content: center;
  padding: 0;
}
.fold-btn:hover {
  background: rgba(255, 255, 255, 0.06);
  color: #fff;
}
.conn {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 500;
  background: transparent;
  color: var(--jc-sidebar-text);
}
.conn-text {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
}
.conn-ver {
  font-size: 12px;
  font-weight: 400;
  color: var(--jc-sidebar-muted, #94a3b8);
  font-variant-numeric: tabular-nums;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.conn .dot {
  width: 8px;
  height: 8px;
  margin: 0 5px;
  border-radius: 50%;
  background: currentColor;
  flex: 0 0 8px;
}
.conn.ok { color: #6ee7b7; }
.conn.warn { color: #fcd34d; }
.conn.bad { color: #fca5a5; }
.collapsed .conn {
  width: 38px;
  justify-content: center;
  padding: 0;
}
.operator {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  background: transparent;
  border: 0;
  font: inherit;
  font-weight: 500;
  cursor: pointer;
  color: var(--jc-sidebar-text);
}
.operator:hover {
  background: rgba(255, 255, 255, 0.14);
}
.collapsed .operator {
  width: 38px;
  justify-content: center;
  padding: 0;
}
.avatar {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #ede9fe;
  color: var(--jc-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 18px;
  font-weight: 700;
  font-size: 11px;
}
.op-name {
  font-weight: 600;
  color: inherit;
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.content {
  padding: 22px 28px 40px;
}
</style>
