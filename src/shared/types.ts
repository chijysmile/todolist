/** 跨进程共享类型（main / preload / renderer） */

/** 阶段11：优先级（undefined = 普通/无） */
export type Priority = 'high' | 'medium' | 'low'

/** 一条待办事项 */
export interface Todo {
  id: string
  text: string
  done: boolean
  createdAt: number
  completedAt?: number
  /** 阶段7：到期时刻（ms 时间戳）；添加时选"剩余 N 天"(1-31) 换算而来 */
  dueAt?: number
  /** 阶段11：优先级（高/中/低）；未设置 = undefined */
  priority?: Priority
}

/** 界面语言 */
export type Lang = 'zh' | 'en'

/** 用户设置（阶段6：设置中心，落盘到 settings.json） */
export interface Settings {
  /** 界面语言 */
  lang: Lang
  /** custom = 用户上传 icon.png（悬浮球+托盘同用）；default = 内置图标 */
  icon: 'default' | 'custom'
  /** custom = 用户上传 bg.png 做卡片背景；default = 默认半透明背景 */
  bg: 'default' | 'custom'
  /**
   * 阶段8：静默时间（ms）。卡片展开且无操作达到该时长后自动收回为悬浮球；
   * 0 = 永久（从不自动收回）。可选值：60_000 / 180_000 / 300_000 / 1_800_000 / 3_600_000 / 0
   */
  idleCollapse: number
  /** 阶段11：到期提醒开关（到期当天或过期时发系统通知） */
  notify: boolean
}

/** 窗口状态（阶段4 落盘到 window-state.json；阶段6 增加悬浮球） */
export interface WinState {
  x: number
  y: number
  width: number
  height: number
  alwaysOnTop: boolean
  /** auto = 跟随系统明暗；light/dark = 手动固定（阶段4 手动切换用） */
  theme: 'auto' | 'light' | 'dark'
  /** 阶段6：当前是否处于收起悬浮球状态（重启恢复） */
  ballMode: boolean
  /** 阶段6：悬浮球位置（card 模式下为空） */
  ballX?: number
  ballY?: number
}
