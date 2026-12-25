import { defineConfig } from 'tsdown'

/** Node 入口统一外置：@deepseek-ai/* 与 node:* 不得内联。 */
const NODE_EXTERNAL = [/^@deepseek-ai\//, /^node:/]

/**
 * Node 半区铁律：external 全部 @deepseek-ai/*（含 schemastery/dsh-scope），
 * 否则 tsdown 会把 dsh-tools 之类内联进 bundle → 第二个 TOOL_RUNTIME_SCHEDULER
 * Symbol → 工具调度崩溃。运行时经 profile 闭包 junction 解析到宿主同一份模块。
 *
 * 输出命名：tsdown 默认 entryFileNames '[name].js'，两个入口 basename 都是
 * index 会竞争写同一文件 → 必须用 outputOptions 显式命名。
 *
 * dts: false（三个 node 配置）：类型声明由 tsc -p tsconfig.dts.json 生成到
 * lib/types/*.d.ts（package.json types 指向它）。tsdown 0.22 起自带 dts 管线
 * 会把声明以 .ts 扩展名（惰性绑定表格式）落到 lib/*.ts，与 tsc 产物重复且
 * 污染产物目录 —— 显式关闭。
 */
export default defineConfig([
  {
    entry: ['src/index.ts'],
    format: ['esm'],
    outDir: 'lib',
    target: 'node22',
    platform: 'node',
    external: [...NODE_EXTERNAL],
    dts: false,
    clean: true,
    sourcemap: false,
    outputOptions: {
      entryFileNames: 'index.js',
    },
  },
  {
    // mcpServers JSON → dsh-mcp-client 行 的纯转换（独立产物，供 selftest 覆盖）。
    entry: ['src/mcp-convert.ts'],
    format: ['esm'],
    outDir: 'lib',
    target: 'node22',
    platform: 'node',
    external: [...NODE_EXTERNAL],
    dts: false,
    clean: false,
    sourcemap: false,
    outputOptions: {
      entryFileNames: 'mcp-convert.js',
    },
  },
  {
    // 私有 catalog（纯逻辑）单独产物，供 scripts/selftest-mcp.mjs 用临时目录自测；
    // external 与外置铁律一致，不内联任何 @deepseek-ai 运行时。
    entry: ['src/catalog.ts'],
    format: ['esm'],
    outDir: 'lib',
    target: 'node22',
    platform: 'node',
    external: [...NODE_EXTERNAL],
    dts: false,
    clean: false,
    sourcemap: false,
    outputOptions: {
      entryFileNames: 'catalog.js',
    },
  },
  {
    // 预设文本工具（纯逻辑）单独产物，供 scripts/selftest-rowconfig.mjs 自测。
    // 必须独立入口：index.js 会连带加载 @deepseek-ai/* 宿主包，repo 里没有那些依赖。
    entry: ['src/preset-text.ts'],
    format: ['esm'],
    outDir: 'lib',
    target: 'node22',
    platform: 'node',
    external: [...NODE_EXTERNAL],
    dts: false,
    clean: false,
    sourcemap: false,
    outputOptions: {
      entryFileNames: 'preset-text.js',
    },
  },
  {
    // 行级读数判定（纯逻辑）单独产物，供 scripts/selftest-mcp.mjs 自测。
    // 0.6.0 拆出：此前埋在 collect.ts 里，selftest 只能经 index.js 触达，
    // 而 index.js 连带加载 @deepseek-ai/*（repo 侧不完整）→ 这两条判据测不到。
    entry: ['src/row-display.ts'],
    format: ['esm'],
    outDir: 'lib',
    target: 'node22',
    platform: 'node',
    external: [...NODE_EXTERNAL],
    dts: false,
    clean: false,
    sourcemap: false,
    outputOptions: {
      entryFileNames: 'row-display.js',
    },
  },
  {
    // 面板会话作用域（纯逻辑）单独产物，供 scripts/selftest-mcp.mjs 自测：
    // 面板把「当前会话」透传给 host 的拼接逻辑（取不到会话时必须与不透传逐字节相同）。
    entry: ['src/session-scope.ts'],
    format: ['esm'],
    outDir: 'lib',
    target: 'node22',
    platform: 'node',
    external: [...NODE_EXTERNAL],
    dts: false,
    clean: false,
    sourcemap: false,
    outputOptions: {
      entryFileNames: 'session-scope.js',
    },
  },
  {
    // 内层派发桥（纯逻辑，无 @deepseek-ai import）单独产物：
    // 供 scripts/selftest-inner-exec.mjs 在仓库内直接加载核验三段式编排与回退分支。
    entry: ['src/inner-exec.ts'],
    format: ['esm'],
    outDir: 'lib',
    target: 'node22',
    platform: 'node',
    external: [...NODE_EXTERNAL],
    dts: false,
    clean: false,
    sourcemap: false,
    outputOptions: {
      entryFileNames: 'inner-exec.js',
    },
  },
  {
    entry: ['src/client/index.ts'],
    // cjs：ModuleLoader factory 提供 require/module/exports，import 必须转成 require 调用
    format: ['cjs'],
    outDir: 'lib',
    target: 'es2022',
    platform: 'browser',
    external: [/^@deepseek-ai\//, /^react(\/.*)?$/],
    clean: false,
    sourcemap: false,
    outputOptions: {
      entryFileNames: 'client.js',
      banner: `window.__ModuleLoader__.load({
\tid: "dsh-mcp-skill-panel",
\tfactory: (require) => {
\t\tvar module = { exports: {} };
\t\tvar exports = module.exports;
\t\tObject.defineProperty(exports, Symbol.toStringTag, { value: "Module" });`,
      footer: `\t\texports.apply = apply;
\t\texports.inject = inject;
\t\treturn module.exports;
\t}
});`,
    },
  },
])
