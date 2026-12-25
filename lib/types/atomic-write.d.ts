/** 写同目录 `${file}.tmp` 后 rename 覆盖目标；options 原样透传 writeFile（encoding/mode 等）。 */
export declare function writeFileAtomic(file: string, data: string, options?: BufferEncoding | {
    encoding?: BufferEncoding;
    mode?: number;
}): Promise<void>;
