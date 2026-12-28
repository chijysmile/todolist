import type { Lang } from '@shared/types'

/** 阶段6：轻量中英文切换（无 i18n 框架，词典 + t() 够用） */
type Dict = Record<string, { zh: string; en: string }>

const D: Dict = {
  title: { zh: '待办', en: 'Todos' },
  placeholder: { zh: '新增待办，回车添加', en: 'Add a todo, press Enter' },
  empty: { zh: '今天还没有待办', en: 'Nothing to do today' },
  remaining: { zh: '剩余', en: 'left' },
  noItems: { zh: '还没有事项', en: 'No items yet' },
  hideToTray: { zh: '隐藏到托盘', en: 'Hide to tray' },
  collapse: { zh: '收起为悬浮球', en: 'Collapse to ball' },
  expand: { zh: '点击展开待办', en: 'Click to expand' },
  settings: { zh: '设置', en: 'Settings' },
  back: { zh: '返回', en: 'Back' },
  language: { zh: '语言', en: 'Language' },
  zh: { zh: '中文', en: '中文' },
  en: { zh: 'English', en: 'English' },
  icon: { zh: '悬浮球 / 托盘图标', en: 'Ball / Tray icon' },
  uploadIcon: { zh: '上传图标', en: 'Upload icon' },
  resetIcon: { zh: '恢复默认图标', en: 'Reset icon' },
  bg: { zh: '卡片背景', en: 'Card background' },
  uploadBg: { zh: '上传背景图', en: 'Upload background' },
  resetBg: { zh: '恢复默认透明背景', en: 'Restore default background' },
  bgHint: { zh: '支持透明 PNG；图片会铺满卡片', en: 'PNG with transparency supported; covers the card' },
  due: { zh: '期限', en: 'Due' },
  noDue: { zh: '不限期', en: 'No due' },
  today: { zh: '今天', en: 'Today' },
  selectAll: { zh: '全选', en: 'Select all' },
  unselectAll: { zh: '取消全选', en: 'Clear' },
  selectedCount: { zh: '已选 %d', en: '%d selected' },
  completeSel: { zh: '完成', en: 'Complete' },
  deleteSel: { zh: '删除', en: 'Delete' },
  cancel: { zh: '取消', en: 'Cancel' },
  days: { zh: '天', en: 'd' },
  daysLeft: { zh: '剩余 %d 天', en: '%d d left' },
  overdue: { zh: '已过期', en: 'Overdue' },
  progress: { zh: '完成度', en: 'Progress' },
  idle: { zh: '静默时间', en: 'Idle auto-collapse' },
  idleHint: {
    zh: '卡片展开且无操作达到该时长后，自动收回为悬浮球',
    en: 'Collapse to ball after the card sits idle this long'
  },
  idle1m: { zh: '1 分钟', en: '1 min' },
  idle3m: { zh: '3 分钟', en: '3 min' },
  idle5m: { zh: '5 分钟', en: '5 min' },
  idle30m: { zh: '半小时', en: '30 min' },
  idle1h: { zh: '1 小时', en: '1 h' },
  idleNever: { zh: '永久', en: 'Never' },
  themeAuto: { zh: '跟随系统', en: 'System' },
  themeLight: { zh: '浅色', en: 'Light' },
  themeDark: { zh: '深色', en: 'Dark' },
  themeHint: { zh: '点击切换主题', en: 'Click to switch theme' },
  markDone: { zh: '标记为完成', en: 'Mark as done' },
  markUndone: { zh: '标记为未完成', en: 'Mark as not done' },
  deleteItem: { zh: '删除该待办', en: 'Delete this todo' },
  onTop: { zh: '始终置顶', en: 'Always on top' },
  offTop: { zh: '取消置顶', en: 'Unpin' },
  resizeHint: { zh: '贴住窗口边缘拖动可调整大小', en: 'Drag window edge to resize' },
  // 阶段11
  editHint: { zh: '双击编辑', en: 'Double-click to edit' },
  prio: { zh: '优先级', en: 'Priority' },
  prioHigh: { zh: '高', en: 'High' },
  prioMed: { zh: '中', en: 'Medium' },
  prioLow: { zh: '低', en: 'Low' },
  prioNone: { zh: '无', en: 'None' },
  completed: { zh: '已完成', en: 'Completed' },
  clearDone: { zh: '清除', en: 'Clear' },
  allDone: { zh: '全部完成了 🎉', en: 'All done 🎉' },
  notify: { zh: '到期提醒', en: 'Due reminders' },
  notifyOn: { zh: '开启', en: 'On' },
  notifyOff: { zh: '关闭', en: 'Off' },
  notifyHint: {
    zh: '到期当天或过期时发系统通知；点通知可唤出卡片',
    en: 'System notification when a todo is due today or overdue; click it to show the card'
  }
}

/** 取字符串；带占位的由调用方自己拼 */
export function t(lang: Lang, key: keyof typeof D): string {
  const row = D[key]
  return row ? row[lang] : String(key)
}

export function themeLabel(lang: Lang, theme: 'auto' | 'light' | 'dark'): string {
  return t(lang, theme === 'auto' ? 'themeAuto' : theme === 'light' ? 'themeLight' : 'themeDark')
}
