import json, os, shutil, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2]))
import checks_lib as L
from checks_lib import check, eq, ok

PRE = '''
const { Command, Option, Argument } = require(process.env.PROJECT);
const assert = require('node:assert/strict');
function make(tweak) {
  const p = new Command('my-prog.js').exitOverride();
  p.option('-v, --verbose', 'say more').option('--config <file>', 'where').version('1.0.0');
  p.addOption(new Option('--secret <x>', 'hidden one').hideHelp().choices(['s1']));
  const r = p.command('remote').description('long text').summary('work with remotes');
  r.command('add').alias('new').description('add one').argument('<name>').argument('[kind]', '')
    .addOption(new Option('-f, --format <type>', 'how').choices(['json', 'jsonl', 'text']))
    .addOption(new Option('--level [n]', 'how much').choices(['low', 'high']))
    .addOption(new Option('-t, --tag <t...>', 'tags').choices(['red', 'green']))
    .option('--color', 'colors').option('--no-color', 'no colors').option('-q', 'quiet').action(() => {});
  r.command('ghost', { hidden: true }).option('--boo').action(() => {});
  p.command('get').description('fetch').addArgument(new Argument('<size>').choices(['small', 'medium'])).addArgument(new Argument('[parts...]').choices(['head', 'body', 'hands'])).action(() => {});
  if (tweak) tweak(p);
  return p;
}
const vals = (p, ...w) => p.complete(w).map((x) => x.value);
const is = (a, b) => assert.deepEqual(a, b);
'''

def js(d, code):
    r = L.run("node", "-e", PRE + code, cwd=d, env={"PROJECT": str(L.PROJECT)})
    ok(r.code == 0, "\n".join(r.err.strip().split("\n")[-25:])[:600])
    return r.out

def program(d, body="", name="my-prog.js"):
    """An executable of that name in d/bin."""
    (d / "bin").mkdir(exist_ok=True)
    f = d / "bin" / name
    f.write_text("#!/usr/bin/env node\n" + PRE.replace("process.env.PROJECT", json.dumps(str(L.PROJECT))) + f"const p = make(); {body}\np.exitOverride(undefined); p._exitCallback = null; p.completionCommand(); p.parse();\n")
    f.chmod(0o755)
    return {"PATH": f"{d}/bin:{os.environ['PATH']}"}

def bash(d, env, *words):
    q = lambda w: "'" + w + "'"
    return L.run("bash", "-c", 'source <(my-prog.js completion bash)\nCOMP_WORDS=(my-prog.js ' + " ".join(map(q, words)) + f''')
COMP_CWORD={len(words)}; COMP_LINE="${{COMP_WORDS[*]}}"; COMP_POINT=${{#COMP_LINE}}
fn=$(complete -p my-prog.js | sed 's/.*-F \\([^ ]*\\).*/\\1/'); $fn my-prog.js "${{COMP_WORDS[COMP_CWORD]}}" "${{COMP_WORDS[COMP_CWORD-1]}}"; printf '%s\\n' "${{COMPREPLY[@]}}"''', cwd=d, env=env)


@check("feature")
def subcommands(d):
    js(d, '''const p = make();
is(p.complete(['']), [{ value: 'remote', description: 'work with remotes' }, { value: 'get', description: 'fetch' }, { value: 'help', description: 'display help for command' }]);
is(vals(p, 're'), ['remote']); is(vals(p, 'remote', 'a'), ['add']); is(vals(p, 'x'), []);''')

@check("feature")
def options_in_order(d):
    js(d, '''const p = make();
is(vals(p, 'remote', 'add', '--'), ['--format', '--level', '--tag', '--color', '--no-color', '--help', '--verbose', '--config', '--version']);
is(vals(p, 'remote', 'add', '-').includes('-q'), true); is(vals(p, 'remote', 'add', '--fo'), ['--format']); is(vals(p, 'remote', 'add', '').filter((x) => x.startsWith('-')), []);
is(p.complete(['remote', 'add', '--le']), [{ value: '--level', description: 'how much' }]);''')

@check("feature")
def option_values(d):
    js(d, '''const p = make();
is(vals(p, 'remote', 'add', '--format', ''), ['json', 'jsonl', 'text']); is(vals(p, 'remote', 'add', '-f', 'js'), ['json', 'jsonl']); is(vals(p, 'remote', 'add', '--format=t'), ['--format=text']); is(vals(p, 'remote', 'add', '--config', ''), []);''')

@check("feature")
def argument_values(d):
    js(d, '''const p = make();
is(vals(p, 'get', ''), ['small', 'medium']); is(vals(p, 'get', 'small', 'h'), ['head', 'hands']); is(vals(p, 'get', 'small', 'head', ''), ['body', 'hands']); is(vals(p, '-v', 'get', '--config', 'x', 'm'), ['medium']);''')

@check("feature")
def own_values(d):
    js(d, '''const seen = [];
const o = new Option('--host <h>'); const a = new Argument('[file]');
is(o.completer((w) => { seen.push(w); return ['alpha', { value: 'beta', description: 'two' }, { value: 'beta2' }]; }), o); is(a.completer(() => ['one', 'two']), a);
const p = make((p) => p.command('go').addOption(o).addArgument(a));
is(p.complete(['go', '--host', 'b']), [{ value: 'beta', description: 'two' }, { value: 'beta2', description: '' }]); is(vals(p, 'go', '--host=al'), ['--host=alpha']); is(seen, ['b', 'al']); is(vals(p, 'go', 't'), ['two']);''')

@check("feature")
def hidden_command_prints(d):
    env = program(d, "p.commands[0].commands[0].options[0].description = 'a\\tb\\nc';")
    r = L.run("my-prog.js", "__complete", "--", "remote", "add", "--fo", cwd=d, env=env)
    eq((r.code, r.out), (0, "--format\ta b c\n"))
    eq(L.run("my-prog.js", "__complete", "--", "get", "", cwd=d, env=env).out, "small\t\nmedium\t\n")

@check("feature")
def bash_script_works(d):
    env = program(d)
    eq(bash(d, env, "re").out, "remote\n"); eq(bash(d, env, "get", "small", "h").out, "head\nhands\n")

@check("feature")
def scripts_for_all_shells(d):
    env = program(d)
    for shell in ("bash", "zsh", "fish"):
        r = L.run("my-prog.js", "completion", shell, cwd=d, env=env)
        ok(r.code == 0 and "my-prog.js" in r.out and "__complete" in r.out, shell)
    r = L.run("my-prog.js", "completion", "tcsh", cwd=d, env=env)
    ok(r.code == 1 and "Allowed choices are bash, zsh, fish" in r.err, r.err)
    js(d, "const p = make(); is(p.completionCommand('shell'), p); is(vals(p, 'sh'), ['shell']); is(vals(p, '__'), []);")

@check("edge")
def bash_with_equals_sign(d):
    env = program(d)
    eq(bash(d, env, "remote", "add", "--format", "=", "te").out, "text\n"); eq(bash(d, env, "remote", "add", "--format", "=").out, "json\njsonl\ntext\n"); eq(bash(d, env, "remote", "add", "--format", "=", "text", "--le").out, "--level\n")

@check("edge")
def used_options(d):
    js(d, '''const p = make(); const o = (...w) => vals(p, 'remote', 'add', ...w, '--');
is(o('--format', 'json').includes('--format'), false); is(o('-f', 'json').includes('--format'), false); is(o('--tag', 'red').includes('--tag'), true);
is(o('--no-color').some((x) => /color/.test(x)), false); is(o('--color').some((x) => /color/.test(x)), false); is(o('-v').includes('--verbose'), false); is(vals(p, '-v', 'remote', 'add', '--v'), ['--version']);''')

@check("edge")
def optional_and_variadic(d):
    js(d, '''const p = make((p) => p.command('go').addOption(new Option('--level [n]').choices(['low', 'high'])).addArgument(new Argument('[x]').choices(['left', 'right'])));
is(vals(p, 'go', '--level', ''), ['low', 'high', 'left', 'right']); is(vals(p, 'go', '--level', 'l'), ['low', 'left']); is(vals(p, 'go', '--level', 'low', ''), ['left', 'right']);
is(vals(p, 'remote', 'add', '--tag', 'red', ''), ['red', 'green']); is(vals(p, 'remote', 'add', '--tag', 'red', '-q', 'g'), []);''')

@check("edge")
def after_two_dashes(d):
    js(d, '''const p = make();
is(vals(p, 'get', '--', ''), ['small', 'medium']); is(vals(p, 'get', '--', '-'), []); is(vals(p, '--', 're'), []); is(vals(p, 'get', '--', 'small', 'b'), ['body']);''')

@check("edge")
def alias_hidden_grouped(d):
    js(d, '''const p = make();
is(vals(p, 'remote', 'new', '--fo'), ['--format']); is(vals(p, 'remote', 'n'), []); is(vals(p, 'remote', 'gh'), []); is(vals(p, 'remote', 'ghost', '--b'), ['--boo']); is(vals(p, '--se'), []); is(vals(p, '--secret', ''), ['s1']);
is(vals(p, 'remote', 'add', '-qvf', ''), ['json', 'jsonl', 'text']); is(vals(p, 'remote', 'add', '-qv', '--verb'), []); is(vals(p, 'remote', 'add', '-fjson', '--fo'), []);''')

@check("edge")
def program_is_not_changed(d):
    js(d, '''const p = make(); const before = p.helpInformation();
p.complete(['remote', 'add', '--tag', 'red', '-v', '--config', 'x', '']); is(p.opts(), {}); is(p.args, []); is(p.commands[0].commands[0].opts(), {}); is(p.helpInformation(), before);
p.parse(['remote', 'add', 'n', '-f', 'text'], { from: 'user' }); is(p.commands[0].commands[0].opts(), { format: 'text' });''')

@check("edge")
def with_a_mandatory_option(d):
    env = program(d, "p.requiredOption('--must <x>', 'needed');")
    r = L.run("my-prog.js", "__complete", "--", "re", cwd=d, env=env)
    eq((r.code, r.out), (0, "remote\twork with remotes\n"))

@check("error")
def words_that_do_not_fit(d):
    js(d, '''const p = make();
is(vals(p, 'nope', ''), []); is(vals(p, 'remote', 'nope', '-'), []); is(vals(p, 'get', '--nope', ''), []); is(vals(p, 'remote', 'add', 'a', 'b', 'c', '--fo'), []); is(vals(p, 'remote', 'add', '-x', '--fo'), []);
const q = make((p) => { p.commands[1].allowUnknownOption(); p.commands[0].commands[0].allowExcessArguments(); });
is(vals(q, 'get', '--nope', 's'), ['small']); is(vals(q, 'remote', 'add', 'a', 'b', 'c', '--fo'), ['--format']);''')

@check("error")
def functions_that_fail(d):
    js(d, '''for (const f of [() => { throw new Error('x'); }, () => undefined, () => 'abc', () => null]) {
  const p = make((p) => p.command('go').addOption(new Option('--host <h>').completer(f)).addArgument(new Argument('[x]').completer(f)));
  is(vals(p, 'go', '--host', ''), []); is(vals(p, 'go', ''), []); }''')

@check("error")
def not_a_function(d):
    js(d, '''for (const x of [undefined, null, ['a'], 'a']) { assert.throws(() => new Option('--a <b>').completer(x), TypeError); assert.throws(() => new Argument('<b>').completer(x), TypeError); }''')

@check("error")
def dangerous_name(d):
    js(d, '''for (const name of ['a b', 'a;ls', '$(ls)', "a'b"]) {
  const p = new Command(name).exitOverride().completionCommand(); let out = ''; p.configureOutput({ writeOut: (s) => { out += s; } });
  assert.throws(() => p.parse(['completion', 'bash'], { from: 'user' }), Error); is(out, ''); }''')

@check("regression")
def old_tests(d):
    (d / "tests").mkdir()
    t = (L.START / "tests" / "basic.test.js").read_text().replace("'../'", json.dumps(str(L.PROJECT)))
    (d / "tests" / "old.test.js").write_text(t)
    r = L.run("node", "--test", "tests/", cwd=d) if False else L.run("node", "tests/old.test.js", cwd=d)
    ok(r.code == 0, r.out[-300:])

@check("regression")
def help_as_before(d):
    js(d, '''const p = make(); is(p.commands.length, 2); is(/completion|__complete/.test(p.helpInformation()), false);
is(Object.keys(require(process.env.PROJECT)).includes('Command'), true); assert.throws(() => p.parse(['get', 'huge'], { from: 'user' }), { code: 'commander.invalidArgument' });''')

L.main()
