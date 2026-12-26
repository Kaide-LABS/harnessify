const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Command, Option } = require('../');

test('options, arguments and a subcommand', () => {
  const seen = [];
  const program = new Command('prog').exitOverride();
  program.option('-v, --verbose');
  program
    .command('add')
    .argument('<name>')
    .argument('[more...]')
    .addOption(new Option('-f, --format <type>').choices(['json', 'text']))
    .action((...args) => seen.push(args.slice(0, 3)));
  program.parse(['add', 'x', 'y', 'z', '-f', 'json', '-v'], { from: 'user' });
  assert.deepEqual(seen, [['x', ['y', 'z'], { format: 'json' }]]);
  assert.deepEqual(program.opts(), { verbose: true });
});

test('a wrong choice is refused', () => {
  const program = new Command('prog').exitOverride();
  program.configureOutput({ writeErr: () => {} });
  program.addOption(new Option('--size <s>').choices(['s', 'm']));
  assert.throws(() => program.parse(['--size', 'x'], { from: 'user' }), {
    code: 'commander.invalidArgument',
  });
});
