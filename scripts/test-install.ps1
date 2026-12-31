& {
    # Windows PowerShell smoke tests. No package installation or WSL changes.
    $ErrorActionPreference = 'Stop'
    # Run from the repository root using the same loader as the remote command.
    Get-Content -Raw .\install.ps1 | Invoke-Expression
    function Invoke-RestMethod { Get-Content -Raw .\install.sh }
    Install-Overlord --help
    foreach ($option in '--engine=invalid','--port=0','--port=65536','--install-dir=relative','--data-dir=relative') {
        $rejected = $false
        try { Install-Overlord $option } catch { $rejected = $true }
        if (!$rejected) { throw "Accepted invalid option $option" }
    }
    $script:calls = @()
    $script:hasUbuntu = $false
    function code.cmd {
        $script:calls += "code $args"
        $global:LASTEXITCODE = 0
    }
    function wsl.exe {
        $script:calls += "wsl $args"
        $global:LASTEXITCODE = 0
        if ($args[0] -eq '--list' -and $script:hasUbuntu) { "U`0b`0u`0n`0t`0u`0" }
        if ($args -contains 'uname') { '6.6-microsoft-standard-WSL2' }
        if ($args -contains 'wslpath') { '/mnt/c/tmp/install.sh' }
    }
    function Start-Process {
        $script:calls += "setup $args"
        @{ ExitCode = 0 }
    }
    Install-Overlord --engine=wsl
    if (!($script:calls -like 'setup wsl.exe *--install -d Ubuntu*')) { throw 'Missing WSL setup' }
    $script:hasUbuntu = $true
    $script:calls = @()
    Install-Overlord --engine=wsl --install-dir=/home/example/Studio --test --start
    if ($script:calls -like 'setup *') { throw 'Reinstalled Ubuntu' }
    if (!($script:calls -like 'wsl *bash /mnt/c/tmp/install.sh --engine=wsl --install-dir=/home/example/Studio --test --start')) {
        throw "Options not forwarded: $script:calls"
    }
    Write-Host 'PowerShell options and both WSL branches passed.'
    $script:calls = @()
    function git.exe { throw 'Unexpected clone' }
    function uv.exe { throw 'Unexpected Python install' }
    function Start-Process {
        if ($args[0] -eq 'git.exe') { throw 'Native Git reached' }
        throw 'Unexpected WSL installation'
    }
    try {
        Install-Overlord --engine=windows --install-dir="$env:TEMP\studio-test-$([guid]::NewGuid())"
        throw 'Did not reach Git'
    } catch {
        if ($_.Exception.Message -ne 'Native Git reached') { throw }
    }
    if ($script:calls.Count) { throw "Unexpected WSL or extension call: $script:calls" }
    Write-Host 'Native Windows skipped WSL.'
}
