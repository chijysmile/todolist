import { app, nativeImage } from 'electron'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import type { Settings } from '../shared/types'

/** 阶段6：设置 + 用户图片（悬浮球/托盘图标、卡片背景图），目录与 todos 同在 %APPDATA%\TodoWidget */

const dir = (): string => join(app.getPath('appData'), 'TodoWidget')
const settingsFile = (): string => join(dir(), 'settings.json')

/** 用户可覆盖的图片文件（原子写：先写 tmp 再 rename） */
export const USER_ICON_FILE = (): string => join(dir(), 'icon.png')
export const USER_BG_FILE = (): string => join(dir(), 'bg.png')

export const defaultSettings = (): Settings => ({
  lang: 'zh',
  icon: 'default',
  bg: 'default',
  idleCollapse: 0,
  notify: true
})

/** 阶段8：静默时间白名单（ms），脏值一律回落 0（永久） */
const IDLE_CHOICES = new Set([0, 60_000, 180_000, 300_000, 1_800_000, 3_600_000])

/** 读取设置；不存在/损坏返回默认值 */
export function loadSettings(): Settings {
  try {
    if (!existsSync(settingsFile())) return defaultSettings()
    const data: unknown = JSON.parse(readFileSync(settingsFile(), 'utf-8'))
    const d = defaultSettings()
    const s = (data ?? {}) as Partial<Settings>
    const idle = typeof s.idleCollapse === 'number' ? s.idleCollapse : d.idleCollapse
    return {
      lang: s.lang === 'en' ? 'en' : 'zh',
      icon: s.icon === 'custom' ? 'custom' : 'default',
      bg: s.bg === 'custom' ? 'custom' : 'default',
      idleCollapse: IDLE_CHOICES.has(idle) ? idle : 0,
      // 阶段11：到期提醒，缺省开
      notify: typeof s.notify === 'boolean' ? s.notify : true
    }
  } catch {
    return defaultSettings()
  }
}

/** 原子保存设置 */
export function saveSettings(s: Settings): void {
  mkdirSync(dir(), { recursive: true })
  const tmp = join(dir(), 'settings.json.tmp')
  writeFileSync(tmp, JSON.stringify(s, null, 2), 'utf-8')
  renameSync(tmp, settingsFile())
}

/** 内置图标路径：dev 用项目 build/，prod 用 electron-builder extraResources 拷入的 resources/ */
export function defaultIconPath(): string {
  const p = process.env['ELECTRON_RENDERER_URL']
    ? join(__dirname, '../../build/icon.ico')
    : join(process.resourcesPath, 'icon.ico')
  return existsSync(p) ? p : ''
}

/**
 * 取"当前生效的悬浮球图标"PNG（base64，不含 data: 前缀）：
 * custom → 用户上传的 icon.png；default → 内置 ico（与托盘一致）。
 * 统一缩到 64x64，避免 ico 里 16px 档被放大发虚。
 */
export function iconPngBase64(): string | null {
  try {
    const settings = loadSettings()
    const src =
      settings.icon === 'custom' && existsSync(USER_ICON_FILE())
        ? USER_ICON_FILE()
        : defaultIconPath()
    if (!src) return null
    let img = nativeImage.createFromPath(src)
    if (img.isEmpty()) return null
    const r = img.resize({ width: 64, height: 64, quality: 'best' })
    return r.toPNG().toString('base64')
  } catch {
    return null
  }
}

/** 用户保存自定义图标：渲染端传文件 Buffer → 写 icon.png（原子写） */
export function saveUserIcon(buf: Buffer): void {
  mkdirSync(dir(), { recursive: true })
  const tmp = join(dir(), 'icon.png.tmp')
  writeFileSync(tmp, buf)
  renameSync(tmp, USER_ICON_FILE())
}

/** 恢复默认图标：删掉用户图，回落到内置 ico */
export function resetUserIcon(): void {
  try {
    if (existsSync(USER_ICON_FILE())) unlinkSync(USER_ICON_FILE())
  } catch {
    /* 删不掉也不影响：设置位回到 default 即可 */
  }
}

/** 取卡片背景图 base64（custom 且文件在才返回，否则 null） */
export function bgPngBase64(): string | null {
  try {
    const settings = loadSettings()
    if (settings.bg !== 'custom' || !existsSync(USER_BG_FILE())) return null
    return readFileSync(USER_BG_FILE()).toString('base64')
  } catch {
    return null
  }
}

export function saveUserBg(buf: Buffer): void {
  mkdirSync(dir(), { recursive: true })
  const tmp = join(dir(), 'bg.png.tmp')
  writeFileSync(tmp, buf)
  renameSync(tmp, USER_BG_FILE())
}

export function resetUserBg(): void {
  try {
    if (existsSync(USER_BG_FILE())) unlinkSync(USER_BG_FILE())
  } catch {
    /* 同上 */
  }
}

/** 备用：某些场景需要把当前图标文件拷出来（未使用，保留接口） */
export function copyIconOut(dest: string): void {
  const src = loadSettings().icon === 'custom' ? USER_ICON_FILE() : defaultIconPath()
  if (src) copyFileSync(src, dest)
}
