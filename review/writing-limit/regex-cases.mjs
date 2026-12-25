// The expressions of docs/WRITING_LIMIT_SPEC.md section 6.7, with cases that must and must not match. Prints one dot per case, or FAIL and its number.
// usage: node regex-cases.mjs
export const G = {
  errors: /\b(try|catch|except|finally|throw|throws|raise|rescue|panic|recover|reject)\b|\bErr\(|\.catch\(|\berr != nil\b/,
  checks: /\b(assert\w*|validat\w*|invariant|precondition|isNaN|isFinite|isinstance|typeof|instanceof)\b|\bis (not )?None\b|[!=]==? ?(null|undefined)\b|\.length ?[<>=!]=?=? ?\d/,
  security: /\b(escap\w*|sanit\w*|authori[sz]\w*|authenticat\w*|permission\w*|csrf|xss|verif\w*|hmac|timingSafeEqual|parameteri[sz]\w*|realpath\w*|allowlist|denylist|whitelist|blacklist)\b/i,
  accessibility: /\baria-[a-z]+|\balt=|\brole=|\btabindex\b|<label\b|\bhtmlFor=|:focus\b|prefers-reduced-motion|sr-only|visually-hidden/i,
};
export const CASE = /(?<![.\w$])((Deno|QUnit|t|test)\.)?(it|test|describe)(\.(each|only|skip|todo))?\s*\(|^\s*(async\s+)?def test_\w+|^func Test\w+|#\[(tokio::)?test\]|@Test\b|^\s*(it|specify|scenario)\s+['"]/;
export const SKIP = /\b(it|test|describe)\.(skip|todo)\s*\(|\bx(it|describe|test)\s*\(|@(pytest\.mark\.)?skip\b|@unittest\.skip|\bt\.Skip\(|@Disabled\b|#\[ignore\]/;
export const STUB = /\b(TODO|FIXME|XXX|HACK)\b|\bnot[ _-]?implemented\b|\bNotImplemented(Error|Exception)?\b|\bunimplemented!|\btodo!\(/i;
export const IMPORT_TEST = /\b(import|require|from|include|use)\b.*['"][^'"]*(\.test\.|\.spec\.|__tests__|\/tests?\/|test_)[^'"]*['"]|^\s*(from|import)\s+(\w+\.)*tests?(\.|\s|$)/;
export const CODEISH = /\b(function|def|class|return|import|const|let|var|while)\b|=>|;\s*$/;

const yes = (r, s) => r.test(s);
const no = (r, s) => !r.test(s);
const cases = [
  yes(G.errors, "  } catch (e) {"), yes(G.errors, "if err != nil {"), yes(G.errors, "return Err(x)"), yes(G.errors, "    raise ValueError(x)"), yes(G.errors, "p.then(f).catch(g)"), no(G.errors, "const retry = 3"), no(G.errors, "let entry = catchment"),
  yes(G.checks, "if (x === null) return"), yes(G.checks, "if (x == null) return"), yes(G.checks, "if x is None:"), yes(G.checks, "if x is not None:"), yes(G.checks, "if (a.length < 1)"), yes(G.checks, "assertEqual(a, b)"), yes(G.checks, "validateInput(x)"), no(G.checks, "let y = 2"), no(G.checks, "x = nullable"),
  yes(G.security, "html = escapeHtml(s)"), yes(G.security, "crypto.timingSafeEqual(a,b)"), yes(G.security, "if not permissions.allow(u):"), yes(G.security, "p = fs.realpathSync(q)"), no(G.security, "let y = 2"),
  yes(G.accessibility, '<img alt="x">'), yes(G.accessibility, 'aria-label="x"'), yes(G.accessibility, "a:focus { outline: 2px }"), no(G.accessibility, "const walt = 1"), no(G.accessibility, "let parole = 2"),
  yes(CASE, 'test("a", () => {'), yes(CASE, "  def test_x(self):"), yes(CASE, "func TestX(t *testing.T) {"), yes(CASE, "it.each([1])('x'"), yes(CASE, "#[test]"), yes(CASE, "Deno.test('x', f)"), no(CASE, "/a/.test(x)"), no(CASE, "submit(x)"), no(CASE, "latest(x)"), no(CASE, "def testing(): pass"),
  yes(SKIP, "it.skip('x'"), yes(SKIP, "@pytest.mark.skip"), yes(SKIP, "xit('a'"), yes(SKIP, "t.Skip()"), no(SKIP, "exit(1)"), no(SKIP, "skipLines(3)"),
  yes(STUB, "// TODO: later"), yes(STUB, "raise NotImplementedError"), yes(STUB, 'throw new Error("not implemented")'), yes(STUB, "todo!()"), no(STUB, "const todos = []"), no(STUB, "hackathon = 1"),
  yes(IMPORT_TEST, 'import { x } from "./a.test.ts"'), yes(IMPORT_TEST, "from tests.helpers import x"), yes(IMPORT_TEST, 'const h = require("../tests/helper")'), no(IMPORT_TEST, 'import x from "./latest"'), no(IMPORT_TEST, "from testing_tools import x"),
  yes(CODEISH, "return x;"), yes(CODEISH, "const f = (a) => a"), no(CODEISH, '"name": "abc",'), no(CODEISH, "  - if: always"),
];
const out = cases.map((ok, i) => (ok ? "." : ` FAIL${i} `)).join("");
console.log(out);
if (out.includes("FAIL")) process.exitCode = 1;
