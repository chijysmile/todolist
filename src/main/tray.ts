import { Menu, Tray, nativeImage } from 'electron'
import type { BrowserWindow } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Lang } from '../shared/types'

/** 托盘图标来源：dev 用项目 build/ 目录，prod 用 electron-builder extraResources 拷入的 resources/ */
export function trayIconPath(): string {
  const p = process.env['ELECTRON_RENDERER_URL']
    ? join(__dirname, '../../build/icon.ico')
    : join(process.resourcesPath, 'icon.ico')
  // 图标文件缺失时退化为空图，托盘功能不受影响
  return existsSync(p) ? p : ''
}

/** 托盘句柄：支持后续换图标（自定义/恢复默认）与换菜单语言 */
export interface TrayHandle {
  tray: Tray
  /** 传 ico/png 绝对路径；null 回落内置图标 */
  setIcon(src: string | null): void
  setMenu(lang: Lang): void
}

/** 按语言生成右键菜单 */
function buildMenu(getWin: () => BrowserWindow | null, doQuit: () => void, lang: Lang) {
  const toggleWin = (): void => {
    const w = getWin()
    if (!w) return
    if (w.isVisible()) w.hide()
    else {
      w.show()
      w.focus()
    }
  }
  const zh = lang === 'zh'
  return Menu.buildFromTemplate([
    { label: zh ? '显示/隐藏' : 'Show/Hide', click: toggleWin },
    { type: 'separator' as const },
    { label: zh ? '退出' : 'Exit', click: doQuit }
  ])
}

/**
 * 创建系统托盘；返回句柄支持后续换图标/换菜单语言
 * （阶段6：设置中心切换自定义图标时重设 image，语言变化时重建菜单）
 */
export function createTray(
  getWin: () => BrowserWindow | null,
  doQuit: () => void,
  initialLang: Lang = 'zh'
): TrayHandle {
  const image = trayIconPath()
    ? nativeImage.createFromPath(trayIconPath())
    : nativeImage.createEmpty()
  const tray = new Tray(image)
  tray.setToolTip(initialLang === 'zh' ? '待办小组件' : 'Todo Widget')
  tray.setContextMenu(buildMenu(getWin, doQuit, initialLang))
  // Windows 托盘单击即 toggle（不弹默认菜单）
  tray.on('click', (): void => {
    const w = getWin()
    if (!w) return
    if (w.isVisible()) w.hide()
    else {
      w.show()
      w.focus()
    }
  })

  return {
    tray,
    /** 换图标：传 ico/png 绝对路径，null 回落内置图标 */
    setIcon(src: string | null): void {
      this.tray.setImage(
        src && existsSync(src)
          ? nativeImage.createFromPath(src)
          : trayIconPath()
            ? nativeImage.createFromPath(trayIconPath())
            : nativeImage.createEmpty()
      )
    },
    setMenu(lang: Lang): void {
      this.tray.setToolTip(lang === 'zh' ? '待办小组件' : 'Todo Widget')
      this.tray.setContextMenu(buildMenu(getWin, doQuit, lang))
    }
  }
}
