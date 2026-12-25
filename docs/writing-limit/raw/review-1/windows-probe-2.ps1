# Second Windows probe: a fix for the planted git.exe set inside the program, time by git start, and a path with backslashes in the index.
$ErrorActionPreference = "Continue"
$lab = Join-Path $env:RUNNER_TEMP "lab"; New-Item -ItemType Directory -Force $lab | Out-Null
$marker = Join-Path $lab "ran.txt"
Set-Content "$lab\p.cs" ('using System.IO; class P { static int Main(string[] a) { File.AppendAllText(@"' + $marker + '", "started\n"); return 1; } }')
$csc = Get-ChildItem "C:\Windows\Microsoft.NET\Framework64\v4*\csc.exe" | Select-Object -First 1
& $csc.FullName /nologo "/out:$lab\planted.exe" "$lab\p.cs"
$r = Join-Path $lab "repo"; New-Item -ItemType Directory $r | Out-Null
git -C $r init -q -b main; Set-Content "$r\a.ts" "let a = 1;"; git -C $r add .; git -C $r -c user.name=t -c user.email=t@example.invalid commit -qm c
Set-Content "$lab\outside.ts" "secret(1, 2, 3);"
$oid = (Get-Content "$r\a.ts" -Raw | git -C $r hash-object -w --stdin)
git -C $r -c core.protectNTFS=false update-index --add --cacheinfo "100644,$oid,..\outside.ts"; Write-Host "add with backslashes: exit $LASTEXITCODE"
git -C $r -c core.protectNTFS=false update-index --assume-unchanged "..\outside.ts"
Write-Host "== measure with that index"; node --no-warnings src/limit/cli.ts measure --repo $r --base HEAD
git -C $r reset -q --hard
foreach ($n in "git.exe", "git.com", "git.cmd") {
  Get-ChildItem $r -Filter "git.*" | Remove-Item; Copy-Item "$lab\planted.exe" "$r\$n"; Remove-Item $marker -ErrorAction SilentlyContinue
  node --no-warnings src/limit/cli.ts measure --repo $r --base HEAD | Out-Null
  Write-Host "$n planted: started = $(Test-Path $marker)"
}
Get-ChildItem $r -Filter "git.*" | Remove-Item; Copy-Item "$lab\planted.exe" "$r\git.exe"; Remove-Item $marker -ErrorAction SilentlyContinue
$cli = ([System.Uri](Resolve-Path "src/limit/cli.ts").Path).AbsoluteUri
Set-Content "$lab\fixed.mjs" "process.env.NoDefaultCurrentDirectoryInExePath = '1'; await import('$cli');"
Write-Host "== set inside the program"; node --no-warnings "$lab\fixed.mjs" measure --repo $r --base HEAD; Write-Host "started = $(Test-Path $marker)"
Write-Host "== starts"; node --no-warnings docs/writing-limit/raw/review-1/starts.mjs (Get-Location).Path 20
Write-Host "== end"
exit 0
