/// <reference types="vite/client" />

import type { Settings, Todo, WinState } from '@shared/types'

type Theme = WinState['theme']

/**
 * 与 preload 实际暴露的 API 保持一致（TS 侧声明）
 * 注意：本文件有顶层 import，是模块文件，所以全局 Window 增强必须写在 declare global 里
 */
declare global {
  interface Window {
    api: {
      window: {
        close(): void
        setAlwaysOnTop(v: boolean): Promise<boolean>
        setTheme(t: Theme): Promise<Theme>
        getState(): Promise<WinState>
        onThemeChange(cb: (t: Theme) => void): () => void
        // 阶段6：悬浮球
        collapseBall(): Promise<void>
        expandBall(): Promise<void>
        ballMove(x: number, y: number): void
        // 阶段9：边缘热区缩放
        getBounds(): Promise<{ x: number; y: number; width: number; height: number } | null>
        setBounds(b: { x: number; y: number; width: number; height: number }): void
      }
      todo: {
        load(): Promise<Todo[]>
        save(list: Todo[]): Promise<void>
      }
      // 阶段6：设置中心
      settings: {
        get(): Promise<Settings>
        set(patch: Partial<Settings>): Promise<Settings>
      }
      assets: {
        iconPng(): Promise<string | null>
        saveIcon(buf: ArrayBuffer): Promise<Settings>
        resetIcon(): Promise<Settings>
        bgPng(): Promise<string | null>
        saveBg(buf: ArrayBuffer): Promise<Settings>
        resetBg(): Promise<Settings>
      }
    }
  }
}

export {}
