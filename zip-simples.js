// Gera um .zip (sem compressão, ideal para fotos JPG) direto no navegador. Os arquivos ficam como Blob
// (não pesam na memória) e só o conteúdo de cada foto passa pela conta do CRC.
const TAB = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const u16 = (n) => new Uint8Array([n & 255, (n >>> 8) & 255]);
const u32 = (n) => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);

export class ZipSimples {
  constructor() { this.partes = []; this.central = []; this.offset = 0; this.n = 0; }
  async adicionar(nome, blob) {
    const buf = new Uint8Array(await blob.arrayBuffer()), nm = new TextEncoder().encode(nome), crc = crc32(buf), d = new Date();
    const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const data = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    this.partes.push(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(hora), u16(data), u32(crc), u32(buf.length), u32(buf.length), u16(nm.length), u16(0), nm, blob);
    this.central.push(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(hora), u16(data), u32(crc), u32(buf.length), u32(buf.length), u16(nm.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(this.offset), nm);
    this.offset += 30 + nm.length + buf.length; this.n++;
  }
  finalizar() {
    const tam = this.central.reduce((a, p) => a + p.length, 0);
    return new Blob([...this.partes, ...this.central, u32(0x06054b50), u16(0), u16(0), u16(this.n), u16(this.n), u32(tam), u32(this.offset), u16(0)], { type: "application/zip" });
  }
}
