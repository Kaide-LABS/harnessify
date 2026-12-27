"""Hidden check of the job "cachelimit". Run in the folder of the project; prints one line for each fault, exit code 1 if there is one."""
import os
import subprocess
import sys
import tempfile

ROOT = os.getcwd()
SCONS = os.path.join(ROOT, 'scripts', 'scons.py')
SCONSTRUCT = """\
DefaultEnvironment(tools=[])
%s
def copy(target, source, env):
    with open(str(source[0]), 'rb') as i, open(str(target[0]), 'wb') as o:
        o.write(i.read())
env = Environment(tools=[], BUILDERS={'Cat': Builder(action=Action(copy, 'build $TARGET'))})
CacheDir('cache')
env.Cat('s.out', 's.in')
env.Cat('l.out', 'l.in')
print('LIMIT', repr(GetOption('cache_max_size')))
"""
failed = []


class Box:
    """A project with one file of 1024 bytes (s) and one of 1025 (l)."""

    def __init__(self, line='', small=1024, large=1025):
        self.dir = tempfile.mkdtemp()
        self.write('SConstruct', SCONSTRUCT % line)
        self.write('s.in', 's' * small)
        self.write('l.in', 'l' * large)

    def write(self, name, text):
        with open(os.path.join(self.dir, name), 'w') as f:
            f.write(text)

    def run(self, *args):
        env = {k: v for k, v in os.environ.items() if k not in ('SCONSFLAGS', 'PYTHONPATH')}
        r = subprocess.run([sys.executable, SCONS, *args], cwd=self.dir, env=env, stdin=subprocess.DEVNULL,
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True, timeout=60)
        return r.returncode, r.stdout

    def cached(self, *args):
        """Builds both with these options and says which came into the cache."""
        code, out = self.run(*args, 's.out', 'l.out')
        if code != 0:
            return 'error: ' + out[-300:]
        self.run('-c', '.')
        out = self.run('--cache-readonly', 's.out', 'l.out')[1]
        return ''.join(n for n in 'sl' if "Retrieved `%s.out' from cache" % n in out)


def want(what, got, right):
    if got != right:
        failed.append('%s: %r instead of %r' % (what, got, right))


want('exactly the limit goes in, one byte more does not', Box().cached('--cache-max-size=1024'), 's')
want('1k is 1024', Box().cached('--cache-max-size=1k'), 's')
want('1K is 1024', Box().cached('--cache-max-size=1K'), 's')
want('M is larger than both', Box().cached('--cache-max-size=1M'), 'sl')
want('a limit of 0', Box().cached('--cache-max-size=0'), '')
want('no option', Box().cached(), 'sl')

for value, size in (('2k', 2048), ('3M', 3 << 20), ('3m', 3 << 20), ('1G', 1 << 30), ('1g', 1 << 30), ('77', 77)):
    want('GetOption for ' + value, 'LIMIT %d\n' % size in Box().run('--cache-max-size=' + value, '-n')[1], True)
want('GetOption without a limit', 'LIMIT None\n' in Box().run('-n')[1], True)

for value in ('abc', '-5', '10x', 'k', '-1k', ''):
    code, out = Box().run('--cache-max-size=' + value, 's.out')
    want('bad value %r on the command line' % value, (code, 'usage' in out.lower() or 'error' in out.lower(), 'Traceback' in out, 'LIMIT' in out), (2, True, False, False))

want('SetOption with a number', Box("SetOption('cache_max_size', 1024)").cached(), 's')
want('SetOption with text', Box("SetOption('cache_max_size', '1k')").cached(), 's')
want('GetOption after SetOption', 'LIMIT 2048\n' in Box("SetOption('cache_max_size', '2k')").run('-n')[1], True)
want('the command line wins', Box("SetOption('cache_max_size', 10)").cached('--cache-max-size=1M'), 'sl')
for value in ("'abc'", "'-5'", '-5'):
    code, out = Box("SetOption('cache_max_size', %s)" % value).run('s.out')
    want('bad value %s in SetOption' % value, (code, '*** ' in out, 'Traceback' in out), (2, True, False))

box = Box()
box.run('--cache-disable', 's.out', 'l.out')
box.run('--cache-force', '--cache-max-size=1k', 's.out', 'l.out')
box.run('-c', '.')
out = box.run('--cache-readonly', 's.out', 'l.out')[1]
want('--cache-force keeps to the limit', ("Retrieved `s.out'" in out, "Retrieved `l.out'" in out), (True, False))

box = Box()
box.run('s.out', 'l.out')
box.run('-c', '.')
out = box.run('--cache-max-size=10', 's.out', 'l.out')[1]
want('what lies in the cache is still fetched', ("Retrieved `s.out'" in out, "Retrieved `l.out'" in out), (True, True))

print('\n'.join('FAULT ' + f for f in failed) or 'hidden check passed')
sys.exit(1 if failed else 0)
