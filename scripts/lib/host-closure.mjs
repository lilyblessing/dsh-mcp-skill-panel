// 自测脚本共享的宿主闭包回填：缺少 @deepseek-ai/* peer 时按 DSH_HOST_SCOPE 回填真实宿主包。
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * 安装 resolve hook 并返回 HOST_SCOPE / hostFilled / loadHostDependent。
 * 只在本地解析 ERR_MODULE_NOT_FOUND 且 specifier 为 @deepseek-ai/* 时回填；
 * 其他错误原样抛；宿主闭包不完整时 loadHostDependent 打印 FATAL 并 exit(1)。
 */
// G-obs2：默认宿主闭包从当前用户 home 推导（旧默认硬编码用户名 → 换用户/换机即找不到宿主包）。
// 必须在模块加载时算好：自测脚本随后会把 USERPROFILE/HOME 改到临时目录（假 HOME），
// 若在 installHostClosure() 调用时才调 homedir() 就会被带偏到临时目录。
const DEFAULT_HOST_SCOPE = (
  process.env.DSH_HOST_SCOPE ?? join(homedir(), '.dsh', 'profiles', 'web', 'node_modules', '@deepseek-ai')
).replace(/\\/g, '/')

export async function installHostClosure() {
  const HOST_SCOPE = DEFAULT_HOST_SCOPE
  const hostFilled = []
  let hostScopeUsable = false
  if (existsSync(HOST_SCOPE)) {
    const { createRequire, registerHooks } = await import('node:module')
    if (typeof registerHooks === 'function') {
      const hostRequire = createRequire(join(dirname(HOST_SCOPE), '__host_basis__.js'))
      registerHooks({
        resolve(specifier, context, nextResolve) {
          try {
            return nextResolve(specifier, context)
          } catch (error) {
            if (error?.code !== 'ERR_MODULE_NOT_FOUND' || !specifier.startsWith('@deepseek-ai/')) throw error
            const resolved = hostRequire.resolve(specifier)
            hostFilled.push(specifier)
            return { url: pathToFileURL(resolved).href, shortCircuit: true }
          }
        },
      })
      hostScopeUsable = true
    }
  }

  /** 宿主闭包不完整时硬失败：打印缺什么 + 怎么修，绝不静默跳过断言。 */
  const loadHostDependent = async (url, label) => {
    try {
      return await import(url)
    } catch (error) {
      console.error('FATAL: 宿主闭包不完整，无法加载构建产物 —— 拒绝静默跳过（断言不执行即不算通过）。')
      console.error(`       产物：${label}`)
      console.error(`       原因：${error && error.message ? error.message : String(error)}`)
      console.error(`       宿主闭包：DSH_HOST_SCOPE=${HOST_SCOPE}（存在=${existsSync(HOST_SCOPE)}${existsSync(HOST_SCOPE) && !hostScopeUsable ? '，但当前 Node 无 module.registerHooks → 无法回填' : ''}）`)
      console.error('       修法：把缺失的 @deepseek-ai/* 宿主 peer 装进 devDependencies（并同步 package-lock.json），')
      console.error('             或用 DSH_HOST_SCOPE 指向宿主真闭包（装机侧 profiles/web/node_modules/@deepseek-ai）。')
      process.exit(1)
    }
  }
  return { HOST_SCOPE, hostFilled, hostScopeUsable, loadHostDependent }
}
