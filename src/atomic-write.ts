/** 原子写小工具（host/纯逻辑模块共用；不要被 client 入口引用）。 */
import { rename, writeFile } from 'node:fs/promises'

/** 写同目录 `${file}.tmp` 后 rename 覆盖目标；options 原样透传 writeFile（encoding/mode 等）。 */
export async function writeFileAtomic(
  file: string,
  data: string,
  options?: BufferEncoding | { encoding?: BufferEncoding; mode?: number },
): Promise<void> {
  const tmp = `${file}.tmp`
  await writeFile(tmp, data, options)
  await rename(tmp, file)
}
