import { open } from "node:fs/promises";
import { StringDecoder } from "node:string_decoder";

const CHUNK = 64 * 1024;

export class EventTailer {
  private readonly path: string;
  private readonly onWarning: (message: string) => void;
  private offset = 0;
  private carry = "";
  private shrinkWarned = false;
  private readonly decoder = new StringDecoder("utf8");

  constructor(eventLogPath: string, onWarning: (message: string) => void = () => undefined) {
    this.path = eventLogPath;
    this.onWarning = onWarning;
  }

  async poll(): Promise<string[]> {
    this.carry += await this.readNew();
    const parts = this.carry.split("\n");
    this.carry = parts.pop() ?? "";
    return parts.map(stripCr).filter((l) => l !== "");
  }

  async flush(): Promise<string[]> {
    const lines = await this.poll();
    const rest = stripCr(this.carry + this.decoder.end());
    this.carry = "";
    if (rest !== "") lines.push(rest);
    return lines;
  }

  private async readNew(): Promise<string> {
    let handle;
    try {
      handle = await open(this.path, "r");
    } catch {
      return "";
    }
    try {
      const size = (await handle.stat()).size;
      if (size < this.offset) {
        if (!this.shrinkWarned) this.onWarning(`warning: ${this.path} shrank below the read position; waiting for new data`);
        this.shrinkWarned = true;
        return "";
      }
      if (size > this.offset) this.shrinkWarned = false;
      let text = "";
      const buf = Buffer.alloc(CHUNK);
      while (this.offset < size) {
        const { bytesRead } = await handle.read(buf, 0, Math.min(CHUNK, size - this.offset), this.offset);
        if (bytesRead === 0) break;
        this.offset += bytesRead;
        text += this.decoder.write(buf.subarray(0, bytesRead));
      }
      return text;
    } finally {
      await handle.close();
    }
  }
}

function stripCr(line: string): string {
  return line.endsWith("\r") ? line.slice(0, -1) : line;
}
