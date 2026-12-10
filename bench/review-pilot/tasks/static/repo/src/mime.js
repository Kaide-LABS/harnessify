const TYPES = {
  ".html": "text/html",
  ".css": "text/css",
  ".json": "application/json",
  ".txt": "text/plain",
};

export function contentType(path) {
  const dot = path.lastIndexOf(".");
  const ext = dot === -1 ? "" : path.slice(dot).toLowerCase();
  return TYPES[ext] ?? "application/octet-stream";
}
