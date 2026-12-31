# Load with "irm .../install.ps1 | iex" or dot-source this file.
function Install-Overlord {
    $ErrorActionPreference = 'Stop'
    if ($args -contains '--detect') {
        function Get-OfflineScore($ramBytes, $diskBytes) {
            # Magnitude 0.3.60 snapshot: base, storage MB, working memory MB, streamed MB.
            $catalog = @'
lfm3-1.7b 1050 3393 0
qwen3.5-4b 4352 11613 0
gemma-4-12b-it-qat 7146 12589 0
nemotron-3.5-bolt-e4b 7909 7256 0
qwen3.8-27b 10191 17641 0
muse-glimmer-1.5-30b 10552 16238 0
inkling-2-mini 11425 17201 0
qwen3.6-35b-a3b 13899 17790 3524
qwen4-35b-a3b 23760 16968 0
nemotron-3.5-bolt-74b-a9b 24751 17807 13021
mistral-5-nano-95b 33058 17535 20764
nemotron-3.5-super-vl-120b-a12b 67496 17787 53832
qwen3.8-flash-next 70118 17759 31519
inkling-2-small 191245 17193 180885
deepseek-v4.1-flash 249752 17677 128221
'@
            $credits = 0.0
            foreach ($row in ($catalog -split '\r?\n')) {
                $name, $size, $working, $spill = $row -split ' '
                if ([double]$size*1e6 -gt $diskBytes -or [double]$working*1e6 -gt $ramBytes) { continue }
                if (([double]$working + [double]$spill)*1e6 -le $ramBytes) { $credits += 1 }
                else { $credits += 0.35 }
            }
            if (!$credits) { return 0.0 }
            $points = $credits/4 + [Math]::Min(1.0,$ramBytes/64GB) + [Math]::Min(1.0,$diskBytes/512e9)
            return [Math]::Floor($points*100+0.5)/100
        }
        $mode = 'Verified'
        $memory = $disk = $null
        $score = 0.0
        try {
            $cli = (Get-Command magnitude.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
            if (!$cli) {
                $cli = @("$HOME\.magnitude\bin\magnitude.exe", "$env:LOCALAPPDATA\Programs\Magnitude\resources\magnitude.exe") |
                    Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
            }
            if (!$cli) { throw 'Missing CLI' }
            function Read-MagnitudeJson {
                $lines = & $cli @args --json 2>$null
                if ($LASTEXITCODE -ne 0) { throw 'CLI failed' }
                ($lines -join "`n") | ConvertFrom-Json
            }
            $hw = (Read-MagnitudeJson hardware).hardware
            if (!$hw.totalSystemMemoryBytes -or $null -eq $hw.modelStorage.freeBytes -or $hw.modelStorage.freeBytes -lt 0) { throw 'Invalid hardware' }
            $memory = $hw.totalSystemMemoryBytes
            $disk = $hw.modelStorage.freeBytes
            $listing = Read-MagnitudeJson models list --all
            $recs = Read-MagnitudeJson models recommend --limit 1000
            $progress = $listing.preparation.assessment
            $total = $progress.totalModels
            if ($listing.initializing -or $recs.initializing -or !$progress.complete -or $total -le 0 -or $progress.settledModels -ne $total -or $null -eq $recs.models) { throw 'Incomplete assessment' }

            $installed = @{}
            $bases = @{}
            $candidates = @(
                foreach ($row in $recs.models) {
                    $bases[$row.model.modelId] = $row.base
                    foreach ($variant in $row.rungs) { $bases[$variant] = $row.base }
                    $row.model
                }
                foreach ($m in $listing.models) {
                    if ($m.acquisitionState._tag -eq 'Installed') {
                        $installed[$m.modelId] = $true
                        $m
                    }
                }
            )
            $seen = @{}
            $resident = @{}
            $picks = @{}
            $credits = @()
            foreach ($variant in $bases.Keys) { $seen[$variant] = $true }
            foreach ($m in $candidates) {
                $id = $m.modelId
                $seen[$id] = $true
                $base = $bases[$id]
                if (!$base) { $base = $m.explore.groupId }
                if (!$base) { $base = $id }
                $a = $m.servingState.assessment
                if (!$a._tag) { throw 'Missing assessment' }
                if ($a._tag -ne 'Fits' -or (!$installed[$id] -and $m.storageBytes -gt $disk)) { continue }
                $p = $a.placement
                if ($null -eq $p.diskBytes -or $null -eq $p.hostBytes) { throw 'Missing placement' }
                # A lookup table on disk does not imply streamed weights.
                if ($p.diskBytes -gt 0) { $weight = 0.35 }
                elseif ($p.hostBytes -gt 0) { $weight = 0.70 }
                elseif ($a.residency._tag -eq 'Resident') { $weight = 1.0; $resident[$id] = $true }
                else { throw 'Unknown placement' }
                if ($picks[$base]) { continue }
                $sample = $a.residency.performance.samples | Sort-Object { [Math]::Abs([double]$_.contextTokens-25000) } | Select-Object -First 1
                if ($null -eq $sample.estimatedTokensPerSecond -or $sample.estimatedTokensPerSecond -lt 0) { throw 'Missing speed' }
                $credits += $weight * (5 + 3*[Math]::Min(1.0,$sample.estimatedTokensPerSecond/30))
                $picks[$base] = $true
            }
            $n = $picks.Count
            if ($resident.Count -eq $total -and $seen.Count -eq $total) { $score = 10.0 }
            elseif ($n) {
                # Average over the same 20 slots as install.sh, counting empty slots as zero.
                $best = ($credits | Sort-Object -Descending | Select-Object -First 20 | Measure-Object -Sum).Sum
                $points = $best/20 + [Math]::Min(1.0,$memory/64GB) + [Math]::Min(1.0,$disk/512e9)
                $score = [Math]::Max(0.01,[Math]::Min(9.99,[Math]::Floor($points*100+0.5)/100))
            }
        } catch {
            try {
                $memory = (Get-CimInstance Win32_PhysicalMemory | Measure-Object Capacity -Sum).Sum
                $disk = [IO.DriveInfo]::new([IO.Path]::GetPathRoot($HOME)).AvailableFreeSpace
                if (!$memory -or $null -eq $disk -or $disk -lt 0) { throw 'Invalid hardware' }
                $score = Get-OfflineScore $memory $disk
                $mode = 'Estimated'
            } catch {
                $score = 0.0
                $mode = 'Error'
            }
        }
        $ramText = if ($memory) { [Math]::Floor($memory/1GB+0.5) } else { '?' }
        $diskText = if ($null -ne $disk) { [Math]::Floor($disk/1e9+0.5) } else { '?' }
        $icons = @([char]::ConvertFromUtf32(0x1F9E0),[char]::ConvertFromUtf32(0x1F4BE),[char]0x2B50)
        '{0} {1} GB memory // {2} {3} GB free disk // {4} {5} ({6})' -f $icons[0],$ramText,$icons[1],$diskText,$icons[2],$score.ToString('F2',[cultureinfo]::InvariantCulture),$mode
        return
    }
    $engine = $null
    $branch = 'main'
    $branchSet = $false
    $wslUser = $null
    $createWslUser = $false
    $bashArgs = @()
    $dest = $null
    $data = $null
    $port = $null
    $flags = @()
    $dry = $false
    $update = $false
    $localSource = $false
    $start = $true
    $noLogin = $false
    foreach ($option in $args) {
        if ($option -eq '--create-wsl-user') {
            $createWslUser = $true
            continue
        }
        if ($option -cmatch '^--wsl-user=([a-z_][a-z0-9_-]{0,31})$') {
            $wslUser = $Matches[1]
            continue
        }
        $bashArgs += $option
        switch -Regex ($option) {
            '^--branch=([a-zA-Z0-9_][a-zA-Z0-9._/-]*)$' {
                $branch = $Matches[1]
                $branchSet = $true
                if ($branch -cmatch '\.\.|//|/\.|\.lock(/|$)|[./]$|^HEAD$') { throw 'Invalid branch name.' }
            }
            '^--engine=(windows|wsl|linux|mac)$' { $engine = $Matches[1] }
            '^--install-dir=(.+)$' { $dest = $Matches[1] }
            '^--data-dir=(.+)$' { $data = $Matches[1] }
            '^--port=([1-9][0-9]{0,4})$' { $port = [int]$Matches[1] }
            '^--(test|repair|rebuild)$' { $flags += $option }
            '^--dry-run$' { $dry = $true; $flags += $option }
            '^--update$' { $update = $true }
            '^--local$' { $localSource = $true }
            '^--no-login$' { $noLogin = $true }
            '^--start$' { $start = $true }
            '^--no-start$' { $start = $false }
            '^--help$' {
                Write-Output 'Install-Overlord --detect (read-only Windows hardware summary, ignores other options)'
                Write-Output 'Studio starts by default on the current OS. Use --no-start to install only.'
                Write-Output 'Install-Overlord [--engine=windows|wsl|linux|mac] [--branch=main] [--wsl-user=NAME [--create-wsl-user]] [--install-dir=PATH] [--data-dir=PATH] [--port=8870] [--test] [--start | --no-start] [--no-login] [--dry-run] [--repair] [--rebuild] [--update | --local]'
                return
            }
            default { throw 'Invalid option. Run Install-Overlord --help.' }
        }
    }
    $onWindows = $env:OS -eq 'Windows_NT'
    if (!$engine) {
        if ($wslUser) { $engine = 'wsl' }
        elseif ($onWindows) { $engine = 'windows' }
        elseif ($IsMacOS) { $engine = 'mac' }
        else { $engine = 'linux' }
    }
    if ($localSource -and $branchSet) { throw '--local cannot select a Git branch.' }
    if ($wslUser -and $engine -ne 'wsl') { throw '--wsl-user requires --engine=wsl.' }
    if ($createWslUser -and !$wslUser) { throw '--create-wsl-user requires --wsl-user=NAME.' }
    if ($wslUser -ceq 'root') {
        if ($createWslUser) { throw 'Do not combine --create-wsl-user with --wsl-user=root.' }
        $bashArgs += '--wsl-user=root'
    }
    $ubuntu = @('-d','Ubuntu')
    if ($wslUser) { $ubuntu += @('--user', $wslUser) }
    if ($localSource -and $update) { throw '--local cannot update from Git.' }
    if ($port -gt 65535) { throw 'Use a port from 1 to 65535.' }
    if (($port -or $data -or $noLogin) -and !$start) { throw 'Launch options conflict with --no-start.' }
    if (!$port) { $port = 8870 }
    if ($onWindows -ne ($engine -in 'windows','wsl')) {
        throw 'Choose windows or wsl on Windows. Use mac or linux on the matching host.'
    }
    function Invoke-Tool($program) {
        & $program @args
        if ($LASTEXITCODE -ne 0) { throw "$program failed with exit code $LASTEXITCODE." }
    }
    function Invoke-StudioWindowsBuild {
        $env:UV_PYTHON_INSTALL_DIR = Join-Path $PWD '.tools\python'
        $python = Join-Path $PWD '.venv\Scripts\python.exe'
        $healthy = $false
        if (Test-Path -LiteralPath $python) {
            try {
                & $python -I -c 'import pip,sqlite3,sys;sys.exit(sys.version_info[:3] != (3,14,4))'
                $healthy = ($LASTEXITCODE -eq 0)
            } catch { $healthy = $false }
        }
        if (!$healthy) {
            Require-App uv.exe astral-sh.uv
            if (Test-Path -LiteralPath .venv) {
                Rename-Item -LiteralPath .venv -NewName ".venv.backup.$([guid]::NewGuid())"
            }
            Invoke-Tool uv.exe python install --no-bin 3.14.4
            Invoke-Tool uv.exe venv --python 3.14.4 --seed .venv
        }
        & $python -I -c "import importlib.util,sys;sys.exit(importlib.util.find_spec('psutil') is None or __import__('psutil').__version__ != '7.2.2')"
        if ($LASTEXITCODE -ne 0 -or $flags -contains '--repair') {
            Invoke-Tool $python -m pip install --force-reinstall --only-binary=:all: -r requirements.txt
        }
        $arch = 'x64'
        $hash = '877cb93829e14fffbbc7903e7d8037336c9a79f3ea43c5d0b8c2379b79da56de'
        if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') {
            $arch = 'arm64'
            $hash = 'd0722fcdefa1c08e4af31809e91ad4f23282f6c535c261607e8aa372d0ce61dd'
        }
        $node = "node-v22.22.1-win-$arch"
        $nodeDir = Join-Path $PWD ".tools\$node"
        $nodeExe = Join-Path $nodeDir 'node.exe'
        $npm = Join-Path $nodeDir 'npm.cmd'
        $nodeReady = $false
        if ((Test-Path $nodeExe) -and (Test-Path $npm)) {
            try { $nodeReady = ((& $nodeExe --version) -eq 'v22.22.1') -and (& $npm --version) }
            catch { $nodeReady = $false }
        }
        if (!$nodeReady -or $flags -contains '--repair') {
            [IO.Directory]::CreateDirectory((Join-Path $PWD '.tools')) | Out-Null
            $zip = Join-Path $PWD '.tools\node.zip'
            Invoke-Tool curl.exe -fsSL --retry 2 "https://nodejs.org/dist/v22.22.1/$node.zip" -o $zip
            if ((Get-FileHash -LiteralPath $zip).Hash -ne $hash) { throw 'Node.js checksum mismatch.' }
            Invoke-Tool tar.exe -xf $zip -C .tools
            Remove-Item -LiteralPath $zip
        }
        $env:Path = "$nodeDir;$env:Path"
        Invoke-Tool $python scripts/reconcile.py @flags
    }
    function Require-App($command, $id) {
        if (Get-Command $command -ErrorAction SilentlyContinue) { return }
        if (!(Get-Command winget.exe -ErrorAction SilentlyContinue)) {
            throw 'Install App Installer from Microsoft Store, then retry.'
        }
        Invoke-Tool winget.exe install --exact --id $id --source winget --accept-package-agreements --accept-source-agreements
        $env:Path += ';' + [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
        if (!(Get-Command $command -ErrorAction SilentlyContinue)) {
            throw "Reopen PowerShell and retry to use $command."
        }
    }
    if ($engine -eq 'windows') {
        if (!$dest) { $dest = Join-Path $HOME 'Overlord-AI' }
        if (!$data) { $data = Join-Path $HOME '.overwatch-studio' }
        if ($dest -notmatch '^[a-z]:[\\/]' -or $data -notmatch '^[a-z]:[\\/]') {
            throw 'Use full Windows paths including the drive letter.'
        }
        $dest = [IO.Path]::GetFullPath($dest).TrimEnd('\')
        $data = [IO.Path]::GetFullPath($data).TrimEnd('\')
        if (Test-Path -LiteralPath $dest) {
            if ((Get-Item -LiteralPath $dest -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {
                throw 'Refusing a linked installation directory.'
            }
            if ($localSource) {
                if (!(Test-Path -LiteralPath "$dest\scripts\reconcile.py") -or !(Test-Path -LiteralPath "$dest\app\__main__.py")) {
                    throw 'Select a trusted Studio source folder.'
                }
            } else {
                if (!(Test-Path -LiteralPath "$dest\.git")) { throw 'Existing folder is not a Studio checkout.' }
                $origin = Invoke-Tool git.exe -C $dest config --get remote.origin.url
                if ($origin -notin 'https://github.com/bucs-fan813/Overlord-AI.git','git@github.com:bucs-fan813/Overlord-AI.git') {
                    throw 'Unexpected Git origin. Leaving folder untouched.'
                }
                if ((Invoke-Tool git.exe -C $dest branch --show-current) -cne $branch) {
                    throw "Existing checkout is not on $branch. Use a different --install-dir or select its branch."
                }
                if ($update -and (Invoke-Tool git.exe --no-optional-locks -C $dest status --porcelain)) {
                    throw 'Updates require a clean working tree.'
                }
            }
        } elseif ($localSource) { throw 'Local source folder is missing.' }
        if (("$data\").StartsWith("$dest\",[StringComparison]::OrdinalIgnoreCase)) {
            throw 'Keep Studio data outside the checkout.'
        }
    } elseif (($dest -and !$dest.StartsWith('/')) -or ($data -and !$data.StartsWith('/'))) {
        throw 'Use absolute Unix paths or omit both paths for home directory defaults.'
    }
    if ($dry) {
        Write-Host "Dry run: check prerequisites for $engine. No installation or launch."
        if ($onWindows -and !(Get-Command code.cmd -ErrorAction SilentlyContinue)) { Write-Host 'Install VS Code.' }
        if ($engine -eq 'windows') {
            if (!(Test-Path -LiteralPath $dest)) { Write-Host "Clone $branch into $dest and install dependencies." }
            elseif ($update) { Write-Host "Fast-forward clean $branch in $dest." }
            else { Write-Host "Reuse $dest without fetching." }
            if ((Test-Path -LiteralPath "$dest\.venv\Scripts\python.exe") -and (Test-Path -LiteralPath "$dest\scripts\reconcile.py")) {
                Invoke-Tool "$dest\.venv\Scripts\python.exe" -I -B "$dest\scripts\reconcile.py" @flags
            } else { Write-Host 'Prepare Python 3.14.4, Node 22.22.1 and build the interface.' }
        } else { Write-Host "Prepare $engine if needed, then run the Bash installer for $branch." }
        if ($createWslUser) { Write-Host "Create regular Ubuntu user $wslUser only if missing." }
        if ($noLogin) { Write-Host 'Login off for this launch.' }
        if ($flags -contains '--test') { Write-Host 'Run tests.' }
        if ($start) {
            if (!$data) { $data = '~/.overwatch-studio' }
            Write-Host "Ensure Studio on port $port. Data: $data"
        }
        return
    }
    if ($onWindows) { Require-App code.cmd Microsoft.VisualStudioCode }
    if ($engine -ne 'windows') {
        $url = "https://raw.githubusercontent.com/bucs-fan813/Overlord-AI/refs/heads/$branch/install.sh"
        if (!$branchSet -and $PSCommandPath -like '*\install.ps1' -and (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'install.sh'))) {
            $script = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'install.sh')
        } else {
            # Avoid mixing cached bootstraps when testing a recently pushed branch.
            if ($branchSet) { $url += "?rev=$([guid]::NewGuid())" }
            $script = [string](Invoke-RestMethod -Uri $url -ErrorAction Stop)
        }
        if (!$script.StartsWith('#!/usr/bin/env bash')) { throw 'Unexpected installer response.' }
        if ($engine -eq 'wsl') {
            $distros = @()
            if (Get-Command wsl.exe -ErrorAction SilentlyContinue) {
                # A fresh Windows installation can include wsl.exe before WSL is enabled.
                $ErrorActionPreference = 'Continue'
                try {
                    $distros = @(wsl.exe --list --quiet 2>$null | ForEach-Object { ($_ -replace '\x00','').Trim() })
                } finally { $ErrorActionPreference = 'Stop' }
            }
            if ('Ubuntu' -notin $distros) {
                $proc = Start-Process wsl.exe -ArgumentList '--install -d Ubuntu --no-launch' -Verb RunAs -Wait -PassThru
                if ($proc.ExitCode -notin 0,3010) { throw "WSL setup failed: $($proc.ExitCode)" }
                Write-Host 'Restart Windows if prompted. Open Ubuntu to create your user, then rerun this command.'
                return
            }
            if ($wslUser) {
                # Resolve the name before passing --user to WSL. Only getent status 2 means absent.
                wsl.exe -d Ubuntu --exec getent passwd $wslUser | Out-Null
                $lookup = $LASTEXITCODE
                if ($lookup -eq 2) {
                    if (!$createWslUser) {
                        throw "Ubuntu user '$wslUser' does not exist. Add --create-wsl-user to create it without sudo, or select an existing user."
                    }
                    Invoke-Tool wsl.exe -d Ubuntu --user root --exec useradd -m -s /bin/bash $wslUser
                } elseif ($lookup -ne 0) {
                    throw "Ubuntu account lookup failed (exit $lookup). Check wsl -d Ubuntu --exec getent passwd $wslUser."
                }
            }
            $uid = Invoke-Tool wsl.exe @ubuntu --exec id -u
            if ($uid -eq '0' -and $wslUser -cne 'root') {
                throw 'Ubuntu is running as root. Select a regular account or explicitly pass --wsl-user=root.'
            }
            if ($wslUser -ceq 'root' -and $uid -ne '0') { throw 'Expected Ubuntu root (UID 0).' }
            $kernel = Invoke-Tool wsl.exe @ubuntu --exec uname -r
            if ($kernel -notmatch 'WSL2') {
                throw 'Ubuntu needs WSL 2. Back up your Linux files, then run wsl --set-version Ubuntu 2.'
            }
            if ('ms-vscode-remote.remote-wsl' -notin @(Invoke-Tool code.cmd --list-extensions)) {
                Invoke-Tool code.cmd --install-extension ms-vscode-remote.remote-wsl
            }
        }
        # A temporary file keeps stdin free for password prompts.
        $file = [IO.Path]::GetTempFileName()
        try {
            [IO.File]::WriteAllText($file, $script.Replace("`r`n","`n"), [Text.UTF8Encoding]::new($false))
            if ($engine -eq 'wsl') {
                $linuxFile = Invoke-Tool wsl.exe @ubuntu --exec wslpath -a $file
                Invoke-Tool wsl.exe @ubuntu --exec bash $linuxFile @bashArgs
            } else {
                Invoke-Tool bash $file @bashArgs
            }
        } finally { Remove-Item -LiteralPath $file }
        return
    }
    if (!$localSource) { Require-App git.exe Git.Git }
    $saved = @{}
    foreach ($name in 'Path','PYTHONPATH','PYTHONHOME','VIRTUAL_ENV','UV_PYTHON_INSTALL_DIR','STUDIO_PORT','STUDIO_BIND','STUDIO_CONFIG','STUDIO_DATA','STUDIO_KEYS') {
        $saved[$name] = [Environment]::GetEnvironmentVariable($name)
        if ($name -ne 'Path') { [Environment]::SetEnvironmentVariable($name,$null) }
    }
    Push-Location
    try {
        if (!(Test-Path -LiteralPath $dest)) {
            $repo = 'https://github.com/bucs-fan813/Overlord-AI.git'
            $prompt = $env:GIT_TERMINAL_PROMPT
            try {
                $env:GIT_TERMINAL_PROMPT = '0'
                $probe = Start-Process git.exe -ArgumentList "-c credential.helper= ls-remote --exit-code $repo refs/heads/$branch" -NoNewWindow -PassThru -Wait
                if ($probe.ExitCode -eq 2) { throw "Branch $branch does not exist on GitHub." }
                if ($probe.ExitCode -ne 0) { $repo = 'git@github.com:bucs-fan813/Overlord-AI.git' }
            } finally { $env:GIT_TERMINAL_PROMPT = $prompt }
            $stage = "$dest.partial.$([guid]::NewGuid())"
            try {
                Invoke-Tool git.exe clone --branch $branch $repo $stage
                [IO.Directory]::Move($stage, $dest)
            } finally {
                if (Test-Path -LiteralPath $stage) { Remove-Item -Recurse -Force -LiteralPath $stage }
            }
        }
        Set-Location -LiteralPath $dest
        if ($update) {
            Invoke-Tool git.exe fetch origin "refs/heads/$branch"
            Invoke-Tool git.exe merge-base --is-ancestor HEAD FETCH_HEAD
            Invoke-Tool git.exe merge --ff-only FETCH_HEAD
        }
        if (!(Test-Path scripts/reconcile.py)) { throw 'This checkout predates the installer. Choose a branch with installer support.' }
        Invoke-StudioWindowsBuild
        Write-Host "Studio ready in $dest. Repeat the same command to reuse your settings."
        if ($start) {
            $env:STUDIO_DATA = $data
            $env:STUDIO_PORT = "$port"
            if ($noLogin) {
                Write-Host "Open http://127.0.0.1:$port/ after startup."
                Invoke-Tool .\.venv\Scripts\python.exe -m app --no-login
                return
            }
            Write-Host "Open http://127.0.0.1:$port/ after startup. Key file: $data\keys\admin"
            Invoke-Tool .\.venv\Scripts\python.exe -m app
        }
    } finally {
        Pop-Location
        foreach ($name in $saved.Keys) { [Environment]::SetEnvironmentVariable($name,$saved[$name]) }
    }
}

# Direct invocation also works when the script is saved locally.
if ($PSCommandPath -like '*\install.ps1' -and $MyInvocation.InvocationName -ne '.') {
    Install-Overlord @args
}
