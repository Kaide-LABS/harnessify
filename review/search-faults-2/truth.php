<?php // Calls in PHP files by PHP's own tokenizer. php truth.php <repo> < list of paths    prints [path, line, name, kind]; kind: call, new (no bracket), attr
$repo = $argv[1]; ini_set('memory_limit', '2G');
while (($p = fgets(STDIN)) !== false) { $p = rtrim($p, "\n"); $src = @file_get_contents("$repo/$p"); if ($src === false) continue;
  try { $t = PhpToken::tokenize($src); } catch (Throwable $e) { echo json_encode([$p]), "\n"; continue; }
  $t = array_values(array_filter($t, fn($x) => !$x->is([T_WHITESPACE, T_COMMENT, T_DOC_COMMENT]))); $n = count($t); $attr = 0;
  for ($i = 0; $i < $n; $i++) { $x = $t[$i];
    if ($x->is(T_ATTRIBUTE)) $attr = 1; elseif ($attr) { if ($x->text === '[') $attr++; elseif ($x->text === ']') $attr--; }
    if (!$x->is([T_STRING, T_NAME_QUALIFIED, T_NAME_FULLY_QUALIFIED, T_NAME_RELATIVE])) continue;
    $prev = $i ? $t[$i - 1] : null; $pp = $i > 1 ? $t[$i - 2] : null; $next = $t[$i + 1] ?? null; $name = substr(strrchr('\\' . $x->text, '\\'), 1);
    if ($prev && ($prev->is([T_FUNCTION]) || ($prev->text === '&' && $pp && $pp->is(T_FUNCTION)))) continue;
    if ($prev && $prev->is(T_CONST) || $prev && $prev->is(T_NAMESPACE)) continue;
    if ($next && $next->text === '(') echo json_encode([$p, $x->line, $name, $attr ? 'attr' : 'call']), "\n";
    elseif ($prev && $prev->is(T_NEW)) echo json_encode([$p, $x->line, $name, 'new']), "\n"; } }
