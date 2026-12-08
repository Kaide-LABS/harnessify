export function transliterate(text) {
  return String(text).replace(/ß/g, "ss").replace(/æ/g, "ae").replace(/Æ/g, "AE").replace(/ø/g, "o").replace(/Ø/g, "O").normalize("NFD").replace(/\p{M}/gu, "");
}
