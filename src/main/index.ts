import { app, BrowserWindow, ipcMain, nativeTheme, screen } from 'electron'
import { join } from 'node:path'
import type { Settings, Todo, WinState } from '../shared/types'
import { loadTodos, saveTodos } from './store'
import { createTray } from './tray'
import { loadWinState, saveWinState } from './state'
import { checkDueReminders } from './reminders'
import {
  USER_ICON_FILE,
  bgPngBase64,
  defaultIconPath,
  iconPngBase64,
  loadSettings,
  resetUserBg,
  resetUserIcon,
  saveSettings,
  saveUserBg,
  saveUserIcon
} from './settings'

// ================= 阶段1-6：无边框可拖动 + 待办持久化 + 托盘 + 窗口状态记忆 + 悬浮球/设置中心 =================

let win: BrowserWindow | null = null
/** 只有托盘"退出"才置 true，其余一切 close 都拦截成隐藏 */
let quitting = false
/** 当前是否处于悬浮球形态（决定 move/resize 事件落盘到 ballX/ballY 还是卡片 x/y/w/h） */
let ballMode = false
/** 悬浮球窗口边长 */
const BALL = 64

/** 阶段8修复：让 Chromium 原生控件（<select> 下拉弹层、滚动条等）跟随应用主题。
 *  只靠 CSS color-scheme 不够——Windows 上 select 弹层由 nativeTheme 决定明暗，
 *  深色模式下会出现白底浅字看不清 → 这里把 themeSource 同步给 nativeTheme */
function applyNativeTheme(theme: WinState['theme']): void {
  nativeTheme.themeSource = theme === 'auto' ? 'system' : theme
}

/** 阶段11：把窗口叫到前台（点击到期通知 / 快捷唤出用） */
function focusWin(): void {
  if (!win || win.isDestroyed()) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

/** 把恢复出的状态夹到当前显示器工作区内，避免换屏/换分辨率后窗口跑到屏外 */
function clampStateToWorkArea(state: WinState): WinState {
  const wa = screen.getPrimaryDisplay().workArea
  const w = Math.min(Math.max(state.width, 280), Math.min(480, wa.width - 16))
  const h = Math.min(Math.max(state.height, 320), Math.min(640, wa.height - 16))
  return {
    ...state,
    width: w,
    height: h,
    x: Math.min(Math.max(state.x, wa.x + 8), wa.x + wa.width - w - 8),
    y: Math.min(Math.max(state.y, wa.y + 8), wa.y + wa.height - h - 8)
  }
}

/** 把窗口 bounds 防抖写回磁盘（move/resize 事件很密集，直接写会刷爆磁盘） */
let saveTimer: NodeJS.Timeout | null = null
function scheduleSaveState(): void {
  if (!win) return
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    if (!win || win.isDestroyed()) return
    const b = win.getBounds()
    // 球形态只记球位置，绝不动卡片的 x/y/width/height（否则卡片尺寸会被 64x64 污染）
    if (ballMode) {
      saveWinState({ ...loadWinState(), ballMode: true, ballX: b.x, ballY: b.y })
    } else {
      saveWinState({ ...loadWinState(), x: b.x, y: b.y, width: b.width, height: b.height })
    }
  }, 400)
}

/** 悬浮球拖拽落盘（渲染端 mousemove 高频调用，单独 300ms 节流） */
let ballSaveTimer: NodeJS.Timeout | null = null
function scheduleSaveBall(x: number, y: number): void {
  if (ballSaveTimer) clearTimeout(ballSaveTimer)
  ballSaveTimer = setTimeout(() => {
    saveWinState({ ...loadWinState(), ballMode: true, ballX: x, ballY: y })
  }, 300)
}

/** 切到球形态：窗口 64x64 挪到球位置（没存过就放在卡片中心） */
function enterBallMode(): void {
  if (!win) return
  ballMode = true
  win.setMinimumSize(BALL, BALL)
  win.setMaximumSize(BALL, BALL)
  const s = loadWinState()
  const bx = s.ballX ?? Math.round(s.x + s.width / 2 - BALL / 2)
  const by = s.ballY ?? Math.round(s.y + s.height / 2 - BALL / 2)
  win.setPosition(bx, by)
  saveWinState({ ...s, ballMode: true, ballX: bx, ballY: by })
}

/** 切回卡片形态：恢复上次卡片的尺寸与位置 */
function exitBallMode(): void {
  if (!win) return
  ballMode = false
  win.setMinimumSize(280, 320)
  win.setMaximumSize(480, 640)
  const s = clampStateToWorkArea({ ...loadWinState(), ballMode: false })
  win.setBounds({ x: s.x, y: s.y, width: s.width, height: s.height })
  saveWinState(s)
}

/** 创建无边框透明小组件窗口（阶段4：恢复记忆的位置/尺寸/置顶/主题；阶段6：恢复球形态） */
function createWindow(): void {
  const state = clampStateToWorkArea(loadWinState())
  ballMode = state.ballMode // 启动即恢复球形态

  win = new BrowserWindow({
    // 球形态：64x64 落在球位置；卡片形态：恢复记忆 bounds
    width: ballMode ? BALL : state.width,
    height: ballMode ? BALL : state.height,
    minWidth: ballMode ? BALL : 280,
    minHeight: ballMode ? BALL : 320,
    maxWidth: ballMode ? BALL : 480,
    maxHeight: ballMode ? BALL : 640,
    x: ballMode ? (state.ballX ?? state.x) : state.x,
    y: ballMode ? (state.ballY ?? state.y) : state.y,
    frame: false, // 无边框
    transparent: true, // 透明窗口：圆角/阴影全部由渲染端 CSS 绘制
    resizable: true,
    hasShadow: false, // 系统阴影与 transparent 互斥，阴影用 box-shadow 模拟
    skipTaskbar: true, // 桌面悬浮工具窗口，不占任务栏
    show: false,
    alwaysOnTop: state.alwaysOnTop,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  // 关闭按钮 = 隐藏（进程常驻）；只有托盘"退出"把 quitting 置位后才放行
  win.on('close', (e) => {
    if (!quitting) {
      e.preventDefault()
      win?.hide()
    }
  })
  // 拖动 / 缩放手柄都触发 bounds 变化 → 防抖落盘（球/卡片分开记录）
  win.on('move', scheduleSaveState)
  win.on('resize', scheduleSaveState)

  // ---------- 渲染端 IPC：窗口 ----------
  ipcMain.on('window:close', () => win?.close())

  // ---------- 渲染端 IPC：待办 ----------
  ipcMain.handle('todo:load', (): Todo[] => loadTodos())
  ipcMain.handle('todo:save', (_event, list: Todo[]): void => {
    saveTodos(list)
    // 阶段11：待办变了（新增/改期限/勾完）立刻扫一遍到期提醒，不用等下一个轮询周期
    checkDueReminders(focusWin)
  })

  // ---------- 渲染端 IPC：阶段4（置顶 / 主题 / 状态） ----------
  ipcMain.handle('win:setAlwaysOnTop', (_e, v: boolean): boolean => {
    if (!win) return false
    win.setAlwaysOnTop(v)
    saveWinState({ ...loadWinState(), alwaysOnTop: v })
    return v
  })
  ipcMain.handle('win:setTheme', (_e, theme: WinState['theme']): WinState['theme'] => {
    saveWinState({ ...loadWinState(), theme })
    applyNativeTheme(theme)
    win?.webContents.send('state:theme', theme)
    return theme
  })
  // 缩放：resizable:true 下 Windows 无边框窗口自带贴边/贴角原生缩放，
  // 渲染端右下角手柄是视觉提示；升级更新的 Electron 后可换 win.startResize()
  ipcMain.handle('win:getState', (): WinState => loadWinState())

  // ---------- 阶段9：边缘热区缩放（渲染端自绘 8 方向热区，拖拽中连续 setBounds） ----------
  // 卡片尺寸范围（与 createWindow / exitBallMode 的 min/max 保持一致）
  ipcMain.handle('win:getBounds', (): { x: number; y: number; width: number; height: number } | null => {
    if (!win || win.isDestroyed()) return null
    return win.getBounds()
  })
  ipcMain.on('win:setBounds', (_e, b: { x: number; y: number; width: number; height: number }) => {
    if (!win || win.isDestroyed() || ballMode) return
    // 渲染端已按范围夹紧，这里只做防御性校验（非数值直接丢弃）
    if (!b || ![b.x, b.y, b.width, b.height].every((n) => typeof n === 'number' && Number.isFinite(n))) return
    const width = Math.min(480, Math.max(280, Math.round(b.width)))
    const height = Math.min(640, Math.max(320, Math.round(b.height)))
    win.setBounds({ x: Math.round(b.x), y: Math.round(b.y), width, height })
  })

  // ---------- 渲染端 IPC：阶段6 悬浮球 ----------
  // 收起：卡片 → 64x64 悬浮球（渲染端切到 ball 视图）
  ipcMain.handle('win:collapseBall', (): void => {
    enterBallMode()
  })
  // 展开：悬浮球 → 卡片
  ipcMain.handle('win:expandBall', (): void => {
    exitBallMode()
  })
  // 球拖拽：渲染端算好绝对坐标传过来（高频，落盘走节流）
  ipcMain.on('win:ballMove', (_e, x: number, y: number) => {
    if (!win || !ballMode) return
    win.setPosition(x, y)
    scheduleSaveBall(x, y)
  })

  // ---------- 渲染端 IPC：阶段6 设置 / 用户图片 ----------
  ipcMain.handle('settings:get', (): Settings => loadSettings())

  // 设置变更（目前只有语言；改完同步托盘菜单语言）
  ipcMain.handle('settings:set', (_e, patch: Partial<Settings>): Settings => {
    const next = { ...loadSettings(), ...patch }
    saveSettings(next)
    trayRef?.setMenu(next.lang)
    return next
  })

  // 悬浮球/托盘图标：取当前生效图标的 PNG（base64，渲染端拼 data URL）
  ipcMain.handle('assets:iconPng', (): string | null => iconPngBase64())

  // 上传自定义图标（icon.png 同供悬浮球与托盘）
  ipcMain.handle('assets:saveIcon', (_e, buf: ArrayBuffer): Settings => {
    saveUserIcon(Buffer.from(new Uint8Array(buf)))
    const next = { ...loadSettings(), icon: 'custom' as const }
    saveSettings(next)
    trayRef?.setIcon(USER_ICON_FILE())
    return next
  })
  // 恢复默认图标
  ipcMain.handle('assets:resetIcon', (): Settings => {
    resetUserIcon()
    const next = { ...loadSettings(), icon: 'default' as const }
    saveSettings(next)
    trayRef?.setIcon(defaultIconPath() || null)
    return next
  })

  // 卡片背景图
  ipcMain.handle('assets:bgPng', (): string | null => bgPngBase64())
  ipcMain.handle('assets:saveBg', (_e, buf: Uint8Array): Settings => {
    saveUserBg(Buffer.from(buf))
    const next = { ...loadSettings(), bg: 'custom' as const }
    saveSettings(next)
    return next
  })
  ipcMain.handle('assets:resetBg', (): Settings => {
    resetUserBg()
    const next = { ...loadSettings(), bg: 'default' as const }
    saveSettings(next)
    return next
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL']) // 开发：Vite dev server
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html')) // 生产
  }

  // --silent：启动即驻留托盘，不显示窗口
  const silent = process.argv.includes('--silent')
  win.once('ready-to-show', () => {
    if (!silent) win?.show()
  })
  win.on('closed', () => (win = null))

  // 首次读取当前主题（供渲染端初始化）
  win.webContents.once('did-finish-load', () => {
    win?.webContents.send('state:theme', loadWinState().theme)
  })

  // 托盘：按当前设置语言建菜单，图标按设置（自定义/内置）
  trayRef = createTray(
    () => win,
    () => {
      quitting = true
      app.quit()
    },
    loadSettings().lang
  )
  if (loadSettings().icon === 'custom') trayRef.setIcon(USER_ICON_FILE())
}

/** 托盘句柄（createWindow 内赋值；设置变更时换图标/菜单） */
let trayRef: import('./tray').TrayHandle | null = null

// 单实例锁：双击第二个 exe 时聚焦现有窗口，不重复启动
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', (_event, argv: string[]) => {
    if (win) {
      // 第二次启动没带 --silent 就把窗口呼出来，方便"双击找不到入口"的用户
      if (!argv.includes('--silent')) {
        if (!win.isVisible()) win.show()
        win.focus()
      }
    }
  })

  app.whenReady().then(() => {
    // 阶段8修复：启动时先把保存的主题同步给原生控件（深色下拉弹层不再白底浅字）
    applyNativeTheme(loadWinState().theme)
    createWindow()
    // 阶段11：到期提醒——启动先查一次，之后每 30s 轮询
    checkDueReminders(focusWin)
    setInterval(() => checkDueReminders(focusWin), 30_000)
  })

  // 保险兜底：若某天 close 真的全部放行（quitting 状态异常），Windows 上也退出
  app.on('window-all-closed', () => {
    if (process.platform !== 'win32') app.quit()
  })
}
