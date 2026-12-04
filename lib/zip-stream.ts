// A small ZIP writer that streams. Each file is written as soon as it is
// ready, so a large batch export starts downloading at once and the whole
// archive is never held in memory. Files are stored without compression:
// PNG files are already compressed, and SVG and text files are small.
// Limits: fewer than 65,535 files and under 4 GB, far above a 5,000-unit batch.

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

type Entry = { name: Uint8Array; crc: number; size: number; offset: number }

export class ZipStreamWriter {
  private entries: Entry[] = []
  private offset = 0
  private readonly dosTime: number
  private readonly dosDate: number

  constructor(private readonly emit: (chunk: Uint8Array) => void, now = new Date()) {
    this.dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2)
    this.dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()
  }

  addFile(path: string, content: Uint8Array | string) {
    const data = typeof content === "string" ? new TextEncoder().encode(content) : content
    const name = new TextEncoder().encode(path)
    const crc = crc32(data)

    const header = new Uint8Array(30 + name.length)
    const v = new DataView(header.buffer)
    v.setUint32(0, 0x04034b50, true) // local file header
    v.setUint16(4, 20, true) // version needed
    v.setUint16(6, 0x0800, true) // UTF-8 names
    v.setUint16(8, 0, true) // stored
    v.setUint16(10, this.dosTime, true)
    v.setUint16(12, this.dosDate, true)
    v.setUint32(14, crc, true)
    v.setUint32(18, data.length, true)
    v.setUint32(22, data.length, true)
    v.setUint16(26, name.length, true)
    v.setUint16(28, 0, true)
    header.set(name, 30)

    this.entries.push({ name, crc, size: data.length, offset: this.offset })
    this.emit(header)
    this.emit(data)
    this.offset += header.length + data.length
  }

  finish() {
    const start = this.offset
    let size = 0
    for (const e of this.entries) {
      const rec = new Uint8Array(46 + e.name.length)
      const v = new DataView(rec.buffer)
      v.setUint32(0, 0x02014b50, true) // central directory header
      v.setUint16(4, 20, true)
      v.setUint16(6, 20, true)
      v.setUint16(8, 0x0800, true)
      v.setUint16(10, 0, true)
      v.setUint16(12, this.dosTime, true)
      v.setUint16(14, this.dosDate, true)
      v.setUint32(16, e.crc, true)
      v.setUint32(20, e.size, true)
      v.setUint32(24, e.size, true)
      v.setUint16(28, e.name.length, true)
      v.setUint32(42, e.offset, true)
      rec.set(e.name, 46)
      this.emit(rec)
      size += rec.length
    }
    const end = new Uint8Array(22)
    const v = new DataView(end.buffer)
    v.setUint32(0, 0x06054b50, true) // end of central directory
    v.setUint16(8, this.entries.length, true)
    v.setUint16(10, this.entries.length, true)
    v.setUint32(12, size, true)
    v.setUint32(16, start, true)
    this.emit(end)
  }
}
