// Pix "copia e cola" (BR Code estático) gerado aqui mesmo, sem serviço externo.
const crc16 = (s) => { let c = 0xffff; for (const ch of s) { c ^= ch.charCodeAt(0) << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; } return c.toString(16).toUpperCase().padStart(4, "0"); };
const tlv = (id, v) => id + String(v.length).padStart(2, "0") + v;
const limpa = (t, n) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ]/g, "").trim().slice(0, n).toUpperCase();
export function pixPayload({ chave, nome, cidade, valor, txid }) {
  const conta = tlv("00", "br.gov.bcb.pix") + tlv("01", String(chave).trim());
  const id = String(txid || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";
  const p = tlv("00", "01") + tlv("26", conta) + tlv("52", "0000") + tlv("53", "986") + (valor > 0 ? tlv("54", Number(valor).toFixed(2)) : "") + tlv("58", "BR")
    + tlv("59", limpa(nome, 25) || "IGREJA") + tlv("60", limpa(cidade, 15) || "BRASIL") + tlv("62", tlv("05", id)) + "6304";
  return p + crc16(p);
}
