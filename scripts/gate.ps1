# The steps of scripts/gate.sh for a machine without Git's bash. Keep the two in step.
# Usage: powershell -File scripts/gate.ps1 results/<batch>/gate   (GATE_PORT when 4311 is taken)
# GATE_ROUTES=slug1,slug2 limits e2e to a batch's pages (site/tests/e2e/scope.ts); unset at section end.
param([Parameter(Mandatory)][string]$OutDir)
$root = Split-Path $PSScriptRoot -Parent
$out = Join-Path $root $OutDir
$port = if ($env:GATE_PORT) { $env:GATE_PORT } else { 4311 }
New-Item -ItemType Directory -Force $out | Out-Null
$script:failed = 0

# cmd does the redirect: PowerShell 5.1 turns a native command's stderr into error records.
function Invoke-Step([string]$name, [string]$command) {
    cmd /c "$command > `"$out\$name.txt`" 2>&1"
    Write-Output "$name exit $LASTEXITCODE"
    if ($LASTEXITCODE) { $script:failed = 1 }
}

Set-Location (Join-Path $root 'site')
# Only the gate's own build dirs: page workers of parallel lanes keep their .next-w<N> (ledger/lanes.md).
foreach ($dir in '.next', 'out') {
    if (Test-Path $dir) { Remove-Item -Recurse -Force $dir }
}
Invoke-Step build 'npm run build'
Invoke-Step vitest 'npx vitest run'
Invoke-Step lint 'npm run lint'
Invoke-Step typecheck 'npm run typecheck'
Set-Location $root
Invoke-Step check-site 'uv run python scripts/check_site.py'
Invoke-Step check-tests 'uv run pytest -q tests/tools/test_catalog.py tests/tools/test_loops.py tests/tools/test_check_site.py tests/test_model_usage.py'

Set-Location (Join-Path $root 'site')
$env:PORT = "$port"
$specs = 'e2e/ux-laws e2e/board-text e2e/board-threads e2e/stage-threads'
function Start-Server {
    $p = Start-Process python -ArgumentList '-m', 'http.server', $port, '-d', 'out' -PassThru -WindowStyle Hidden -RedirectStandardError "$out\serve.log"
    Start-Sleep -Seconds 5
    $p
}
$server = Start-Server
cmd /c "npx playwright test $specs --workers=3 --fully-parallel > `"$out\e2e.txt`" 2>&1"
if ($LASTEXITCODE) {
    # A crashed server or a slow machine: restart it and rerun only what failed, one at a time.
    Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
    $server = Start-Server
    Invoke-Step e2e-rerun "npx playwright test $specs --last-failed --workers=1"
} else {
    Write-Output 'e2e exit 0'
}
Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
Set-Location $root
Write-Output 'gate done'
exit $script:failed
