// How many tokens a tool result holds. Text is 4 characters to a token. A picture or a file that is sent as
// base64 is never counted by the length of its data: the provider charges by the picture's size.

export const UNKNOWN_PICTURE = 1600; // when the size cannot be read
export const PAGE = 1500; // a PDF page: the least the provider states for its text alone
const EDGE = 2576; // the long edge and the most tokens of a picture, for Claude 4.7 and later
const MOST = 4784;

const object = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

/** Width and height from the first bytes of a PNG, GIF, WebP or JPEG; undefined if they cannot be read. */
export function pictureSize(b) {
  const ascii = (from, to) => b.toString("latin1", from, to);
  if (b.length >= 24 && ascii(1, 4) === "PNG") return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.length >= 10 && ascii(0, 3) === "GIF") return [b.readUInt16LE(6), b.readUInt16LE(8)];
  if (b.length >= 30 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") {
    const form = ascii(12, 16);
    if (form === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (form === "VP8L") {
      const bits = b.readUInt32LE(21);
      return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
    }
    if (form === "VP8X") return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    return undefined;
  }
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return undefined;
  for (let at = 2; at + 9 <= b.length;) {
    if (b[at] !== 0xff) return undefined;
    const mark = b[at + 1];
    if (mark === 0xff) at++;
    else if (mark >= 0xc0 && mark <= 0xcf && mark !== 0xc4 && mark !== 0xc8 && mark !== 0xcc) return [b.readUInt16BE(at + 7), b.readUInt16BE(at + 5)];
    else if (mark === 0x01 || (mark >= 0xd0 && mark <= 0xd9)) at += 2;
    else at += 2 + b.readUInt16BE(at + 2);
  }
  return undefined;
}

export function pictureTokens(data) {
  const size = typeof data === "string" ? pictureSize(Buffer.from(data, "base64")) : undefined;
  if (size === undefined || !(size[0] > 0 && size[1] > 0)) return UNKNOWN_PICTURE;
  const scale = Math.min(1, EDGE / Math.max(...size));
  const [w, h] = size.map((x) => Math.floor(x * scale));
  return Math.min(MOST, Math.ceil(w / 28) * Math.ceil(h / 28));
}

/** Pages that can be seen in the file; a PDF that hides them in compressed parts counts as one page. */
export function pdfTokens(data) {
  const pages = typeof data === "string" ? Buffer.from(data, "base64").toString("latin1").match(/\/Type\s*\/Page(?![A-Za-z])/g) : null;
  return PAGE * Math.max(1, pages?.length ?? 0);
}

const encoded = (media, data) => {
  const type = typeof media === "string" ? media.toLowerCase() : "";
  if (type === "application/pdf") return pdfTokens(data);
  return type.startsWith("image/") ? pictureTokens(data) : UNKNOWN_PICTURE;
};

export function resultTokens(v) {
  if (typeof v === "string") return v.length / 4;
  if (Array.isArray(v)) return v.reduce((n, x) => n + resultTokens(x), 0);
  if (!object(v)) return 0;
  const source = object(v.source) ? v.source : {};
  if (v.type === "image") return pictureTokens(source.data ?? v.data);
  if (v.type === "document") {
    if (source.type === "text") return resultTokens(source.data);
    if (source.type === "content") return resultTokens(source.content);
    return pdfTokens(source.data);
  }
  if (v.type === "base64" || v.type === "audio") return encoded(v.media_type ?? v.mimeType, v.data);
  // a blob is always base64; `data` is where a media type, even an empty one, is named beside it
  const typed = "mimeType" in v || "media_type" in v;
  const data = typed && typeof v.data === "string" ? v.data : v.blob;
  if (typeof data === "string") return encoded(v.mimeType ?? v.media_type, data);
  return Object.values(v).reduce((n, x) => n + resultTokens(x), 0);
}
