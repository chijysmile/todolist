import { useEffect, useRef, useState } from 'react'
import type { Lang, Priority, Settings, Todo, WinState } from '@shared/types'
import { t, themeLabel } from './i18n'

type Theme = WinState['theme']
type View = 'card' | 'settings' | 'ball'

/** 阶段9：热区缩放时与主进程一致的窗口尺寸范围（卡片形态） */
const MIN_W = 280
const MIN_H = 320
const MAX_W = 480
const MAX_H = 640

/** 主题三态循环：auto（跟随系统）→ light → dark → auto */
const nextTheme: Record<Theme, Theme> = { auto: 'light', light: 'dark', dark: 'auto' }
const themeGlyph: Record<Theme, string> = { auto: 'A', light: '☀', dark: '☾' }

/** 阶段10：期限下拉值 → 到期时间戳（undefined = 不限期）
 *  'today' → 今天 23:59:59.999；'1'..'31' → N 天后此刻 */
function dueAtFromSel(v: string): number | undefined {
  if (v === 'today') {
    const d = new Date()
    d.setHours(23, 59, 59, 999)
    return d.getTime()
  }
  const n = Number(v)
  return n > 0 ? Date.now() + n * 86_400_000 : undefined
}

/** 阶段11：优先级排序权重（高→中→低→无） */
const prioRank = (p?: Priority): number => (p === 'high' ? 0 : p === 'medium' ? 1 : p === 'low' ? 2 : 3)
/** 阶段11：点击旗帜循环：高 → 中 → 低 → 无 → 高 */
const nextPrio: Record<string, Priority | undefined> = {
  high: 'medium',
  medium: 'low',
  low: undefined,
  none: 'high'
}
const prioLabelKey: Record<string, string> = { high: 'prioHigh', medium: 'prioMed', low: 'prioLow' }

/**
 * 阶段6：三视图
 * - card：待办卡片（主视图）
 * - settings：设置中心（语言 / 图标 / 背景）
 * - ball：收起形态的悬浮球（窗口被主进程切到 64x64）
 */
export default function App() {
  const [todos, setTodos] = useState<Todo[]>([])
  const [loaded, setLoaded] = useState(false)
  const [text, setText] = useState('')
  const [onTop, setOnTop] = useState(false)
  const [theme, setTheme] = useState<Theme>('auto')
  const [view, setView] = useState<View>('card')
  /** 阶段7：新待办的期限；阶段10：'0'=不限期，'today'=今天，'1'..'31'=N 天后 */
  const [dueSel, setDueSel] = useState('0')
  /** 阶段10：全选模式 + 已选 id 集合（批量完成 / 批量删除） */
  const [selMode, setSelMode] = useState(false)
  const [sel, setSel] = useState<Set<string>>(new Set())
  /** 阶段11：已完成折叠区开关（默认收起） */
  const [showDone, setShowDone] = useState(false)
  /** 阶段11：刚勾完、还在"下沉"动画中的 id（勾选后先划线 420ms 再落进已完成区） */
  const [recentDone, setRecentDone] = useState<Set<string>>(new Set())
  /** 阶段11：双击编辑中的待办 id + 草稿文本 */
  const [editId, setEditId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  /** 阶段7：分钟级时钟，让"剩余 N 天"跨天后自动刷新 */
  const [now, setNow] = useState(() => Date.now())

  // 阶段6：设置中心状态
  const [lang, setLang] = useState<Lang>('zh')
  const [settings, setSettings] = useState<Settings>({
    lang: 'zh',
    icon: 'default',
    bg: 'default',
    idleCollapse: 0,
    notify: true
  })
  const [iconB64, setIconB64] = useState<string | null>(null)
  const [bgB64, setBgB64] = useState<string | null>(null)

  const inputRef = useRef<HTMLInputElement>(null)

  // 阶段7：每 60s 刷一次时钟（天粒度足够，开销可忽略）
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(id)
  }, [])

  /** 应用主题到 <html>：auto 时移除 data-theme，让媒体查询接管 */
  const applyTheme = (th: Theme): void => {
    setTheme(th)
    const el = document.documentElement
    if (th === 'auto') el.removeAttribute('data-theme')
    else el.setAttribute('data-theme', th)
  }

  // 启动时读取本地待办
  useEffect(() => {
    window.api.todo
      .load()
      .then(setTodos)
      .catch(() => setTodos([]))
      .finally(() => setLoaded(true))
  }, [])

  // 列表任何变化后整表落盘（加载完成之前不保存）
  useEffect(() => {
    if (loaded) void window.api.todo.save(todos)
  }, [todos, loaded])

  // 首帧读窗口状态（置顶/主题/球形态），并订阅主进程的主题推送
  useEffect(() => {
    window.api.window
      .getState()
      .then((s) => {
        setOnTop(s.alwaysOnTop)
        applyTheme(s.theme)
        // 上次停在球形态 → 直接进球视图（主进程已把窗口切到 64x64）
        if (s.ballMode) setView('ball')
      })
      .catch(() => undefined)
    const off = window.api.window.onThemeChange((th) => applyTheme(th))
    return off
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 阶段6：读设置（语言）+ 当前图标/背景图
  useEffect(() => {
    window.api.settings
      .get()
      .then((s) => {
        setSettings(s)
        setLang(s.lang)
      })
      .catch(() => undefined)
    void window.api.assets.iconPng().then(setIconB64)
    void window.api.assets.bgPng().then(setBgB64)
  }, [])

  /** 输入框回车：去空白后新增一条（带可选期限），焦点留在输入框 */
  const addTodo = (): void => {
    const tt = text.trim()
    if (!tt) return
    setTodos((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        text: tt,
        done: false,
        createdAt: Date.now(),
        // 阶段7/10：选了期限才记 dueAt（今天 → 今晚 23:59:59.999；N 天 → N 天后）
        dueAt: dueAtFromSel(dueSel)
      }
    ])
    setText('')
    inputRef.current?.focus()
  }

  /** 阶段7：剩余时间标签（无期限返回 null）；阶段10：当天到期显示"今天" */
  const dueTag = (td: Todo): { cls: string; label: string } | null => {
    if (td.dueAt == null) return null
    if (td.dueAt < now) return { cls: 'due-tag overdue', label: t(lang, 'overdue') }
    const d = new Date(td.dueAt)
    const n = new Date(now)
    // 到期日就是今天（"今天"选项 / N 天恰好落到当天）
    if (d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()) {
      return { cls: 'due-tag', label: t(lang, 'today') }
    }
    const days = Math.ceil((td.dueAt - now) / 86_400_000)
    return { cls: 'due-tag', label: t(lang, 'daysLeft').replace('%d', String(days)) }
  }

  const toggleTodo = (id: string): void => {
    const target = todos.find((td) => td.id === id)
    if (!target) return
    if (!target.done) {
      // 阶段11：勾选后先留在原处打勾划线（420ms 下沉动画），再落进"已完成"折叠区
      setRecentDone((s) => new Set(s).add(id))
      window.setTimeout(() => {
        setRecentDone((s) => {
          if (!s.has(id)) return s
          const n = new Set(s)
          n.delete(id)
          return n
        })
      }, 420)
    }
    setTodos((prev) =>
      prev.map((td) =>
        td.id === id
          ? { ...td, done: !td.done, completedAt: !td.done ? Date.now() : undefined }
          : td
      )
    )
  }

  const removeTodo = (id: string): void => {
    setTodos((prev) => prev.filter((td) => td.id !== id))
  }

  // ---------- 阶段11：优先级 / 双击编辑 / 清除已完成 ----------
  /** 点旗帜循环优先级：高 → 中 → 低 → 无 */
  const cyclePriority = (id: string): void => {
    setTodos((prev) =>
      prev.map((td) =>
        td.id === id ? { ...td, priority: nextPrio[td.priority ?? 'none'] } : td
      )
    )
  }
  const startEdit = (td: Todo): void => {
    setEditId(td.id)
    setEditText(td.text)
  }
  const commitEdit = (): void => {
    if (editId == null) return
    const v = editText.trim()
    if (v) setTodos((prev) => prev.map((td) => (td.id === editId ? { ...td, text: v } : td)))
    setEditId(null)
  }
  const cancelEdit = (): void => setEditId(null)
  /** 清除全部已完成（含正在下沉的） */
  const clearDone = (): void => {
    setTodos((prev) => prev.filter((td) => !td.done))
    setRecentDone(new Set())
    setShowDone(false)
  }

  // ---------- 阶段10：全选 / 批量完成 / 批量删除 ----------
  const toggleSel = (id: string): void => {
    setSel((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  /** 点"全选"：进入选择模式并默认全选 */
  const enterSelMode = (): void => {
    setSel(new Set(todos.map((td) => td.id)))
    setSelMode(true)
  }
  const exitSelMode = (): void => {
    setSelMode(false)
    setSel(new Set())
  }
  /** 选择模式内：全选 ⇄ 清空 */
  const toggleAllSel = (): void => {
    setSel((prev) =>
      prev.size === todos.length ? new Set<string>() : new Set(todos.map((td) => td.id))
    )
  }
  /** 批量完成：选中的未完成项 → 完成（已完成的不动） */
  const completeSelected = (): void => {
    setTodos((prev) =>
      prev.map((td) =>
        sel.has(td.id) && !td.done ? { ...td, done: true, completedAt: Date.now() } : td
      )
    )
    exitSelMode()
  }
  /** 批量删除：删掉所有选中的项 */
  const deleteSelected = (): void => {
    setTodos((prev) => prev.filter((td) => !sel.has(td.id)))
    exitSelMode()
  }

  const toggleTop = (): void => {
    const next = !onTop
    setOnTop(next)
    void window.api.window.setAlwaysOnTop(next)
  }

  const cycleTheme = (): void => {
    const next = nextTheme[theme]
    applyTheme(next)
    void window.api.window.setTheme(next)
  }

  // ---------- 阶段6：悬浮球 ----------
  /** 收起：切球视图 + 主进程把窗口切成 64x64 */
  const collapseToBall = (): void => {
    setView('ball')
    void window.api.window.collapseBall()
  }
  /** 展开：切回卡片 + 恢复卡片 bounds */
  const expandBall = (): void => {
    setView('card')
    void window.api.window.expandBall()
  }

  // ---------- 阶段8：静默时间（展开且无操作 → 自动收回悬浮球） ----------
  /** 最近一次用户操作时间（任何鼠标/键盘/滚轮事件都算"有操作"） */
  const lastActivity = useRef(Date.now())
  useEffect(() => {
    const bump = (): void => {
      lastActivity.current = Date.now()
    }
    const evs: (keyof WindowEventMap)[] = ['mousemove', 'mousedown', 'keydown', 'wheel', 'click']
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }))
    return () => evs.forEach((e) => window.removeEventListener(e, bump))
  }, [])

  // 每秒检查一次：卡片展开 && 设置了静默时长 && 空闲超时 → 自动收起
  useEffect(() => {
    const id = setInterval(() => {
      const ms = settings.idleCollapse
      if (ms > 0 && view !== 'ball' && Date.now() - lastActivity.current >= ms) {
        setView('ball')
        void window.api.window.collapseBall()
      }
    }, 1000)
    return () => clearInterval(id)
  }, [settings.idleCollapse, view])

  // ---------- 阶段6：设置中心 ----------
  const switchLang = (l: Lang): void => {
    setLang(l)
    void window.api.settings.set({ lang: l }).then(setSettings)
  }

  /** 阶段8：切换静默时间（ms，0 = 永久不自动收起） */
  const switchIdle = (ms: number): void => {
    void window.api.settings.set({ idleCollapse: ms }).then(setSettings)
  }

  /** 阶段11：到期提醒开关 */
  const switchNotify = (v: boolean): void => {
    void window.api.settings.set({ notify: v }).then(setSettings)
  }

  const onUploadIcon = async (file: File | undefined): Promise<void> => {
    if (!file) return
    const buf = await file.arrayBuffer()
    setSettings(await window.api.assets.saveIcon(buf))
    setIconB64(await window.api.assets.iconPng())
  }
  const onResetIcon = async (): Promise<void> => {
    setSettings(await window.api.assets.resetIcon())
    setIconB64(await window.api.assets.iconPng())
  }
  const onUploadBg = async (file: File | undefined): Promise<void> => {
    if (!file) return
    const buf = await file.arrayBuffer()
    setSettings(await window.api.assets.saveBg(buf))
    setBgB64(await window.api.assets.bgPng())
  }
  const onResetBg = async (): Promise<void> => {
    setSettings(await window.api.assets.resetBg())
    setBgB64(null)
  }

  const remaining = todos.filter((td) => !td.done).length

  // ---------- 阶段11：未完成列表（高→中→低→无，同级按创建时间）+ 已完成列表 + 折叠状态 ----------
  // 刚勾完的 420ms 内（recentDone）留在原列表里演"下沉"动画，之后才归入已完成区
  const activeTodos = todos
    .filter((td) => !td.done || recentDone.has(td.id))
    .sort((a, b) => prioRank(a.priority) - prioRank(b.priority) || a.createdAt - b.createdAt)
  const doneTodos = todos
    .filter((td) => td.done && !recentDone.has(td.id))
    .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
  // 全选模式下强制展开已完成区，保证"全选"看得见选得到
  const doneOpen = showDone || selMode

  // ---------- 球视图（窗口 64x64，球占满整窗） ----------
  const ballRef = useRef<HTMLDivElement | null>(null)
  const ballDrag = useRef<{ cx: number; cy: number; wx: number; wy: number; moved: boolean } | null>(
    null
  )

  const startBallDrag = (e: React.MouseEvent): void => {
    // 记录抓点：client 坐标 + 窗口屏幕位置（screenX/Y 是 DIP，与 setPosition 一致）
    ballDrag.current = {
      cx: e.clientX,
      cy: e.clientY,
      wx: window.screenX,
      wy: window.screenY,
      moved: false
    }
    const onMove = (ev: MouseEvent): void => {
      const d = ballDrag.current
      if (!d) return
      const dx = ev.clientX - d.cx
      const dy = ev.clientY - d.cy
      if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true
      // 窗口跟随公式：W_new = W_now + (cursor_client - grab_client)
      // （窗口移动后 client 坐标会反向补偿，screenX 实时变化保证收敛）
      window.api.window.ballMove(window.screenX + dx, window.screenY + dy)
    }
    const onUp = (): void => {
      const d = ballDrag.current
      ballDrag.current = null
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      if (d && !d.moved) expandBall() // 未移动 = 点击 → 展开
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  // ---------- 阶段9：边缘热区缩放 ----------
  /** 进入窗口边界热区按下后开始拖拽缩放。dir 取 'n'|'s'|'e'|'w'|'nw'|'ne'|'sw'|'se'。
   *  用绝对屏幕坐标（screenX/Y）算增量 → 不受窗口自身移动影响；每帧直接 setBounds。 */
  const startResize = (dir: string) => (e: React.MouseEvent): void => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const sx = e.screenX
    const sy = e.screenY
    void window.api.window.getBounds().then((b) => {
      if (!b) return
      const onMove = (ev: MouseEvent): void => {
        // 鼠标已松开（抬手发生在 promise 返回之前）→ 直接卸载监听，避免卡死
        if ((ev.buttons & 1) === 0) {
          cleanup()
          return
        }
        const dx = ev.screenX - sx
        const dy = ev.screenY - sy
        let x = b.x
        let y = b.y
        let w = b.width
        let h = b.height
        if (dir.includes('e')) w = b.width + dx
        if (dir.includes('w')) {
          w = b.width - dx
          x = b.x + dx
        }
        if (dir.includes('s')) h = b.height + dy
        if (dir.includes('n')) {
          h = b.height - dy
          y = b.y + dy
        }
        // 夹到与主进程一致的范围；拖到极限后贴边停住，另一侧边不动
        if (w < MIN_W) {
          if (dir.includes('w')) x = b.x + b.width - MIN_W
          w = MIN_W
        } else if (w > MAX_W) {
          if (dir.includes('w')) x = b.x + b.width - MAX_W
          w = MAX_W
        }
        if (h < MIN_H) {
          if (dir.includes('n')) y = b.y + b.height - MIN_H
          h = MIN_H
        } else if (h > MAX_H) {
          if (dir.includes('n')) y = b.y + b.height - MAX_H
          h = MAX_H
        }
        window.api.window.setBounds({
          x: Math.round(x),
          y: Math.round(y),
          width: Math.round(w),
          height: Math.round(h)
        })
      }
      function cleanup(): void {
        window.removeEventListener('mousemove', onMove)
        window.removeEventListener('mouseup', cleanup)
      }
      window.addEventListener('mousemove', onMove)
      window.addEventListener('mouseup', cleanup)
    })
  }

  if (view === 'ball') {
    return (
      <div
        ref={ballRef}
        className="ball"
        title={t(lang, 'expand')}
        onMouseDown={startBallDrag}
      >
        {iconB64 ? (
          <img src={`data:image/png;base64,${iconB64}`} alt="" draggable={false} />
        ) : (
          <span className="ball-fallback">✓</span>
        )}
      </div>
    )
  }

  /** 阶段11：渲染一条待办（未完成区/已完成区共用）
   *  - 普通：双击文字进入编辑；hover 出现旗帜（优先级）与删除
   *  - 选择模式：整行点击切换选中，check 显示选中态，隐藏旗帜/删除 */
  const renderTodo = (td: Todo) => {
    const isSel = sel.has(td.id)
    const checked = selMode ? isSel : td.done
    const editing = editId === td.id
    return (
      <li
        key={td.id}
        className={`todo-item${td.done ? ' done' : ''}${selMode ? ' sel-mode' : ''}${selMode && isSel ? ' selected' : ''}`}
        onClick={selMode ? () => toggleSel(td.id) : undefined}
      >
        <button
          className="check"
          role="checkbox"
          aria-checked={checked}
          title={selMode ? t(lang, 'selectAll') : t(lang, td.done ? 'markUndone' : 'markDone')}
          onClick={(e) => {
            if (selMode) {
              e.stopPropagation()
              toggleSel(td.id)
            } else {
              toggleTodo(td.id)
            }
          }}
        >
          {checked && (
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
              <path
                d="M2 6.5L4.8 9L10 3"
                stroke="#fff"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </button>
        {td.priority && (
          <span
            className={`prio-bar ${td.priority}`}
            title={`${t(lang, 'prio')}: ${t(lang, prioLabelKey[td.priority])}`}
          />
        )}
        {editing ? (
          <input
            className="todo-edit"
            value={editText}
            autoFocus
            onChange={(e) => setEditText(e.target.value)}
            onFocus={(e) => e.target.select()}
            onBlur={commitEdit}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitEdit()
              else if (e.key === 'Escape') cancelEdit()
            }}
          />
        ) : (
          <span
            className="todo-text"
            title={selMode ? undefined : t(lang, 'editHint')}
            onDoubleClick={selMode ? undefined : () => startEdit(td)}
          >
            {td.text}
          </span>
        )}
        {(() => {
          const tag = dueTag(td)
          return tag ? <span className={tag.cls}>{tag.label}</span> : null
        })()}
        {!selMode && (
          <button
            className="icon-btn prio-btn"
            title={`${t(lang, 'prio')}: ${t(lang, td.priority ? prioLabelKey[td.priority] : 'prioNone')}`}
            aria-label={t(lang, 'prio')}
            onClick={() => cyclePriority(td.id)}
          >
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
              <path d="M2.6 1.6v8.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              <path
                d="M2.6 2.3h6.6L7.3 4.4l1.9 2.1H2.6z"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}
        {!selMode && (
          <button
            className="icon-btn del-btn"
            title={t(lang, 'deleteItem')}
            aria-label={t(lang, 'deleteItem')}
            onClick={() => removeTodo(td.id)}
          >
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
              <path
                d="M1 1l10 10M11 1L1 11"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
      </li>
    )
  }

  const bgImg = bgB64 ? `url("data:image/png;base64,${bgB64}")` : ''

  return (
    <>
    <div
      className={`card${bgB64 ? ' has-bg' : ''}`}
      // 自定义背景：CSS 变量传入，配主题 scrim 保证文字可读
      style={bgB64 ? ({ '--bg-img': bgImg } as React.CSSProperties) : undefined}
    >
      <header className="card-header">
        {view === 'settings' ? (
          <>
            <button
              className="icon-btn back-btn"
              title={t(lang, 'back')}
              aria-label={t(lang, 'back')}
              onClick={() => setView('card')}
            >
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                <path
                  d="M8 1.5L3.5 6L8 10.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <div className="title">{t(lang, 'settings')}</div>
          </>
        ) : (
          <div className="title">{t(lang, 'title')}</div>
        )}
        <div className="header-actions">
          {view === 'card' && (
            <button
              className="icon-btn gear-btn"
              title={t(lang, 'settings')}
              aria-label={t(lang, 'settings')}
              onClick={() => setView('settings')}
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                <path
                  d="M8 5.2A2.8 2.8 0 108 10.8 2.8 2.8 0 008 5.2z"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
                <path
                  d="M13.3 8c0-.4-.03-.8-.1-1.18l1.1-.86-1-1.73-1.34.54a5.9 5.9 0 00-1.02-.72L10.6 2.5h-2l.4 1.55c-.38.18-.73.42-1.03.72l-1.33-.54-1 1.73 1.1.86a5.6 5.6 0 000 2.36l-1.1.86 1 1.73 1.33-.54c.3.3.65.54 1.03.72l.4 1.55h2l.4-1.55c.38-.18.73-.42 1.02-.72l1.34.54 1-1.73-1.1-.86c.07-.4.1-.78.1-1.18z"
                  stroke="currentColor"
                  strokeWidth="1"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          )}
          <button
            className="icon-btn theme-btn"
            title={`${t(lang, 'themeHint')}: ${themeLabel(lang, theme)}`}
            aria-label={t(lang, 'themeHint')}
            onClick={cycleTheme}
          >
            <span className="glyph">{themeGlyph[theme]}</span>
          </button>
          <button
            className={`icon-btn pin-btn${onTop ? ' on' : ''}`}
            title={onTop ? t(lang, 'offTop') : t(lang, 'onTop')}
            aria-label={t(lang, 'onTop')}
            onClick={toggleTop}
          >
            <span className="pin-dot" />
          </button>
          <button
            className="icon-btn close-btn"
            title={t(lang, 'hideToTray')}
            aria-label={t(lang, 'hideToTray')}
            onClick={() => window.api.window.close()}
          >
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
              <path
                d="M1 1l10 10M11 1L1 11"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      </header>

      {view === 'settings' ? (
        <main className="card-body settings-body">
          {/* 语言 */}
          <section className="set-section">
            <div className="set-label">{t(lang, 'language')}</div>
            <div className="set-row">
              <button
                className={`set-opt${lang === 'zh' ? ' on' : ''}`}
                onClick={() => switchLang('zh')}
              >
                {t(lang, 'zh')}
              </button>
              <button
                className={`set-opt${lang === 'en' ? ' on' : ''}`}
                onClick={() => switchLang('en')}
              >
                {t(lang, 'en')}
              </button>
            </div>
          </section>

          {/* 图标（悬浮球 + 托盘共用） */}
          <section className="set-section">
            <div className="set-label">{t(lang, 'icon')}</div>
            <div className="set-row">
              <div className="set-thumb">
                {iconB64 ? (
                  <img
                    src={`data:image/png;base64,${iconB64}`}
                    alt=""
                    draggable={false}
                  />
                ) : (
                  <span className="ball-fallback">✓</span>
                )}
              </div>
              <label className="set-btn">
                {t(lang, 'uploadIcon')}
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => void onUploadIcon(e.target.files?.[0])}
                />
              </label>
              {settings.icon === 'custom' && (
                <button className="set-btn danger" onClick={() => void onResetIcon()}>
                  {t(lang, 'resetIcon')}
                </button>
              )}
            </div>
          </section>

          {/* 背景 */}
          <section className="set-section">
            <div className="set-label">{t(lang, 'bg')}</div>
            <div className="set-row">
              <label className="set-btn">
                {t(lang, 'uploadBg')}
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => void onUploadBg(e.target.files?.[0])}
                />
              </label>
              {settings.bg === 'custom' && (
                <button className="set-btn danger" onClick={() => void onResetBg()}>
                  {t(lang, 'resetBg')}
                </button>
              )}
            </div>
            <div className="set-hint">{t(lang, 'bgHint')}</div>
          </section>

          {/* 阶段11：到期提醒开关 */}
          <section className="set-section">
            <div className="set-label">{t(lang, 'notify')}</div>
            <div className="set-row">
              <button
                className={`set-opt${settings.notify ? ' on' : ''}`}
                onClick={() => switchNotify(true)}
              >
                {t(lang, 'notifyOn')}
              </button>
              <button
                className={`set-opt${!settings.notify ? ' on' : ''}`}
                onClick={() => switchNotify(false)}
              >
                {t(lang, 'notifyOff')}
              </button>
            </div>
            <div className="set-hint">{t(lang, 'notifyHint')}</div>
          </section>

          {/* 阶段8：静默时间（展开且无操作 → 自动收回悬浮球） */}
          <section className="set-section">
            <div className="set-label">{t(lang, 'idle')}</div>
            <div className="set-row">
              {(
                [
                  ['idle1m', 60_000],
                  ['idle3m', 180_000],
                  ['idle5m', 300_000],
                  ['idle30m', 1_800_000],
                  ['idle1h', 3_600_000],
                  ['idleNever', 0]
                ] as [string, number][]
              ).map(([k, v]) => (
                <button
                  key={k}
                  className={`set-opt${settings.idleCollapse === v ? ' on' : ''}`}
                  onClick={() => switchIdle(v)}
                >
                  {t(lang, k)}
                </button>
              ))}
            </div>
            <div className="set-hint">{t(lang, 'idleHint')}</div>
          </section>
        </main>
      ) : (
        <>
          {/* 输入行：Enter 新增；期限下拉 0=不限期 1-31 天（阶段7） */}
          <div className="todo-input-row">
            <input
              ref={inputRef}
              className="todo-input"
              value={text}
              placeholder={t(lang, 'placeholder')}
              aria-label={t(lang, 'placeholder')}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addTodo()
              }}
            />
            <select
              className="due-select"
              value={dueSel}
              title={t(lang, 'due')}
              aria-label={t(lang, 'due')}
              onChange={(e) => setDueSel(e.target.value)}
            >
              <option value="0">{t(lang, 'noDue')}</option>
              <option value="today">{t(lang, 'today')}</option>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {d} {t(lang, 'days')}
                </option>
              ))}
            </select>
          </div>

          {/* 阶段8：iOS 液态玻璃进度条（完成度） */}
          {todos.length > 0 && (
            <div
              className="progress"
              title={`${t(lang, 'progress')}: ${todos.length - remaining}/${todos.length}`}
            >
              <div
                className="progress-fill"
                style={{
                  width: `${Math.round(((todos.length - remaining) / todos.length) * 100)}%`
                }}
              />
            </div>
          )}

          <main className="card-body">
            {todos.length === 0 ? (
              <div className="empty">{t(lang, 'empty')}</div>
            ) : (
              <>
                {activeTodos.length === 0 ? (
                  <div className="empty">{t(lang, 'allDone')}</div>
                ) : (
                  <ul className="todo-list">{activeTodos.map(renderTodo)}</ul>
                )}
                {/* 阶段11：已完成折叠区（默认收起；全选模式强制展开） */}
                {doneTodos.length > 0 && (
                  <div className="done-section">
                    <div className="done-head">
                      <button
                        className="done-toggle"
                        onClick={() => {
                          if (!selMode) setShowDone((v) => !v)
                        }}
                      >
                        <span className="chev">{doneOpen ? '▾' : '▸'}</span>
                        {t(lang, 'completed')} ({doneTodos.length})
                      </button>
                      {doneOpen && (
                        <button className="mini-btn danger" onClick={clearDone}>
                          {t(lang, 'clearDone')}
                        </button>
                      )}
                    </div>
                    {doneOpen && <ul className="todo-list">{doneTodos.map(renderTodo)}</ul>}
                  </div>
                )}
              </>
            )}
          </main>
        </>
      )}

      <footer className="card-footer">
        {selMode && view === 'card' ? (
          /* 阶段10：选择模式操作条 */
          <>
            <span className="count">
              {t(lang, 'selectedCount').replace('%d', `${sel.size}/${todos.length}`)}
            </span>
            <div className="batch-bar">
              <button className="mini-btn" onClick={toggleAllSel}>
                {t(lang, sel.size === todos.length ? 'unselectAll' : 'selectAll')}
              </button>
              <button
                className="mini-btn primary"
                disabled={sel.size === 0}
                onClick={completeSelected}
              >
                {t(lang, 'completeSel')}
              </button>
              <button
                className="mini-btn danger"
                disabled={sel.size === 0}
                onClick={deleteSelected}
              >
                {t(lang, 'deleteSel')}
              </button>
              <button className="mini-btn" onClick={exitSelMode}>
                {t(lang, 'cancel')}
              </button>
            </div>
          </>
        ) : (
          <>
            <span className="count">
              {todos.length === 0
                ? t(lang, 'noItems')
                : `${t(lang, 'remaining')} ${remaining}`}
            </span>
            <div className="batch-bar">
              {/* 阶段10：全选入口 */}
              {view === 'card' && todos.length > 0 && (
                <button className="mini-btn" onClick={enterSelMode}>
                  {t(lang, 'selectAll')}
                </button>
              )}
              {/* 阶段6：右下角收起按钮 → 悬浮球 */}
              <button
                className="icon-btn collapse-btn"
                title={t(lang, 'collapse')}
                aria-label={t(lang, 'collapse')}
                onClick={collapseToBall}
              >
                <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                  <circle cx="6" cy="6" r="5" stroke="currentColor" strokeWidth="1.2" />
                  <path
                    d="M3.5 6h5"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
          </>
        )}
      </footer>

      {/* 右下角视觉手柄。阶段9 起真正缩放由边缘热区驱动，手柄仅作视觉提示 */}
      <div className="resize-handle" title={t(lang, 'resizeHint')} />
    </div>

    {/* 阶段9：边缘热区层——鼠标进入窗口边界 ~17px 范围（四边 + 四角）即可拖拽缩放 */}
    <div className="rz-layer" aria-hidden="true">
      {(['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'] as const).map((d) => (
        <div key={d} className={`rz rz-${d}`} onMouseDown={startResize(d)} />
      ))}
    </div>
    </>
  )
}
