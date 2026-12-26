// Elixir (.ex, .exs). Every test fails without the reading of Elixir. In the samples of the lexer "yes(" is a call in code and "no(" is not.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { chunkFile } from "./chunker.ts";
import { fetchEvidence } from "./fetch.ts";
import { looksSecret } from "./files.ts";
import { HfyIndex } from "./index.ts";
import { lex } from "./lexer.ts";
import { buildPack } from "./pack.ts";
import { redact, outgoing } from "./scout/redact.ts";

type Files = Record<string, string>;
function repo(files: Files, git = false): HfyIndex {
  const d = join(mkdtempSync(join(tmpdir(), "hfy-ex-")), "repo");
  mkdirSync(d);
  for (const [p, t] of Object.entries(files)) {
    mkdirSync(dirname(join(d, p)), { recursive: true });
    writeFileSync(join(d, p), t);
  }
  if (git) execFileSync("git", ["init", "-q"], { cwd: d });
  const ix = new HfyIndex(d, join(d, ".hfy/index.db"));
  ix.update();
  return ix;
}
const pack = (ix: HfyIndex, q: string): string => buildPack(ix, q, { save: false }).text;
const says = (ix: HfyIndex, name: string): string => pack(ix, `what calls ${name}()?`).split("\nwords of the question")[0]!.split("\n").slice(3).join("\n");
/** Every definition in a file, as "name:first line-last line". */
const symbols = (files: Files): string[] => {
  const ix = repo(files);
  return (ix.db.prepare('SELECT name, start, "end" AS "end" FROM symbols ORDER BY start, name').all() as { name: string; start: number; end: number }[]).map((s) => `${s.name}:${s.start}-${s.end}`);
};

// ---- comments, strings, sigils ------------------------------------------------------------------------------------------------------

const cases: [string, string, number][] = [
  ["comments", "# no( \"\nyes(1) # no( '\nyes(2)\n", 2],
  ["strings and charlists, also over lines", "a = \"no( \\\" no(\nno(\"\nb = 'no( \\' no('\nyes(1)\n", 1],
  ["interpolation, also nested and in a charlist", "a = \"no( #{yes(\"no( #{yes(1)}\")} no(\"\nb = 'no( #{yes(2)}'\n", 3],
  ["heredocs, and three quotes inside one that do not end it", "a = \"\"\"\n  no( \" no( \"\"\" no(\n  #{yes(1)}\n  \"\"\"\nb = '''\n  no( ''' no(\n  '''\nyes(2)\n", 2],
  ["sigils with every bracket", "~s(no( \") ; yes(1)\n~s[no( ] ; yes(2)\n~s{no( } ; yes(3)\n~s<no( > ; yes(4)\n~s\"no( \" ; yes(5)\n~s'no( ' ; yes(6)\n~s/no( / ; yes(7)\n~s|no( | ; yes(8)\n", 8],
  ["sigils: ~r ~w ~S ~H, escapes, letters behind", "~r/no(\\/ \"/iu ; yes(1)\n~w(no\\) no()a ; yes(2)\n~S(no( #{no(1)}) ; yes(3)\n~s(#{yes(4)} no() ; ~HTML[no( \"] ; yes(5)\n", 5],
  ["sigils with three quotes", "def render(a) do\n  ~H\"\"\"\n  <p>Don't no( \"</p>\n  \"\"\"\nend\nx = ~S'''\n  no( \"\"\"\n  '''\nyes(1)\n", 1],
  ["characters", "a = [?\", ?', ?#, ?(, ?{, ?\\\", ?a]\nyes(1)\nb = \"#{[?}, ?\"]} no(\"\nyes(2)\n", 2],
  ["a name that ends in '?' is no character", "empty?(\"no(\") ; yes(1)\n", 1],
  ["quoted atoms", "a = :\"no( b\"\nb = :'no( c'\nyes(1)\n", 1],
  ["a heredoc or sigil that never ends hides nothing", "a = \"\"\"\nyes(1)\nb = ~s[\nyes(2)\nc = ~H'''\nyes(3)\n", 3],
];
for (const [name, text, calls] of cases) test(`lexer, Elixir: ${name}`, () => {
  for (const path of ["a.ex", "a.exs"]) {
    const { code } = lex(path, text);
    assert.equal(code.length, text.length);
    assert.equal(code.split("\n").length, text.split("\n").length);
    assert.equal((code.match(/\bno\(/g) ?? []).length, 0, code);
    assert.equal((code.match(/\byes\(/g) ?? []).length, calls, code);
    assert.notEqual(code, text);
  }
});

// ---- named places -------------------------------------------------------------------------------------------------------------------

test("Elixir: modules, nested and with dots, every kind of definition, and where each ends", () => {
  const text = `defmodule Shop.Cart do
  @type t :: %__MODULE__{
          items: list()
        }
  @typep k ::
          :a
          | :b
  @callback total(t()) :: integer()
  defstruct items: [],
            note: nil

  def add(c) do
    Enum.map(c, fn x ->
      x
    end)
  end

  defp run_all(c), do: c
  defmacro wrap(x) do
    quote do
      unquote(x)
    end
  end
  defmacrop hidden(x), do: x
  defguard is_cart(x) when is_struct(x, __MODULE__)
  defdelegate size(c),
    to: Enum, as: :count

  defmodule Item.Line do
    defexception [:message]
  end
end

defprotocol Shop.Priced do
  def price(x)
end

defimpl Shop.Priced, for: Shop.Cart do
  def price(_),
    do: 1
end
`;
  assert.deepEqual(symbols({ "a.ex": text }), [
    "Shop.Cart:1-32", "t:2-4", "k:5-7", "total:8-8", "%Shop.Cart{}:9-10", "add:12-16", "run_all:18-18", "wrap:19-23", "hidden:24-24", "is_cart:25-25", "size:26-27",
    "Item.Line:29-31", "%Item.Line{}:30-30", "Shop.Priced:34-36", "price:35-35", "Shop.Priced:38-41", "price:39-40",
  ]);
});

test("Elixir: types and callbacks that stand right under each other each keep their own lines", () => {
  const text = `defmodule A do
  @doc "The name"
  @callback name() :: atom()
  @doc "The child"
  @callback child_id() :: atom()
  @doc "The repo"
  @callback repo() :: atom()
  @typedoc "An era"
  @type era :: bce | ce
  @type year :: integer
  @type month :: 1..12
  @type day ::
          1..31
  # the hour
  @type hour :: 0..23
  defstruct a: 1
  @spec get(hour) :: day
  def get(x), do: x
end
`;
  assert.deepEqual(symbols({ "a.ex": text }), ["A:1-19", "name:2-3", "child_id:4-5", "repo:6-7", "era:8-9", "year:10-10", "month:11-11", "day:12-13", "hour:15-15", "%A{}:16-16", "get:17-18"]);
  const c = chunkFile("a.ex", text);
  for (const s of ["name", "child_id", "repo", "era", "year", "month", "day", "hour"]) assert.match(c.find((x) => x.symbol === s)!.text, new RegExp(`^  @(?:callback|type) ${s}\\b`, "m"), s);
});

test("Elixir: a text on a line of its own behind 'do:' is the end of the function, not the function below", () => {
  const text = `defmodule A do
  defp message(:guest),
    do:
      "This belongs to a guest"

  defp message(:owner),
    do:
      "Only one #{x()} owner"

  def other(x),
    do:
      # why
      ~s(a b)

  def last(x), do: x
end
`;
  assert.deepEqual(symbols({ "a.ex": text }), ["A:1-16", "message:2-8", "other:10-13", "last:15-15"]);
});

test("Elixir: clauses of one function with the same number of parameters are one definition, others are not", () => {
  const text = `defmodule A do
  @doc "one"
  def go(n, acc \\\\ [])
  def go(0, acc), do: acc

  # the rest
  @doc false
  def go(n, acc) when n > 0 do
    go(n - 1, [<<n, 0>> | acc])
  end

  def go(n), do: go(n, [])
  def other(), do: 1
  def go(a, b, c), do: {a, b, c}
end
`;
  assert.deepEqual(symbols({ "a.ex": text }), ["A:1-15", "go:2-10", "go:12-12", "other:13-13", "go:14-14"]);
  assert.deepEqual(symbols({ "a.ex": "defmodule B do\n  def f(x), do: x\n  def f(x, y), do: {x, y}\n  defmacro ma(x), do: x\n  defmacro ma(), do: 1\nend\n" }), ["B:1-6", "f:2-2", "f:3-3", "ma:4-4", "ma:5-5"]);
});

test("Elixir: names that end in '?' and '!' keep it, and are found with or without it", () => {
  const ix = repo({ "a.ex": "defmodule A do\n  def valid_name?(x), do: x\n\n  def save!(x) do\n    x\n  end\nend\n", "b.ex": "defmodule B do\n  def go(x) do\n    if A.valid_name?(x), do: A.save!(x)\n  end\nend\n" });
  assert.deepEqual((ix.db.prepare("SELECT name FROM symbols WHERE name GLOB '*[?!]' ORDER BY name").all() as { name: string }[]).map((r) => r.name), ["save!", "valid_name?"]);
  assert.match(says(ix, "valid_name?"), /^calls of valid_name: 1 found, shown/m);
  assert.match(says(ix, "save!"), /^calls of save: 1 found, shown/m);
  assert.match(pack(ix, "what does valid_name? do?"), /^definitions of valid_name: 1 found, shown$/m);
});

test("Elixir: 'end' in a string, a sigil, a comment or a key does not end a definition", () => {
  const text = `defmodule A do
  def go(x) do
    # end
    y = "end"
    z = ~w(end do fn)
    %{end: x.end, do: :end, fn: y}
    """
    end
    """
    {y, z, ?e}
  end

  def last, do: """
  end
  """
end
`;
  assert.deepEqual(symbols({ "a.ex": text }), ["A:1-16", "go:2-11", "last:13-15"]);
});

test("Elixir: the text above a function belongs to it, and 'fetch' finds its lines", () => {
  const ix = repo({ "a.ex": "defmodule A do\n  @moduledoc \"\"\"\n  The module.\n  \"\"\"\n\n  @doc \"\"\"\n  Adds things.\n  \"\"\"\n  @spec add_up(list()) :: integer()\n  def add_up(x), do: Enum.sum(x)\nend\n" });
  const c = chunkFile("a.ex", ix.reader.read("a.ex")!.toString());
  assert.equal(c.find((x) => x.symbol === "add_up")?.startLine, 6);
  const p = buildPack(ix, "what does add_up do?");
  assert.match(p.text, /def add_up\(x\)/);
  assert.match(fetchEvidence(ix, p.items[0]!.id).text, /def add_up\(x\)/);
});

test("Elixir: no chunk starts in the middle of a long text", () => {
  const c = chunkFile("a.ex", `defmodule A do\n  @moduledoc """\n${"  text\n".repeat(120)}  """\n  @doc false\n  def go(x), do: x\nend\n`);
  assert.equal(c.find((x) => x.symbol === "go")?.startLine, 124);
});

test("Elixir: a test file and a script are read, and a module is found by its last part", () => {
  const ix = repo({ "lib/my_app/user_store.ex": "defmodule MyApp.UserStore do\n  def get_user(id), do: id\nend\n", "priv/seeds.exs": "MyApp.UserStore.get_user(1)\n" });
  assert.match(pack(ix, "what does UserStore do?"), /^definitions of UserStore: 1 found/m);
  assert.match(says(ix, "MyApp.UserStore.get_user"), /calls of MyApp\.UserStore\.get_user: 1 found, shown/);
});

// ---- callers ------------------------------------------------------------------------------------------------------------------------

const DEF = "defmodule Cart do\n  def total_price(x), do: x\nend\n";
const CALLS: [string, string][] = [
  ["a call of a module", "Shop.Cart.total_price(c)"], ["a local call", "total_price(c)"], ["a pipe", "c |> Cart.total_price()"],
  ["a capture", "Enum.map(c, &total_price/1)"], ["a capture with a module", "Enum.map(c, &Shop.Cart.total_price/1)"], ["interpolation", "\"sum: #{total_price(c)}\""],
];
for (const [name, call] of CALLS) test(`Elixir, callers: ${name}`, () => {
  const ix = repo({ "cart.ex": DEF, "use.ex": `defmodule Use do\n  def go(c) do\n    ${call}\n  end\nend\n` });
  assert.match(says(ix, "total_price"), /^calls of total_price: 1 found, shown/m);
});

test("Elixir, callers: a spec, a comment, a string and a component of a template are no certain calls", () => {
  const ix = repo({ "cart.ex": DEF, "use.ex": "defmodule Use do\n  @spec total_price(map()) :: integer()\n  # total_price(1)\n  def a, do: ~s|total_price(2)|\n  def b(assigns), do: ~H\"<.total_price />\"\nend\n" });
  const t = says(ix, "total_price");
  assert.match(t, /no certain call, but 4 other places/);
  assert.match(t, /1 looks like a declaration \(use\.ex:2\)/);
  assert.match(t, /2 in a string \(use\.ex:4,5\)/);
  assert.match(t, /1 in a comment \(use\.ex:3\)/);
});

test("Elixir, callers: a use without brackets can be a call, and a name that nothing else holds has no caller", () => {
  const ix = repo({ "cart.ex": DEF, "use.ex": "defmodule Use do\n  import Cart\n  def go(c), do: c |> total_price\nend\n" });
  assert.match(says(ix, "total_price"), /in Elixir these can be CALLS/);
  assert.match(says(repo({ "cart.ex": DEF }), "total_price"), /none found outside cart\.ex:2/);
});

// ---- private files ------------------------------------------------------------------------------------------------------------------

test("Elixir: a file of secrets stays private, a module about secrets is read", () => {
  const secret = 'import Config\nconfig :a, key_base: "zq81-hunting"\n';
  const code = "defmodule A.Secrets do\n  def read_it(x), do: x\nend\n";
  for (const git of [false, true]) {
    const ix = repo({ ".gitignore": git ? "*.secret.exs\nlocal.exs\nsecrets.exs\n" : "", "config/prod.secret.exs": secret, "config/local.exs": secret, "config/secrets.exs": secret, "lib/a/secrets.ex": code }, git);
    assert.deepEqual((ix.db.prepare("SELECT path FROM files WHERE path LIKE '%.ex%' ORDER BY path").all() as { path: string }[]).map((r) => r.path), ["lib/a/secrets.ex"], `git ${git}`);
    assert.doesNotMatch(pack(ix, "config key_base hunting"), /zq81/);
  }
  for (const p of ["config/prod.secret.exs", "config/dev.local.exs", "secret.exs"]) assert.equal(looksSecret(p), true, p);
  for (const p of ["config/runtime.exs", "lib/secrets.ex", "lib/local.ex"]) assert.equal(looksSecret(p), false, p);
});

test("Elixir: all of a password in a sigil goes, whatever other brackets it holds, also behind a comma", () => {
  for (const line of ["password: ~s(ab/cd3fgh)", "password: ~S[Win/ter2024]", "secret_key_base: ~c{k9>x|z(2}", "config :a, :password, ~s|ab/c d3)fgh|", '"api_key" => ~s/a(b)c|d3fgh/', "password: ~s(Winter2024abcdef and/more)", "password: ~s<ab>"]) {
    for (const out of [redact(line), outgoing([line], 1, 1, "code")[0]!]) assert.match(out, /^(?:config :a, :)?"?(?:password|secret_key_base|api_key)"?(?:,|:| =>) (?:~[sSc].)?\[removed\].?$/, out);
  }
  assert.equal(outgoing(["Regex.match?(token, ~r/^[a-z]+$/)"], 1, 1, "code")[0], "Regex.match?(token, ~r/^[a-z]+$/)");
});

test("Elixir: a password in a sigil does not leave the machine", () => {
  for (const line of ["password: ~s(Winter2024!)", "config :a, secret_key_base: ~c\"Winter2024!\"", "token = ~S[Winter2024!]"]) {
    assert.doesNotMatch(redact(line), /Winter2024/, line);
    assert.doesNotMatch(outgoing([line], 1, 1, "code")[0]!, /Winter2024/, line);
  }
});

// ---- hostile and broken files -------------------------------------------------------------------------------------------------------

const MB = 1024 * 1024;
const rep = (s: string, n: number): string => s.repeat(Math.max(1, Math.floor(n / s.length)));
const HOSTILE: Record<string, string> = {
  "an unclosed heredoc": 'x = """\n' + rep("def a do\n", 390_000),
  "an unclosed sigil": "x = ~s(\n" + rep("def a, do: 1\n", 390_000),
  "very many heredocs that never end": rep('x """ ', 390_000),
  "very many sigils that never end": rep("~s( ~r/ ~w[ ~H<", 390_000),
  "open interpolations": rep('"#{', 390_000),
  "1 MB on one line": rep("def a(x), do: fn -> x end; ", MB),
  "1 MB of brackets on one line": "def a" + rep("(", MB),
  "1 MB of commas after def": "def a(" + rep("x,", MB),
  "very many definitions never closed": rep("def a do\n", 390_000),
  "definitions that go deeper and are never closed": Array.from({ length: 4000 }, (_, i) => `${" ".repeat(Math.min(i, 90))}def a${i} do`).join("\n"),
  "one-line definitions that go on and on": rep("def a, do: 1 ++\n", 390_000),
  "very many clauses with long attributes": rep("@doc 1\ndef a(x), do: x\n" + "\n".repeat(20), 390_000),
  "more 'end' than there is open": rep("def a do\nend\nend\n)\n", 390_000),
};
for (const [name, text] of Object.entries(HOSTILE)) test(`Elixir, hostile: ${name}`, () => {
  const t = performance.now();
  lex("a.ex", text);
  const chunks = chunkFile("a.ex", `defmodule Good do\nend\n${text}`);
  assert.ok(performance.now() - t < 3000, `${(performance.now() - t).toFixed(0)} ms`);
  assert.ok(chunks.some((c) => c.symbol === "Good"));
});

test("Elixir: a definition that is never closed is said to be uncertain", () => {
  const ix = repo({ "a.ex": "defmodule A do\n  def odd_one(x) do\n    x\n" });
  assert.match(pack(ix, "what does odd_one do?"), /1 found, shown, END UNCERTAIN/);
});
