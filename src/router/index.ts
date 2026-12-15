import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import AdminLayout from '@/layouts/AdminLayout.vue'
import { useSettingsStore } from '@/stores/settings'

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: { title: '连接配置', public: true },
  },
  {
    path: '/',
    component: AdminLayout,
    children: [
      {
        path: '',
        name: 'overview',
        component: () => import('@/views/OverviewView.vue'),
        meta: { title: '概览', breadcrumb: [{ title: '概览' }] },
      },
      {
        path: 'jobs',
        name: 'jobs',
        component: () => import('@/views/JobsView.vue'),
        meta: { title: '任务', breadcrumb: [{ title: '任务' }] },
      },
      {
        path: 'schedules',
        name: 'schedules',
        component: () => import('@/views/SchedulesView.vue'),
        meta: { title: '调度', breadcrumb: [{ title: '调度' }] },
      },
      {
        path: 'instances',
        name: 'instances',
        component: () => import('@/views/InstancesView.vue'),
        meta: { title: '执行器', breadcrumb: [{ title: '执行器' }] },
      },
      {
        path: 'executions',
        name: 'executions',
        component: () => import('@/views/ExecutionsView.vue'),
        meta: { title: '执行记录', breadcrumb: [{ title: '执行记录' }] },
      },
      {
        path: 'logs',
        name: 'logs',
        component: () => import('@/views/ErrorLogsView.vue'),
        meta: { title: '执行日志', breadcrumb: [{ title: '执行日志' }] },
      },
      {
        path: 'triggers',
        name: 'triggers',
        component: () => import('@/views/TriggersView.vue'),
        meta: { title: '触发计划', breadcrumb: [{ title: '触发计划' }] },
      },
      {
        path: 'services',
        name: 'services',
        component: () => import('@/views/ServicesView.vue'),
        meta: { title: '服务', breadcrumb: [{ title: '服务' }] },
      },
      {
        path: 'services/:serviceId',
        name: 'service-detail',
        component: () => import('@/views/ServiceDetailView.vue'),
        meta: { title: '服务详情' },
      },
      {
        path: 'services/:serviceId/instances/:instanceId',
        name: 'instance-detail',
        component: () => import('@/views/InstanceDetailView.vue'),
        meta: { title: '执行器详情' },
      },
      {
        path: 'services/:serviceId/jobs/:jobId',
        name: 'job-detail',
        component: () => import('@/views/JobDetailView.vue'),
        meta: { title: '任务详情' },
      },
      {
        path: 'services/:serviceId/jobs/:jobId/executions/:executionId',
        name: 'execution-detail',
        component: () => import('@/views/ExecutionDetailView.vue'),
        meta: { title: '执行详情' },
      },
      {
        path: 'clients',
        name: 'clients',
        component: () => import('@/views/ClientsView.vue'),
        meta: { title: 'API 客户端', breadcrumb: [{ title: 'API 客户端' }] },
      },
      {
        path: 'audits',
        name: 'audits',
        component: () => import('@/views/AuditsView.vue'),
        meta: { title: '审计', breadcrumb: [{ title: '审计' }] },
      },
      {
        path: 'settings',
        name: 'settings',
        component: () => import('@/views/SettingsView.vue'),
        meta: { title: '连接设置', breadcrumb: [{ title: '连接设置' }] },
      },
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

router.beforeEach((to) => {
  const settings = useSettingsStore()
  const isPublic = Boolean(to.meta.public)
  if (!settings.hasCredentials) {
    if (isPublic) return true
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  if (to.name === 'login') {
    const redirect = typeof to.query.redirect === 'string' ? to.query.redirect : '/'
    return redirect.startsWith('/') ? redirect : '/'
  }
  return true
})

router.afterEach((to) => {
  const title = (to.meta.title as string | undefined) || '任务中心'
  document.title = `${title} · 任务中心`
})

export default router
