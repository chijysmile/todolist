import { contextBridge, ipcRenderer } from 'electron'
import type { Settings, Todo, WinState } from '../shared/types'

type Theme = WinState['theme']

/**
 * 暴露给渲染端的最小安全 API（contextIsolation 开启，不直传 ipcRenderer）
 */
const api = {
  window: {
    /** 点关闭按钮：隐藏窗口而非退出进程 */
    close: (): void => {
      ipcRenderer.send('window:close')
    },
    /** 置顶开关 */
    setAlwaysOnTop: (v: boolean): Promise<boolean> =>
      ipcRenderer.invoke('win:setAlwaysOnTop', v),
    /** 手动主题：'light' | 'dark' | 'auto'（auto = 跟随系统） */
    setTheme: (t: Theme): Promise<Theme> => ipcRenderer.invoke('win:setTheme', t),
    /** 首帧读当前窗口状态（置顶/主题/球形态） */
    getState: (): Promise<WinState> => ipcRenderer.invoke('win:getState'),
    /** 主进程推送主题变化，返回取消函数 */
    onThemeChange: (cb: (t: Theme) => void): (() => void) => {
      const listener = (_e: unknown, t: Theme): void => cb(t)
      ipcRenderer.on('state:theme', listener)
      return () => {
        ipcRenderer.removeListener('state:theme', listener)
      }
    },
    // ---------- 阶段6：悬浮球 ----------
    /** 收起卡片为悬浮球（窗口 64x64，渲染端切 ball 视图） */
    collapseBall: (): Promise<void> => ipcRenderer.invoke('win:collapseBall'),
    /** 悬浮球展开回卡片 */
    expandBall: (): Promise<void> => ipcRenderer.invoke('win:expandBall'),
    /** 拖拽球：绝对坐标（高频事件，主进程内部节流落盘） */
    ballMove: (x: number, y: number): void => {
      ipcRenderer.send('win:ballMove', x, y)
    },
    // ---------- 阶段9：边缘热区缩放 ----------
    /** 当前窗口 bounds（屏幕 DIP 坐标；渲染端拖拽缩放起点用） */
    getBounds: (): Promise<{ x: number; y: number; width: number; height: number } | null> =>
      ipcRenderer.invoke('win:getBounds'),
    /** 拖拽缩放中连续设置 bounds */
    setBounds: (b: { x: number; y: number; width: number; height: number }): void => {
      ipcRenderer.send('win:setBounds', b)
    }
  },
  todo: {
    /** 启动时读取本地待办 */
    load: (): Promise<Todo[]> => ipcRenderer.invoke('todo:load'),
    /** 每次列表变化后整表落盘（MVP 不做细粒度增量同步） */
    save: (list: Todo[]): Promise<void> => ipcRenderer.invoke('todo:save', list)
  },
  // ---------- 阶段6：设置中心 ----------
  settings: {
    get: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
    /** 局部更新（目前用于语言切换） */
    set: (patch: Partial<Settings>): Promise<Settings> => ipcRenderer.invoke('settings:set', patch)
  },
  assets: {
    /** 当前生效的悬浮球/托盘图标 PNG（base64，不含 data: 前缀；null = 取不到） */
    iconPng: (): Promise<string | null> => ipcRenderer.invoke('assets:iconPng'),
    /** 上传自定义图标（同供悬浮球与托盘） */
    saveIcon: (buf: ArrayBuffer): Promise<Settings> => ipcRenderer.invoke('assets:saveIcon', buf),
    /** 恢复默认图标 */
    resetIcon: (): Promise<Settings> => ipcRenderer.invoke('assets:resetIcon'),
    /** 当前卡片背景图 PNG（base64；null = 默认透明背景） */
    bgPng: (): Promise<string | null> => ipcRenderer.invoke('assets:bgPng'),
    /** 上传自定义背景（支持透明 PNG；JPG 也行，主进程原样存盘） */
    saveBg: (buf: ArrayBuffer): Promise<Settings> => ipcRenderer.invoke('assets:saveBg', buf),
    /** 恢复默认透明背景 */
    resetBg: (): Promise<Settings> => ipcRenderer.invoke('assets:resetBg')
  }
}

contextBridge.exposeInMainWorld('api', api)

export type RendererApi = typeof api
