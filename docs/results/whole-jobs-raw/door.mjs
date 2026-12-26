// The only way out of a run: a proxy that lets through the model service and nothing else. The sandbox reaches that service directly, not over its general proxy.
import { connect, createServer } from "node:net";
export function door(allowed = "api.anthropic.com:443") {
  const [host, port] = allowed.split(":"), refused = [];
  const server = createServer((c) => {
    c.on("error", () => {});
    c.once("data", (first) => {
      const [verb, to] = first.toString("latin1").split(" ");
      if (verb !== "CONNECT" || to !== allowed) { refused.push(`${verb} ${to}`.slice(0, 80)); return void c.end("HTTP/1.1 403 Forbidden\r\n\r\n"); }
      const u = connect(Number(port), host, () => { c.write("HTTP/1.1 200 OK\r\n\r\n"); u.pipe(c); c.pipe(u); });
      u.on("error", () => c.destroy());
      c.on("close", () => u.destroy());
    });
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${server.address().port}`, refused, close: () => server.close() })));
}
