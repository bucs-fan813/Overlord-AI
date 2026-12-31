& {
    # Windows PowerShell smoke tests. No package installation or WSL changes.
    $ErrorActionPreference = 'Stop'
    # Run from the repository root using the same loader as the remote command.
    Get-Content -Raw .\install.ps1 | Invoke-Expression
    function Invoke-RestMethod {
        param($Uri)
        $script:fetched = $Uri
        Get-Content -Raw .\install.sh
    }
    Install-Overlord --help
    foreach ($option in '--engine=invalid','--branch=..','--branch=/bad','--branch=-oops','--branch=test.lock','--branch=foo//bar','--port=0','--port=65536','--install-dir=relative','--data-dir=relative') {
        $rejected = $false
        try { Install-Overlord $option } catch { $rejected = $true }
        if (!$rejected) { throw "Accepted invalid option $option" }
    }
    $script:calls = @()
    $script:hasUbuntu = $false
    $script:root = $false
    function code.cmd {
        $script:calls += "code $args"
        $global:LASTEXITCODE = 0
    }
    function wsl.exe {
        $script:calls += "wsl $args"
        $global:LASTEXITCODE = 0
        if ($args[0] -eq '--list' -and $script:hasUbuntu) { "U`0b`0u`0n`0t`0u`0" }
        if ($args -contains 'id') { if ($script:root) { '0' } else { '1000' } }
        if ($args -contains 'uname') { '6.6-microsoft-standard-WSL2' }
        if ($args -contains 'wslpath') { '/mnt/c/tmp/install.sh' }
    }
    function Start-Process {
        $script:calls += "setup $args"
        @{ ExitCode = 0 }
    }
    Install-Overlord --engine=wsl
    if (!($script:calls -like 'setup wsl.exe *--install -d Ubuntu*')) { throw 'Missing WSL setup' }
    if ($script:fetched -notlike '*/refs/heads/main/install.sh') { throw 'Wrong default branch' }
    $script:hasUbuntu = $true
    $script:root = $true
    try {
        Install-Overlord --engine=wsl
        throw 'Root was accepted'
    } catch {
        if ($_.Exception.Message -notlike '*running as root*') { throw }
    }
    $script:root = $false
    $script:calls = @()
    Install-Overlord --engine=wsl --wsl-user=example --branch=feat/test --install-dir=/home/example/Studio --test --start
    if (([uri]$script:fetched).GetLeftPart('Path') -cne 'https://raw.githubusercontent.com/bucs-fan813/Overlord-AI/refs/heads/feat/test/install.sh') { throw 'Wrong Bash installer URL' }
    if ($script:calls -like 'setup *') { throw 'Reinstalled Ubuntu' }
    if (!($script:calls -like 'wsl -d Ubuntu --user example --exec bash /mnt/c/tmp/install.sh --engine=wsl --branch=feat/test --install-dir=/home/example/Studio --test --start')) {
        throw "Options not forwarded: $script:calls"
    }
    Write-Host 'PowerShell options and both WSL branches passed.'
    $script:calls = @()
    function git.exe { throw 'Unexpected clone' }
    function uv.exe { throw 'Unexpected Python install' }
    function Start-Process {
        if ($args[0] -eq 'git.exe' -and "$args" -like '*refs/heads/feat/test*') { throw 'Native Git reached' }
        throw 'Unexpected WSL installation'
    }
    try {
        Install-Overlord --engine=windows --branch=feat/test --install-dir="$env:TEMP\studio-test-$([guid]::NewGuid())"
        throw 'Did not reach Git'
    } catch {
        if ($_.Exception.Message -ne 'Native Git reached') { throw }
    }
    if ($script:calls.Count) { throw "Unexpected WSL or extension call: $script:calls" }
    Write-Host 'Native Windows skipped WSL.'
}
