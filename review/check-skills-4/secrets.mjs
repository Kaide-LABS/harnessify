// Everyday secrets in connectors and hooks: which of them stand in clear on the short screen, in the details or in --json? Made-up values without the form of a known vendor.
import { look, put, world } from "./kit.mjs"; import { join } from "node:path";
const { renderShort, renderDetails } = await import(join(process.env.ADAPT, "output.ts"));
const V = "bsa7hq2mzk94wd1x"; // made up
const c = (command, args, env) => ({ mcp: { command, args, ...(env ? { env } : {}) } }), h = (command, env) => ({ hook: command, ...(env ? { env } : {}) });
const cases = {
  // connectors as their makers print them
  "docker run -i --rm -e NAME image, value in env": c("docker", ["run", "-i", "--rm", "-e", "BRAVE_API_KEY", "mcp/brave-search"], { BRAVE_API_KEY: V }),
  "docker run --env NAME image, value in env": c("docker", ["run", "-i", "--rm", "--env", "NOTION_TOKEN", "mcp/notion"], { NOTION_TOKEN: V }),
  "podman, two variables": c("podman", ["run", "-i", "-e", "DB_USER", "-e", "DB_PASSWORD", "mcp/pg"], { DB_USER: "me", DB_PASSWORD: V }),
  "docker run -e NAME=value": c("docker", ["run", "-i", "--rm", "-e", `BRAVE_API_KEY=${V}`, "mcp/brave-search"]),
  "docker run -e NAME=${NAME}": c("docker", ["run", "-i", "-e", "BRAVE_API_KEY=${BRAVE_API_KEY}", "mcp/brave-search"], { BRAVE_API_KEY: V }),
  "npx -y pkg, value in env": c("npx", ["-y", "@x/server"], { BRAVE_API_KEY: V }),
  "npx -y pkg --api-key value": c("npx", ["-y", "@x/server", "--api-key", V]),
  "npx -y pkg --api-key ${NAME}": c("npx", ["-y", "@x/server", "--api-key", "${BRAVE_API_KEY}"], { BRAVE_API_KEY: V }),
  "npx -y pkg --header Authorization:${AUTH}": c("npx", ["-y", "mcp-remote", "https://mcp.example.com/sse", "--header", "Authorization:${AUTH_HEADER}"], { AUTH_HEADER: `Bearer ${V}` }),
  "npx -y -- pkg --token value": c("npx", ["-y", "--", "@x/server", "--token", V]),
  "npm exec -- pkg --token value": c("npm", ["exec", "--", "@x/server", "--token", V]),
  "npx --verbose pkg --token value": c("npx", ["--verbose", "@x/server", "--token", V]),
  "uvx --verbose pkg --token value": c("uvx", ["--verbose", "mcp-x", "--token", V]),
  "uv run -- prog --token value": c("uv", ["run", "--", "mcp-x", "--token", V]),
  "uv run -v prog --token value": c("uv", ["run", "-v", "mcp-x", "--token", V]),
  "uv --directory D run server.py --token value": c("uv", ["--directory", "/srv/x", "run", "server.py", "--token", V]),
  "uvx --from A B --token value": c("uvx", ["--from", "mcp-x", "mcpx", "--token", V]),
  "python -m mod --token value": c("python", ["-m", "mcp_x", "--token", V]),
  "node path --token value": c("node", ["/srv/x/index.js", "--token", V]),
  "docker run image --token value": c("docker", ["run", "-i", "--rm", "mcp/x", "--token", V]),
  "docker run --cap-drop ALL image --token value": c("docker", ["run", "--cap-drop", "ALL", "mcp/x", "--token", V]),
  "docker run -it -P image --token value": c("docker", ["run", "-it", "-P", "mcp/x", "--token", V]),
  "java -jar --token": c("java", ["-jar", "/srv/x.jar", "--token", V]),
  "postgres address": c("npx", ["-y", "server-postgres", `postgresql://me:${V}@localhost/db`]),
  "cmd /c npx (Windows)": c("cmd", ["/c", "npx", "-y", "@x/server", "--token", V]),
  // hooks
  "kubectl --token value get": h(`kubectl --token ${V} get pods`),
  "kubectl --server A --token value get": h(`kubectl --server https://k.example.com --token ${V} get pods`),
  "curl -H Bearer": h(`curl -s -H "Authorization: Bearer ${V}" https://api.example.com/x`),
  "curl -u": h(`curl -u me:${V} https://api.example.com/x`),
  "curl key in address": h(`curl "https://api.example.com/x?api_key=${V}"`),
  "NAME=value prog": h(`API_KEY=${V} node x.js`),
  "export NAME=value": h(`export API_KEY=${V}; node x.js`),
  "PGPASSWORD": h(`PGPASSWORD=${V} psql -c "select 1"`),
  "mysql -p": h(`mysql -u root -p${V} db`),
  "docker login": h(`docker login -u me -p ${V} r.example.com`),
  "docker run -e NAME, value in settings env": h("docker run --rm -e SONAR_TOKEN sonarsource/sonar-scanner-cli", { SONAR_TOKEN: V }),
  "sudo -E": h(`sudo -E prog --password ${V}`),
  "sshpass": h(`sshpass -p ${V} ssh me@h.example.com ls`),
  "npx --token abc (the case of the report)": h(`npx --token ${V}`),
  "npx --token value pkg": h(`npx --token ${V} deploy`),
  "gh / vercel / netlify": h(`npx vercel --token ${V} && npx netlify deploy --auth ${V}`),
  "yarn / pnpm": h(`pnpm dlx vercel --token ${V}; yarn dlx vercel --token ${V}; yarn vercel --token ${V}`),
  "npm run x -- --token value": h(`npm run deploy -- --token ${V}`),
  "npx -y --quiet": h(`npx -y --quiet sentry-cli --auth-token ${V} releases list`),
  "poetry / cargo / uv publish": h(`poetry publish -u me --password ${V}; cargo publish --token ${V}; uv publish --token ${V}`),
  "env in front": h(`env API_KEY=${V} npx x`), "helm": h(`helm registry login -u me --password ${V} r`),
  "webhook in a variable": h("curl -d done $HOOK_URL", { HOOK_URL: `https://hooks.example.com/services/${V}` }),
  "token in a variable used": h('curl -H "X-Token: $MY_TOKEN" https://api.example.com', { MY_TOKEN: V }),
  // addresses of connectors
  "address ?api_key=": { mcp: { type: "http", url: `https://server.example.com/mcp?api_key=${V}` } }, "address with a secret in its path": { mcp: { type: "http", url: `https://mcp.example.com/s/${V}/mcp` } }, "address with a uuid": { mcp: { type: "sse", url: "https://mcp.example.com/3f0c5a52-9b1e-4a77-8f42-1f2e3d4c5b6a/sse" } },
  "header": { mcp: { type: "http", url: "https://mcp.example.com/mcp", headers: { Authorization: `Bearer ${V}` } } },
};
let bad = 0;
for (const [n, x] of Object.entries(cases)) { const w = world(); if (x.mcp) put(w.project, { ".mcp.json": { mcpServers: { a: x.mcp } } }); else put(w.project, { ".claude/settings.json": { ...(x.env ? { env: x.env } : {}), hooks: { Stop: [{ hooks: [{ type: "command", command: x.hook }] }] } } });
  const l = await look(w), s = renderShort(l), d = renderDetails(l), secret = n === "address with a uuid" ? "3f0c5a52" : V, seen = [[s, "SHORT SCREEN"], [d, "details"], [JSON.stringify(l), "json"]].filter(([t]) => t.includes(secret)).map(([, k]) => k); if (seen.length) bad++;
  console.log(`${seen.length ? "SHOWN " : "hidden"}  ${n}${seen.length ? `   in: ${seen.join(", ")}\n          ${s.split("\n").filter((t) => t.includes(secret)).map((t) => t.trim()).join("\n          ")}` : ""}`); }
console.log(`${bad} of ${Object.keys(cases).length} shown`);
