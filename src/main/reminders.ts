import { app, Notification } from 'electron'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadSettings } from './settings'
import { loadTodos } from './store'

/**
 * 阶段11：到期提醒
 * 主进程每 30s（以及每次待办落盘后）扫一遍：
 * - 未完成且有 dueAt，到期日是今天 → 通知"今天到期"（每条每天一次）
 * - 已过期 → 通知"已过期"（每条只一次）
 * 已通知记录落盘 notified.json，重启不重复弹。
 */

const dir = (): string => join(app.getPath('appData'), 'TodoWidget')
const notifiedFile = (): string => join(dir(), 'notified.json')

/** 已通知 key 集合：`${id}|${dueAt}|${tag}`，tag = 当天日期 或 'overdue' */
let notified: Set<string> | null = null

function loadNotified(): Set<string> {
  if (notified) return notified
  notified = new Set()
  try {
    if (existsSync(notifiedFile())) {
      const arr: unknown = JSON.parse(readFileSync(notifiedFile(), 'utf-8'))
      if (Array.isArray(arr)) {
        for (const x of arr) if (typeof x === 'string') notified.add(x)
      }
    }
  } catch {
    /* 坏文件当空处理 */
  }
  return notified
}

function saveNotified(): void {
  try {
    mkdirSync(dir(), { recursive: true })
    const tmp = join(dir(), 'notified.json.tmp')
    // 只保留最近 500 条，防止无限膨胀
    const arr = [...loadNotified()].slice(-500)
    writeFileSync(tmp, JSON.stringify(arr), 'utf-8')
    renameSync(tmp, notifiedFile())
  } catch {
    /* 写失败不影响提醒 */
  }
}

function dayKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

function texts(lang: 'zh' | 'en', overdue: boolean, text: string): { title: string; body: string } {
  if (lang === 'en') {
    return {
      title: overdue ? 'Todo overdue' : 'Todo due today',
      body: overdue ? `Overdue: ${text}` : `Due today: ${text}`
    }
  }
  return {
    title: overdue ? '待办已过期' : '待办今天到期',
    body: overdue ? `已过期：${text}` : `今天到期：${text}`
  }
}

/** 扫描并弹系统通知；focus = 点击通知时唤出窗口的回调 */
export function checkDueReminders(focus: () => void): void {
  try {
    if (!Notification.isSupported()) return
    const st = loadSettings()
    if (!st.notify) return
    const seen = loadNotified()
    const now = Date.now()
    const today = dayKey(now)
    let changed = false

    for (const td of loadTodos()) {
      if (td.done || td.dueAt == null) continue
      const overdue = td.dueAt < now
      const isToday = dayKey(td.dueAt) === today
      if (!overdue && !isToday) continue
      const kToday = `${td.id}|${td.dueAt}|${today}`
      const kOver = `${td.id}|${td.dueAt}|overdue`
      // 今天已提醒过（今天到期 or 已过期）就不重复
      if (seen.has(kToday) || seen.has(kOver)) continue
      seen.add(overdue ? kOver : kToday)
      changed = true

      const { title, body } = texts(st.lang, overdue, td.text)
      const n = new Notification({ title, body })
      n.on('click', focus)
      n.show()
    }
    if (changed) saveNotified()
  } catch (err) {
    console.error('[reminders] 检查失败', err)
  }
}
