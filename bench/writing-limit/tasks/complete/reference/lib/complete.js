/**
 * Shell completion: what could be typed next, and the scripts that ask for it.
 */

/** The command and those above it, the nearest first. */
function commandsUp(cmd) {
  const all = [];
  for (let c = cmd; c; c = c.parent) all.push(c);
  return all;
}

/** An option by its flag, also one of the commands above and the help option. */
function findOption(cmd, flag) {
  for (const c of commandsUp(cmd)) {
    const help = c._getHelpOption();
    const option = c._findOption(flag) ?? (help?.is(flag) ? help : undefined);
    if (option) return option;
  }
  return undefined;
}

/** What rules an option out once it was typed: the same for --color and --no-color. */
const identity = (option) => option.attributeName();

/** The values an option or argument offers for a word. */
function valuesOf(target, word) {
  let found = target.argChoices ?? [];
  if (target.completeArg) {
    try {
      found = target.completeArg(word);
    } catch {
      return [];
    }
    if (!Array.isArray(found)) return [];
  }
  return found
    .map((item) => (typeof item === 'object' && item !== null ? item : { value: item }))
    .filter((item) => typeof item.value === 'string' && item.value.startsWith(word))
    .map(({ value, description }) => ({ value, description: String(description ?? '') }));
}

/**
 * Goes through the words before the one being typed.
 * Gives undefined if one of them does not fit the program.
 */
function walk(program, words) {
  const state = {
    cmd: program,
    args: [], // arguments of the command so far
    used: new Set(), // options typed so far
    literal: false, // after --
    needs: undefined, // the last word was an option that must have a value
    may: undefined, // the last word was an option that can have a value
    taking: undefined, // a variadic option that goes on taking values
  };

  const typed = (option, hasValue) => {
    state.used.add(identity(option));
    if (hasValue && option.variadic) state.taking = option;
  };
  const isOption = (word) => word.length > 1 && word.startsWith('-');

  /** A word that starts with a dash. False if it is unknown. */
  const readOption = (word, next) => {
    const option = findOption(state.cmd, word);
    if (option) {
      const takes =
        next !== undefined &&
        (option.required || (option.optional && !isOption(next)));
      typed(option, takes);
      if (takes) return 'took next';
      if (next === undefined && option.required) state.needs = option;
      if (next === undefined && option.optional) state.may = option;
      return true;
    }
    if (word.startsWith('--')) {
      const long = findOption(state.cmd, word.split('=', 1)[0]);
      if (!word.includes('=') || !(long?.required || long?.optional))
        return false;
      typed(long, true);
      return true;
    }
    // Several short options, or one with its value.
    const short = findOption(state.cmd, word.slice(0, 2));
    if (!short || word.length === 2) return false;
    if (
      short.required ||
      (short.optional && state.cmd._combineFlagAndOptionalValue)
    ) {
      typed(short, true);
      return true;
    }
    typed(short, false);
    return readOption(`-${word.slice(2)}`, next);
  };

  /** A word that is a subcommand or an argument. False if there is no place for it. */
  const readOperand = (word) => {
    const { cmd, args } = state;
    if (!state.literal && args.length === 0) {
      const help = cmd._getHelpCommand();
      const sub =
        cmd._findCommand(word) ?? (help?.name() === word ? help : undefined);
      if (sub) {
        // The help command has no parent until it is run.
        state.cmd = sub;
        return true;
      }
    }
    const known = cmd.registeredArguments;
    if (args.length >= known.length && !known.at(-1)?.variadic)
      return cmd._allowExcessArguments;
    args.push(word);
    return true;
  };

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (state.literal) {
      if (!readOperand(word)) return undefined;
    } else if (word === '--') {
      state.literal = true;
      state.taking = undefined;
    } else if (isOption(word)) {
      state.taking = undefined;
      const read = readOption(word, words[i + 1]);
      if (!read && !state.cmd._allowUnknownOption) return undefined;
      if (read === 'took next') i++;
    } else if (!state.taking && !readOperand(word)) {
      return undefined;
    }
  }
  return state;
}

function subcommands(cmd) {
  return cmd
    .createHelp()
    .visibleCommands(cmd)
    .map((c) => ({ value: c.name(), description: c.summary() || c.description() }));
}

function argumentValues({ cmd, args }, word) {
  const known = cmd.registeredArguments;
  const last = known.at(-1);
  const argument =
    known[args.length] ?? (last?.variadic ? last : undefined);
  if (!argument) return [];
  const held = argument.variadic ? args.slice(known.indexOf(argument)) : [];
  return valuesOf(argument, word).filter((v) => !held.includes(v.value));
}

function options({ cmd, used }) {
  const found = new Map();
  for (const c of commandsUp(cmd)) {
    for (const option of c.createHelp().visibleOptions(c)) {
      const value = option.long ?? option.short;
      if (found.has(value) || (used.has(identity(option)) && !option.variadic))
        continue;
      found.set(value, { value, description: option.description });
    }
  }
  return [...found.values()];
}

/**
 * What fits next.
 *
 * @param {Command} program
 * @param {string[]} words - typed after the name of the program; the last one is being typed
 * @return {{value: string, description: string}[]}
 */
function complete(program, words) {
  const word = words.at(-1) ?? '';
  const state = walk(program, words.slice(0, -1));
  if (!state) return [];
  const { cmd, args, literal } = state;
  const dash = word.startsWith('-');

  if (state.needs) return valuesOf(state.needs, word);
  if (state.taking && !dash) return valuesOf(state.taking, word);
  if (!literal && /^--[^=]+=/.test(word)) {
    const at = word.indexOf('=') + 1;
    const option = findOption(cmd, word.slice(0, at - 1));
    if (!option?.required && !option?.optional) return [];
    return valuesOf(option, word.slice(at)).map((v) => ({
      ...v,
      value: word.slice(0, at) + v.value,
    }));
  }
  const all = [
    ...(state.may ? valuesOf(state.may, word) : []),
    ...(args.length === 0 && !literal ? subcommands(cmd) : []),
    ...argumentValues(state, word),
    ...(dash && !literal ? options(state) : []),
  ];
  return all.filter((v) => v.value.startsWith(word));
}

const SCRIPTS = {
  // Bash takes "=" for the end of a word. The words are put together again, and what stands before the last "=" is left out of the answers.
  bash: (name, fn) => `${fn}() {
  local words=() n=-1 i word prefix="" value rest
  for ((i = 1; i <= COMP_CWORD; i++)); do
    word="\${COMP_WORDS[i]}"
    if ((n >= 0)) && [[ "$word" == "=" || "\${COMP_WORDS[i-1]}" == "=" ]]; then
      words[n]+="$word"
    else
      words[++n]="$word"
    fi
  done
  word="\${words[n]}"
  if [[ "$word" == *=* && "$COMP_WORDBREAKS" == *=* ]]; then
    prefix="\${word%"\${word##*=}"}"
  fi
  COMPREPLY=()
  while IFS=$'\\t' read -r value rest; do
    COMPREPLY+=("$(printf '%q' "\${value#"$prefix"}")")
  done < <("${name}" __complete -- "\${words[@]}" 2>/dev/null)
}
complete -o default -F ${fn} "${name}"
`,
  zsh: (name, fn) => `#compdef ${name}
${fn}() {
  local -a items
  local value description
  while IFS=$'\\t' read -r value description; do
    items+=("\${value//:/\\\\:}:$description")
  done < <("${name}" __complete -- "\${(@)words[2,CURRENT]}" 2>/dev/null)
  _describe 'values' items
}
compdef ${fn} "${name}"
`,
  fish: (name) =>
    `complete -c "${name}" -f -a '("${name}" __complete -- (commandline -opc)[2..] (commandline -ct))'
`,
};

function completionScript(shell, name) {
  if (!/^[A-Za-z0-9._][A-Za-z0-9._-]*$/.test(name))
    throw new Error(`no completion script for a program named '${name}'`);
  return SCRIPTS[shell](name, `_${name.replace(/[^A-Za-z0-9]/g, '_')}_complete`);
}

/** The lines the scripts read. */
function completionLines(program, words) {
  const flat = (text) => text.replace(/[\t\r\n]/g, ' ');
  return complete(program, words)
    .filter(({ value }) => !/[\t\r\n]/.test(value))
    .map(({ value, description }) => `${value}\t${flat(description)}\n`)
    .join('');
}

exports.complete = complete;
exports.completionScript = completionScript;
exports.completionLines = completionLines;
exports.shells = Object.keys(SCRIPTS);
