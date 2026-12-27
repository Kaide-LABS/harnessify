#!/usr/bin/env python
#
# MIT License
#
# Copyright The SCons Foundation

"""Test the --cache-max-size option: a large file is not put into the cache."""

import TestSCons

test = TestSCons.TestSCons()

test.write('SConstruct', """\
DefaultEnvironment(tools=[])

def copy(target, source, env):
    with open(str(source[0]), 'rb') as i, open(str(target[0]), 'wb') as o:
        o.write(i.read())

env = Environment(tools=[], BUILDERS={'Cat': Builder(action=Action(copy, 'build $TARGET'))})
CacheDir('cache')
env.Cat('small.out', 'small.in')
env.Cat('large.out', 'large.in')
""")
test.write('small.in', 'x' * 100)
test.write('large.in', 'x' * 5000)

test.run(arguments='--cache-max-size=1000 small.out large.out')
test.must_exist('small.out', 'large.out')
test.run(arguments='-c .')

# only the small one comes back from the cache
test.run(
    arguments='--cache-max-size=1000 small.out large.out',
    stdout=test.wrap_stdout("Retrieved `small.out' from cache\nbuild large.out\n"),
)
test.run(arguments='-c .')

# without the option all is as before
test.run(arguments='large.out')
test.run(arguments='-c .')
test.run(arguments='large.out', stdout=test.wrap_stdout("Retrieved `large.out' from cache\n"))

test.pass_test()
