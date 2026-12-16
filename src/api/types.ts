export interface Envelope<T> {
  code: number
  message: string
  data: T
}

export interface ListResult<T> {
  list: T[]
  total: number
}

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }
export type JsonObject = { [key: string]: JsonValue }

export interface Service {
  id: string
  code: string
  name: string
  description?: string
  directory_id?: string | null
  directory_path?: string
  status: string
  created_at: string
  updated_at: string
}

export interface DirectoryNode {
  id: string
  name: string
  parent_id?: string | null
  service_id?: string | null
  path: string
  created_at: string
  updated_at: string
}

export interface ServiceDetail extends Service {
  job_count: number
  instance_count: number
  online_instance_count?: number
  credential_count: number
  instance_counts?: OverviewInstanceCounts
  unhealthy_instances?: OverviewUnhealthyInstance[]
}

export interface CreateServiceInput {
  code: string
  name: string
  description?: string
  directory_id?: string
}

export interface PatchServiceInput {
  name?: string
  description?: string
  status?: string
  directory_id?: string
}

export interface DeleteServiceResult {
  hard: boolean
  service?: Service
}

export interface ScheduleSummary {
  id: string
  code: string
  name: string
  enabled: boolean
  cron_expression?: string
  timezone?: string
  timeout_seconds?: number
  max_retries?: number
  misfire_policy?: string
  concurrency_policy?: string
  next_fire_at?: string | null
  last_fire_at?: string | null
}

export interface JobView {
  id: string
  service_id: string
  service_code?: string
  service_name?: string
  code: string
  name: string
  description?: string
  directory_id?: string | null
  directory_path?: string
  data_scope?: string
  compensation?: string
  enabled: boolean
  language?: string
  handler?: string
  handler_version?: string
  params_schema?: JsonObject
  schema_hash?: string
  metadata_version: number
  idempotency_mode: string
  idempotency_verified: boolean
  supports_cancel: boolean
  supports_timeout: boolean
  supports_progress: boolean
  supports_state: boolean
  default_timeout_seconds: number
  capabilities?: JsonObject
  status: string
  first_registered_at?: string | null
  last_registered_at?: string | null
  executor_cron_priority?: boolean
  executor_declared_cron?: string | null
  executor_cron_conflict?: boolean
  created_at: string
  updated_at: string
  schedules?: ScheduleSummary[]
  recent_executions?: ExecutionView[]
  last_execution_id?: string | null
  last_execution_status?: string
  last_execution_at?: string | null
}

export interface CreateJobInput {
  code: string
  name: string
  description?: string
  directory_id?: string
  enabled?: boolean
}

export interface PatchJobInput {
  name?: string
  description?: string
  enabled?: boolean
  executor_cron_priority?: boolean
  directory_id?: string
}

export interface DeleteJobResult {
  hard: boolean
  job?: JobView
}

export interface CredentialView {
  id: string
  service_id: string
  name: string
  secret_hint?: string
  hash_algo: string
  status: string
  allowed_job_codes?: string[] | null
  allowed_ips?: string[] | null
  expires_at?: string | null
  last_used_at?: string | null
  last_used_ip?: string
  created_by?: string
  revoked_at?: string | null
  revoked_by?: string
  created_at: string
}

export interface CredentialCreated extends CredentialView {
  secret: string
  token: string
}

export interface CreateCredentialInput {
  name: string
  allowed_job_codes?: string[]
  allowed_ips?: string[]
  expires_at?: string | null
}

export interface PatchCredentialInput {
  name?: string
  allowed_job_codes?: string[]
  clear_allowed_job_codes?: boolean
  allowed_ips?: string[]
  clear_allowed_ips?: boolean
  expires_at?: string | null
  clear_expires_at?: boolean
}

export interface DeleteCredentialResult {
  hard: boolean
  credential?: CredentialView
}

export interface ScheduleCountItem {
  key: string
  count: number
}

export interface ScheduleHourPoint {
  at: string
  end: string
  count: number
}

export interface ScheduleHeatCell {
  date: string
  hour: number
  minute?: number
  count: number
}

export interface ScheduleStatsView {
  total: number
  enabled: number
  disabled: number
  missing_next_fire: number
  next_fire_within_24h: number
  next_fire_buckets?: ScheduleCountItem[]
  upcoming_hours?: ScheduleHourPoint[]
  fire_grain?: 'minute' | 'hour'
  fire_heat_days?: string[]
  fire_heatmap?: ScheduleHeatCell[]
  history_days?: number
  history_grain?: 'minute' | 'hour'
  history_heat_days?: string[]
  history_heatmap?: ScheduleHeatCell[]
}

export interface ScheduleView {
  id: string
  job_id: string
  job_code?: string
  job_name?: string
  service_id?: string
  service_code?: string
  service_name?: string
  code: string
  name: string
  enabled: boolean
  manual_enabled: boolean
  cron_expression?: string
  timezone: string
  default_params?: JsonObject
  timeout_seconds: number
  max_retries: number
  retry_backoff: JsonObject
  concurrency_policy: string
  concurrency_scope: string
  max_concurrency: number
  queue_max: number
  misfire_policy: string
  misfire_threshold_seconds: number
  catch_up_max: number
  dispatch_strategy: string
  next_fire_at?: string | null
  last_fire_at?: string | null
  horizon_at?: string | null
  config_source: string
  version: number
  updated_by?: string
  created_at: string
  updated_at: string
}

export interface CreateScheduleInput {
  code: string
  name: string
  enabled?: boolean
  manual_enabled?: boolean
  cron_expression?: string
  timezone?: string
  default_params?: JsonObject
  timeout_seconds?: number
  max_retries?: number
  retry_backoff?: JsonObject
  concurrency_policy?: string
  concurrency_scope?: string
  max_concurrency?: number
  queue_max?: number
  misfire_policy?: string
  misfire_threshold_seconds?: number
  catch_up_max?: number
  dispatch_strategy?: string
}

export interface PatchScheduleInput {
  version: number
  name?: string
  enabled?: boolean
  manual_enabled?: boolean
  cron_expression?: string
  clear_cron_expression?: boolean
  timezone?: string
  default_params?: JsonObject
  clear_default_params?: boolean
  timeout_seconds?: number
  max_retries?: number
  retry_backoff?: JsonObject
  concurrency_policy?: string
  concurrency_scope?: string
  max_concurrency?: number
  queue_max?: number
  misfire_policy?: string
  misfire_threshold_seconds?: number
  catch_up_max?: number
  dispatch_strategy?: string
}

export interface DeleteScheduleResult {
  hard: boolean
  schedule?: ScheduleView
}

export interface JobStateView {
  id: string
  job_id: string
  key: string
  value: JsonObject
  version: number
  updated_by: string
  updated_by_execution_id?: string
  updated_at: string
}

export interface CreateJobStateInput {
  key: string
  value: JsonObject
}

export interface PatchJobStateInput {
  version: number
  value: JsonObject
}

export interface TriggerExecutionInput {
  params: JsonObject
  idempotency_key?: string
  instance_id?: string
}

export interface TriggerExecutionResult {
  execution_id: string
  status: string
  attempt_id?: string
  instance_id?: string
  message?: string
  idempotent_replay?: boolean
}

export interface CancelExecutionInput {
  reason?: string
}

export interface CancelExecutionResult {
  execution_id: string
  status: string
  attempt_id?: string
  cancel_state?: string
  message?: string
  idempotent?: boolean
}

export interface AttemptView {
  id: string
  attempt_no: number
  instance_id?: string | null
  instance_key?: string
  status: string
  status_reason?: string
  handler_version?: string
  lease_expires_at?: string | null
  dispatched_at?: string | null
  acked_at?: string | null
  started_at?: string | null
  finished_at?: string | null
  progress_percent?: number | null
  progress_message?: string
  progress_updated_at?: string | null
  cancel_state?: string
  result?: unknown
  state_before?: unknown
  state_version?: number
  state_after?: unknown
  error_code?: string
  error_message?: string
  log_info_collected?: number
  log_warn_collected?: number
  log_error_collected?: number
  log_info_dropped?: number
  log_warn_dropped?: number
  log_error_dropped?: number
  log_warn_count?: number
  log_error_count?: number
}

export interface ExecutionView {
  id: string
  service_id: string
  service_code?: string
  service_name?: string
  job_id: string
  job_code: string
  job_name?: string
  trigger_type: string
  triggered_by: string
  params?: unknown
  status: string
  status_reason?: string
  handler_version?: string
  timeout_seconds: number
  max_attempts: number
  attempt_count: number
  current_attempt_no: number
  current_attempt_id?: string | null
  result?: unknown
  result_summary?: string
  error_code?: string
  error_message?: string
  queued_at?: string | null
  started_at?: string | null
  finished_at?: string | null
  created_at: string
  updated_at: string
  attempt?: AttemptView | null
}

export interface ExecutionLogBucket {
  key: string
  debug: number
  info: number
  warn: number
  error: number
}

export interface ExecutionLogStats {
  granularity: 'hour' | 'day' | string
  buckets: ExecutionLogBucket[]
  by_level: Record<string, number>
}

export interface ExecutionLogHit {
  id: number
  execution_id: string
  attempt_id: string
  sequence: number
  level: string
  message: string
  truncated?: boolean
  logged_at: string
  created_at: string
  job_id: string
  job_code?: string
  job_name?: string
  service_id: string
  service_code?: string
  service_name?: string
}

export interface ExecutionLogView {
  id: number
  attempt_id: string
  sequence: number
  level: string
  stream?: string
  message: string
  fields?: unknown
  truncated?: boolean
  logged_at: string
  created_at: string
}

export interface OverviewInstanceCounts {
  REGISTERING: number
  ONLINE: number
  SUSPECT: number
  OFFLINE: number
  DRAINING: number
}

export interface OverviewExecutionToday {
  total: number
  running: number
  success: number
  failed: number
  canceled: number
}

export interface OverviewExecutionDay {
  date: string
  total: number
  success: number
  failed: number
  canceled: number
  running: number
}

export interface ExecutionStatsDay {
  date: string
  total: number
  success: number
  failed: number
  canceled: number
  running: number
}

export interface ExecutionStatsView {
  days: ExecutionStatsDay[]
  by_status: Record<string, number>
  heat_grain?: 'minute' | 'hour'
  heat_days?: string[]
  heatmap?: ScheduleHeatCell[]
}

/** 与任务列表同一筛选口径的聚合。days 只统计时间范围内的执行。 */
export interface JobStatsView {
  by_status: Record<string, number>
  by_last_execution_status: Record<string, number>
  days: ExecutionStatsDay[]
}

export interface TriggerStatsDay {
  date: string
  total: number
  pending: number
  claimed: number
  fired: number
  skipped: number
  cancelled: number
}

export interface TriggerExecutionDay {
  date: string
  total: number
  counts: Record<string, number>
}

export interface TriggerStatsView {
  days: TriggerStatsDay[]
  by_status: Record<string, number>
  execution_days?: TriggerExecutionDay[]
  by_execution_status?: Record<string, number>
  heat_grain?: 'minute' | 'hour'
  heat_days?: string[]
  heatmap?: ScheduleHeatCell[]
}

export interface OverviewUnhealthyInstance {
  id: string
  instance_key: string
  status: string
  last_heartbeat_at?: string | null
  service_id: string
  service_code: string
  service_name: string
}

export interface OverviewUpcomingItem {
  schedule_id: string
  schedule_code: string
  schedule_name: string
  cron_expression?: string
  timezone?: string
  next_fire_at?: string | null
  job_id: string
  job_code: string
  job_name: string
  service_id: string
  service_code: string
  service_name: string
}

export interface OverviewFailedItem {
  execution_id: string
  status: string
  error_code?: string
  error_message?: string
  finished_at?: string | null
  job_id: string
  job_code: string
  job_name: string
  service_id: string
  service_code: string
  service_name: string
}

export interface Overview {
  service_count: number
  job_count: number
  enabled_job_count: number
  instance_counts: OverviewInstanceCounts
  execution_today: OverviewExecutionToday
  execution_days?: OverviewExecutionDay[]
  upcoming: OverviewUpcomingItem[]
  recent_failed: OverviewFailedItem[]
  unhealthy_instances?: OverviewUnhealthyInstance[]
  scheduler?: SchedulerStatus
}

export interface SchedulerLoopStatus {
  phase: string
  detail?: string
  updated_at: string
  last_started_at?: string | null
  last_finished_at?: string | null
  last_result?: string
}

export interface SchedulerStatus {
  enabled: boolean
  node_id: string
  claim: SchedulerLoopStatus
  generate: SchedulerLoopStatus
  queued: SchedulerLoopStatus
}

export interface ScheduleTriggerView {
  id: string
  schedule_id: string
  schedule_code?: string
  schedule_name?: string
  job_id: string
  job_code?: string
  job_name?: string
  service_id?: string
  service_code?: string
  service_name?: string
  fire_at: string
  status: string
  claimed_by?: string
  claimed_at?: string | null
  claim_until?: string | null
  execution_id?: string | null
  execution_status?: string
  skip_reason?: string
  created_at: string
  updated_at: string
}

export interface RegenerateScheduleResult {
  schedule_id: string
  ok: boolean
}

export interface RegenerateAllResult {
  total: number
  succeeded: number
  failed: number
  errors: { schedule_id: string; message: string }[]
}

export interface RegisterIssue {
  kind: 'rejected' | 'warning' | string
  job_code?: string
  code: string
  message?: string
}

export interface InstanceJobView {
  job_id: string
  job_code: string
  job_name?: string
  handler_version: string
  max_concurrency?: number
  declared_cron?: string | null
  declared_timezone: string
  declared_data_scope: string
  declared_compensation: string
  declared_cancellable: boolean | null
  declared_timeout_seconds: number | null
  registered_at: string
}

export interface InstanceView {
  id: string
  service_id: string
  service_code?: string
  service_name?: string
  instance_key: string
  session_id?: string
  session_epoch: number
  environment?: string
  hostname?: string
  ip_address?: string
  reported_ip?: string
  pid?: number | null
  language?: string
  runtime_version?: string
  sdk_version?: string
  protocol_version?: string
  app_version?: string
  git_commit?: string
  build_time?: string | null
  started_at: string
  registered_at: string
  connected_at?: string | null
  disconnected_at?: string | null
  last_heartbeat_at?: string | null
  status: string
  max_concurrency: number
  running_count: number
  gateway_node_id?: string
  metadata?: Record<string, unknown>
  register_issues?: RegisterIssue[]
  created_at: string
  updated_at: string
  jobs?: InstanceJobView[]
}

export const INSTANCE_STATUSES = [
  'REGISTERING',
  'ONLINE',
  'SUSPECT',
  'OFFLINE',
  'DRAINING',
] as const

export interface ClientAllowedJob {
  service_id: string
  /** null = 该服务全部任务；[] = 零任务；非空 = 精确/prefix.* */
  job_codes?: string[] | null
}

export interface ClientView {
  id: string
  name: string
  description?: string
  secret_hint?: string
  hash_algo: string
  status: string
  scopes: string[]
  /** null = 不限制资源范围 */
  allowed_jobs?: ClientAllowedJob[] | null
  created_by?: string
  last_used_at?: string | null
  last_used_ip?: string
  revoked_at?: string | null
  revoked_by?: string
  created_at: string
  updated_at: string
}

export interface ClientCreated extends ClientView {
  secret: string
}

export interface CreateClientInput {
  name: string
  description?: string
  scopes: string[]
  allowed_jobs?: ClientAllowedJob[] | null
}

export interface PatchClientInput {
  name?: string
  description?: string
  status?: string
  scopes?: string[]
  allowed_jobs?: ClientAllowedJob[] | null
  clear_allowed_jobs?: boolean
}

export interface DeleteClientResult {
  hard: boolean
  client?: ClientView
}

export interface OperationAuditView {
  id: number
  client_id: string
  operator_id?: string
  operator_name?: string
  action: string
  permission?: string
  resource_type: string
  resource_id?: string
  request_id?: string
  trace_id?: string
  client_ip?: string
  before_data?: unknown
  after_data?: unknown
  result: string
  error_message?: string
  created_at: string
}

export interface HealthStatus {
  status: string
  /** job-center 构建版本；本地未注入时多为 dev */
  version?: string
}

export interface PageQuery {
  keyword?: string
  page?: number
  limit?: number
  status?: string
  enabled?: string
  service_id?: string
  directory_id?: string
  job_id?: string
  instance_id?: string
  client_id?: string
  operator_id?: string
  action?: string
  resource_type?: string
  resource_id?: string
  result?: string
  created_from?: string
  created_to?: string
  schedule_id?: string
  fire_from?: string
  fire_to?: string
  execution_status?: string
  focus?: string
  fire_slot?: string
  fire_date?: string
  history_days?: string
  hard?: boolean
  after?: number | string
  attempt_id?: string
}

export const CLIENT_SCOPE_OPTIONS = [
  { value: 'job.service.view', label: '服务查看' },
  { value: 'job.service.manage', label: '服务管理' },
  { value: 'job.job.view', label: '任务查看' },
  { value: 'job.job.manage', label: '任务管理' },
  { value: 'job.execution.trigger', label: '手动触发' },
  { value: 'job.execution.cancel', label: '取消执行' },
  { value: 'job.schedule.view', label: '调度查看' },
  { value: 'job.schedule.manage', label: '调度管理' },
  { value: 'job.state.view', label: '游标/状态查看' },
  { value: 'job.state.manage', label: '游标/状态管理' },
  { value: 'job.credential.view', label: '凭据查看' },
  { value: 'job.credential.manage', label: '凭据管理' },
  { value: 'job.instance.view', label: '实例查看' },
  { value: 'job.client.view', label: '客户端查看' },
  { value: 'job.client.manage', label: '客户端管理' },
  { value: 'job.audit.view', label: '审计查看' },
] as const

/** 新建客户端默认 scopes（只读任务 + 触发） */
export const DEFAULT_CLIENT_SCOPES = ['job.job.view', 'job.execution.trigger'] as const

export const CONCURRENCY_POLICIES = ['ALLOW', 'FORBID', 'QUEUE'] as const
export const CONCURRENCY_SCOPES = ['JOB', 'SCHEDULE', 'IDEMPOTENCY_KEY'] as const
export const MISFIRE_POLICIES = ['SKIP', 'FIRE_ONCE', 'CATCH_UP'] as const
export const DISPATCH_STRATEGIES = ['LEAST_LOAD', 'ROUND_ROBIN', 'RANDOM'] as const

export const EXEC_FINAL_STATUSES = [
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'TIMED_OUT',
  'SKIPPED',
] as const
