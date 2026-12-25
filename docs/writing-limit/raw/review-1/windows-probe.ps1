# Does `hfy-limit measure` start a program that lies in the measured repository? Run on Windows only. The planted program is harmless: it writes a marker file.
$ErrorActionPreference = "Continue"
$root = (Get-Location).Path
$lab = Join-Path $env:RUNNER_TEMP "lab"; New-Item -ItemType Directory -Force $lab | Out-Null
$marker = Join-Path $lab "ran.txt"
$src = 'using System; using System.IO; class P { static int Main(string[] a) { File.AppendAllText(@"' + $marker + '", "started from " + System.Reflection.Assembly.GetEntryAssembly().Location + " with " + string.Join(" ", a) + "\n"); return 1; } }'
Set-Content "$lab\p.cs" $src
$csc = Get-ChildItem "C:\Windows\Microsoft.NET\Framework64\v4*\csc.exe" | Select-Object -First 1
& $csc.FullName /nologo "/out:$lab\planted.exe" "$lab\p.cs"
$r = Join-Path $lab "repo"; New-Item -ItemType Directory $r | Out-Null
git -C $r init -q -b main; Set-Content "$r\a.ts" "let a = 1;"
git -C $r add .; git -C $r -c user.name=t -c user.email=t@example.invalid commit -qm c
Add-Content "$r\a.ts" "let b = 2;"
Write-Host "== before planting"; node --no-warnings src/limit/cli.ts measure --repo $r --base HEAD
Copy-Item "$lab\planted.exe" "$r\git.exe"
Write-Host "== git.exe in the measured repository, command started from elsewhere"
node --no-warnings src/limit/cli.ts measure --repo $r --base HEAD
Write-Host "exit code $LASTEXITCODE; marker:"; if (Test-Path $marker) { Get-Content $marker } else { Write-Host "NOT RUN" }
Remove-Item $marker -ErrorAction SilentlyContinue
Write-Host "== the same, two revisions"
node --no-warnings src/limit/cli.ts measure --repo $r --base HEAD --head HEAD
if (Test-Path $marker) { Get-Content $marker } else { Write-Host "NOT RUN" }
Remove-Item $marker -ErrorAction SilentlyContinue
Write-Host "== the same with NoDefaultCurrentDirectoryInExePath=1"
$env:NoDefaultCurrentDirectoryInExePath = "1"
node --no-warnings src/limit/cli.ts measure --repo $r --base HEAD
if (Test-Path $marker) { Get-Content $marker } else { Write-Host "NOT RUN" }
Remove-Item Env:\NoDefaultCurrentDirectoryInExePath
Write-Host "== time of one git start and of one measurement"
git --version; node --version
1..3 | ForEach-Object { (Measure-Command { 1..20 | ForEach-Object { git -C $root rev-parse HEAD | Out-Null } }).TotalMilliseconds / 20 }
