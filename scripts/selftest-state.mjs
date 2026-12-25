/**
 * state.ts 写队列合并的回归自测（B-obs3；纯 Node 子进程 + 假 HOME，不碰真实 state.json）。
 *
 * 旧实现用一个全局 dirty 位并在 I/O 前清掉：A、B 同拍入队，A 写失败时 dirty 已是 false，
 * B 的任务直接成功返回，但 B 的状态从未落盘。本自测在子进程里制造同形失败：
 * 先把 state.json.tmp 建成目录让 A 的原子写失败；A 拒绝的同一轮移除障碍，验证 B 的
 * writeState Promise 只在 B 的状态真正写进 state.json 后才 resolve。
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'

const scriptPath = fileURLToPath(import.meta.url)
const root = dirname(dirname(scriptPath))

if (process.argv[2] === '--child') {
  const chunkName = process.argv[3]
  if (!chunkName || !/^state-[A-Za-z0-9_-]+\.mjs$/.test(chunkName)) throw new Error('missing state chunk name')
  const mod = await import(pathToFileURL(join(root, 'lib', chunkName)).href)
  // 打包器对 chunk 导出用短别名，按命名空间对象里的 writeState 方法定位稳定入口。
  const ns = Object.values(mod).find((v) => v && typeof v === 'object' && typeof v.writeState === 'function')
  if (!ns) throw new Error('state namespace not found in built chunk')
  const dir = ns.STATE_DIR
  mkdirSync(dir, { recursive: true })
  const blocker = join(dir, 'state.json.tmp')
  mkdirSync(blocker) // writeFile(state.json.tmp) → EISDIR/EPERM
  const stateA = { config: { autoManage: true } }
  const stateB = { config: { autoManage: false } }
  const pA = ns.writeState(stateA)
  const pB = ns.writeState(stateB)
  let aRejected = false
  const aHandled = pA.catch((error) => {
    aRejected = true
    rmSync(blocker, { recursive: true, force: true })
    return error
  })
  let bRejected = null
  const bHandled = pB.then(
    () => null,
    (error) => {
      bRejected = error
      return error
    },
  )
  await Promise.all([aHandled, bHandled])
  if (!aRejected) throw new Error('expected first writeState to reject on blocked tmp path')
  if (bRejected) throw new Error('expected queued second writeState to succeed after retry, got: ' + (bRejected?.message ?? bRejected))
  const file = join(dir, 'state.json')
  if (!existsSync(file)) throw new Error('state.json was never persisted although queued writeState resolved')
  const persisted = JSON.parse(readFileSync(file, 'utf8'))
  if (persisted?.config?.autoManage !== false) throw new Error('persisted state is not the latest queued state: ' + JSON.stringify(persisted))
  const cached = await ns.readState()
  if (cached?.config?.autoManage !== false) throw new Error('stateCache does not hold the latest state')
  console.log('selftest-state child: ok (failed first write, queued second write persisted)')
} else {
  const libDir = join(root, 'lib')
  const chunks = readdirSync(libDir).filter((name) => /^state-.*\.mjs$/.test(name))
  if (chunks.length !== 1) {
    console.log('FAIL selftest-state: expected exactly one built state-*.mjs chunk, found ' + chunks.length)
    process.exit(1)
  }
  const home = mkdtempSync(join(tmpdir(), 'dsh-state-selftest-'))
  try {
    const child = spawnSync(process.execPath, [scriptPath, '--child', chunks[0]], {
      env: { ...process.env, HOME: home, USERPROFILE: home },
      encoding: 'utf8',
    })
    if (child.stdout) process.stdout.write(child.stdout)
    if (child.stderr) process.stderr.write(child.stderr)
    if (child.status !== 0) {
      console.log('FAIL selftest-state: ' + (child.error?.message ?? 'child exited with status ' + child.status))
      process.exit(1)
    }
    console.log('selftest-state: all checks passed')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
}
