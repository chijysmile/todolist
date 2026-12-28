import { app } from 'electron'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import type { Todo } from '../shared/types'

/** 数据目录：%APPDATA%\TodoWidget（规格指定，不用 Electron 默认 userData） */
const dir = (): string => join(app.getPath('appData'), 'TodoWidget')
const todosFile = (): string => join(dir(), 'todos.json')

/** 读取待办；文件不存在返回空列表；损坏则备份坏文件并重置，绝不崩启动 */
export function loadTodos(): Todo[] {
  try {
    if (!existsSync(todosFile())) return []
    const data: unknown = JSON.parse(readFileSync(todosFile(), 'utf-8'))
    if (!Array.isArray(data)) return []
    // 逐条做形状校验，坏条目直接丢弃
    return data.filter(
      (t): t is Todo =>
        !!t &&
        typeof t === 'object' &&
        typeof (t as Todo).id === 'string' &&
        typeof (t as Todo).text === 'string' &&
        typeof (t as Todo).done === 'boolean'
    )
  } catch (err) {
    console.error('[store] todos.json 读取失败，已备份坏文件', err)
    try {
      renameSync(todosFile(), join(dir(), 'todos.corrupt.json'))
    } catch {
      /* 备份失败也不影响重置 */
    }
    return []
  }
}

/** 原子写：先写 .tmp 再 rename，断电不会留下半个文件 */
export function saveTodos(list: Todo[]): void {
  mkdirSync(dir(), { recursive: true })
  const tmp = join(dir(), 'todos.json.tmp')
  writeFileSync(tmp, JSON.stringify(list, null, 2), 'utf-8')
  renameSync(tmp, todosFile())
}
