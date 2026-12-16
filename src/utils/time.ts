/** 浏览器当前 IANA 时区（如 Asia/Shanghai）。 */
export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

/** 按浏览器本地时区格式化，并带短时区名（如 GMT+8）。 */
export function formatTime(value?: string | null, withSeconds = true): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: withSeconds ? '2-digit' : undefined,
    hour12: false,
    timeZoneName: 'short',
  }).format(date)
}

/** 本地时区展示，并附带 IANA 时区名。 */
export function formatTimeTzLabel(value?: string | null): string {
  const text = formatTime(value)
  if (text === '—') return text
  return `${text} (${browserTimeZone()})`
}

export function toRfc3339Utc(date: Date): string {
  return date.toISOString()
}

const DAY_MS = 24 * 60 * 60 * 1000

/** 相对当前时刻的 [from, to]（RFC3339 UTC）。 */
export function rangeAroundNow(pastMs: number, futureMs: number, now = new Date()): [string, string] {
  const start = new Date(now.getTime() - pastMs)
  const end = new Date(now.getTime() + futureMs)
  return [toRfc3339Utc(start), toRfc3339Utc(end)]
}

/** 相对当前时刻往前推 N 天的 [from, to]（RFC3339 UTC）。 */
export function rangeLastDays(days: number, now = new Date()): [string, string] {
  return rangeAroundNow(days * DAY_MS, 0, now)
}

/** 当前时刻起往后 N 天。 */
export function rangeUpcomingDays(days: number, now = new Date()): [string, string] {
  return rangeAroundNow(0, days * DAY_MS, now)
}

/** 过去 pastDays 天到未来 futureDays 天。 */
export function rangeAroundDays(pastDays: number, futureDays: number, now = new Date()): [string, string] {
  return rangeAroundNow(pastDays * DAY_MS, futureDays * DAY_MS, now)
}

/** 相对时间，适合列表扫读；精确时间用 formatTime 放在提示里。 */
export function formatRelative(value?: string | null, now = Date.now()): string {
  if (!value) return '—'
  const time = new Date(value).getTime()
  if (Number.isNaN(time)) return value
  const delta = time - now
  const abs = Math.abs(delta)
  const future = delta > 0
  const sec = Math.round(abs / 1000)
  if (sec < 10) return future ? '即将' : '刚刚'
  const text =
    sec < 60
      ? `${sec} 秒`
      : sec < 3600
        ? `${Math.round(sec / 60)} 分钟`
        : sec < 86400
          ? `${Math.round(sec / 3600)} 小时`
          : `${Math.round(sec / 86400)} 天`
  return future ? `${text}后` : `${text}前`
}
