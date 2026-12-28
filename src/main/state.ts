import { app, screen } from 'electron'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import type { WinState } from '../shared/types'

/** 窗口状态文件：%APPDATA%\TodoWidget\window-state.json（原子写，同 todos） */
const dir = (): string => join(app.getPath('appData'), 'TodoWidget')
const stateFile = (): string => join(dir(), 'window-state.json')

/** 默认窗口状态：主屏右上角，320x420，不置顶，跟随系统主题（screen 须 ready 后调用） */
export function defaultWinState(): WinState {
  const wa = screen.getPrimaryDisplay().workArea
  return {
    x: wa.x + wa.width - 320 - 24,
    y: wa.y + 24,
    width: 320,
    height: 420,
    alwaysOnTop: false,
    theme: 'auto',
    ballMode: false
  }
}

/** 读取窗口状态；不存在或损坏返回默认值 */
export function loadWinState(): WinState {
  try {
    if (!existsSync(stateFile())) return defaultWinState()
    const data: unknown = JSON.parse(readFileSync(stateFile(), 'utf-8'))
    if (!data || typeof data !== 'object') return defaultWinState()
    const d = defaultWinState()
    const s = data as Partial<WinState>
    // 逐字段形状校验，缺什么补什么
    return {
      x: typeof s.x === 'number' ? s.x : d.x,
      y: typeof s.y === 'number' ? s.y : d.y,
      width: typeof s.width === 'number' ? s.width : d.width,
      height: typeof s.height === 'number' ? s.height : d.height,
      alwaysOnTop: typeof s.alwaysOnTop === 'boolean' ? s.alwaysOnTop : d.alwaysOnTop,
      theme: s.theme === 'light' || s.theme === 'dark' ? s.theme : d.theme,
      ballMode: s.ballMode === true,
      ballX: typeof s.ballX === 'number' ? s.ballX : undefined,
      ballY: typeof s.ballY === 'number' ? s.ballY : undefined
    }
  } catch {
    return defaultWinState()
  }
}

/** 原子保存窗口状态 */
export function saveWinState(state: WinState): void {
  mkdirSync(dir(), { recursive: true })
  const tmp = join(dir(), 'window-state.json.tmp')
  writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf-8')
  renameSync(tmp, stateFile())
}
