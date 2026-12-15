<#
.SYNOPSIS
Installs SmartTranslate into Discord as a local Vencord dev install (Windows, PowerShell 5.1+).

.DESCRIPTION
Copies the bundled dist/ payload to %LOCALAPPDATA%\SmartTranslate, downloads the official
Vencord Installer CLI (pinned version and SHA-256) unless -InstallerPath is given, and runs
it with VENCORD_USER_DATA_DIR and VENCORD_DEV_INSTALL=1 scoped to that child process.

.PARAMETER PayloadDir
Folder that contains dist\patcher.js. Defaults to the folder of this script.

.PARAMETER TargetDir
Where the Vencord dev install lives. Defaults to %LOCALAPPDATA%\SmartTranslate.

.PARAMETER InstallerPath
Use a local VencordInstallerCli executable instead of downloading it.

.PARAMETER Branch
Discord branch passed to the Vencord installer: auto (default), stable, ptb or canary.
Always passed so the CLI never waits for an interactive selection.

.PARAMETER DryRun
Validate the payload and print the plan without modifying Discord or the filesystem.

.PARAMETER Uninstall
Unpatch Discord and remove the target directory.

.PARAMETER Force
Do not prompt before closing Discord or removing files.
#>
[CmdletBinding()]
param(
    [string]$PayloadDir = "",
    [string]$TargetDir = "",
    [string]$InstallerPath = "",
    [string]$Branch = "auto",
    [switch]$DryRun,
    [switch]$Uninstall,
    [switch]$Force
)

$ErrorActionPreference = "Stop"

# Windows PowerShell 5.1 leaves $PSScriptRoot empty inside param() defaults, so resolve it here.
if ([string]::IsNullOrWhiteSpace($PayloadDir)) {
    $PayloadDir = $PSScriptRoot
}

$script:CliVersion = "v1.5.2"
$script:CliSha256 = "cec1ec06df7a90604c8d89fc32cdd6b4aa5fc9e81890bfea14fbc2d03e071556"
$script:CliFileName = "VencordInstallerCli.exe"
$script:RequiredDistFiles = @("patcher.js", "renderer.js", "preload.js")

function Get-VencordInstallerCliUrl {
    return "https://github.com/Vencord/Installer/releases/download/$($script:CliVersion)/$($script:CliFileName)"
}

function Get-Sha256Hex {
    param([Parameter(Mandatory = $true)][string]$Path)

    $sha = [System.Security.Cryptography.SHA256]::Create()
    $stream = [System.IO.File]::OpenRead([System.IO.Path]::GetFullPath($Path))
    try {
        $bytes = $sha.ComputeHash($stream)
    } finally {
        $stream.Dispose()
        $sha.Dispose()
    }
    return ([System.BitConverter]::ToString($bytes) -replace "-", "").ToLowerInvariant()
}

function Get-VencordInstallerCli {
    param(
        [Parameter(Mandatory = $true)][string]$Destination,
        [Parameter(Mandatory = $true)][string]$Url,
        [Parameter(Mandatory = $true)][string]$ExpectedSha256
    )

    $destinationFull = [System.IO.Path]::GetFullPath($Destination)
    $parent = [System.IO.Path]::GetDirectoryName($destinationFull)
    if (-not [string]::IsNullOrWhiteSpace($parent) -and -not (Test-Path -LiteralPath $parent)) {
        New-Item -ItemType Directory -Path $parent -Force | Out-Null
    }
    if (Test-Path -LiteralPath $destinationFull) {
        Remove-Item -LiteralPath $destinationFull -Force
    }

    $previousProgress = $ProgressPreference
    $ProgressPreference = "SilentlyContinue"
    try {
        if ($PSVersionTable.PSVersion.Major -lt 6) {
            try {
                [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
            } catch {
                # Older runtimes already enable a modern default.
            }
        }
        Invoke-WebRequest -Uri $Url -OutFile $destinationFull -UseBasicParsing
    } catch {
        if (Test-Path -LiteralPath $destinationFull) {
            Remove-Item -LiteralPath $destinationFull -Force -ErrorAction SilentlyContinue
        }
        throw "Failed to download Vencord Installer CLI from ${Url}: $($_.Exception.Message)"
    } finally {
        $ProgressPreference = $previousProgress
    }

    $actual = Get-Sha256Hex -Path $destinationFull
    $expected = $ExpectedSha256.ToLowerInvariant()
    if ($actual -ne $expected) {
        Remove-Item -LiteralPath $destinationFull -Force -ErrorAction SilentlyContinue
        throw "SHA-256 mismatch for Vencord Installer CLI (expected $expected, got $actual). Aborting."
    }

    if ($env:OS -eq "Windows_NT" -and (Get-Command Unblock-File -ErrorAction SilentlyContinue)) {
        try {
            Unblock-File -LiteralPath $destinationFull -ErrorAction SilentlyContinue
        } catch {
            # Mark-of-the-Web is a Windows-only concern; never fail the install on it.
        }
    }

    return $destinationFull
}

function Get-TargetDirectory {
    param([string]$Requested)

    if (-not [string]::IsNullOrWhiteSpace($Requested)) {
        return [System.IO.Path]::GetFullPath($Requested)
    }
    if ([string]::IsNullOrWhiteSpace($env:LOCALAPPDATA)) {
        throw "LOCALAPPDATA is not set. Run this installer on Windows or pass -TargetDir."
    }
    return [System.IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA "SmartTranslate"))
}

function Assert-Payload {
    param([string]$Directory)

    if ([string]::IsNullOrWhiteSpace($Directory)) {
        throw "Payload directory is not set."
    }
    $dist = Join-Path ([System.IO.Path]::GetFullPath($Directory)) "dist"
    if (-not (Test-Path -LiteralPath $dist -PathType Container)) {
        throw "Missing payload directory $dist. Extract the whole SmartTranslate-Setup.zip first."
    }
    foreach ($name in $script:RequiredDistFiles) {
        $file = Join-Path $dist $name
        if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
            throw "Missing $name in $dist. Extract the whole SmartTranslate-Setup.zip first."
        }
    }
    return $dist
}

function Assert-Branch {
    param([string]$Value)

    if ([string]::IsNullOrWhiteSpace($Value)) {
        return
    }
    if ($Value -notin @("auto", "stable", "ptb", "canary")) {
        throw "Invalid -Branch '$Value'. Use auto, stable, ptb or canary."
    }
}

function Get-DiscordProcesses {
    # Test seam: unit tests must never close a developer's running Discord.
    if ($env:SMARTTRANSLATE_SKIP_DISCORD -eq "1") {
        return @()
    }
    return @(Get-Process -Name Discord -ErrorAction SilentlyContinue)
}

function Stop-DiscordIfRunning {
    param([bool]$ForceClose)

    $processes = Get-DiscordProcesses
    if ($processes.Count -eq 0) {
        return $null
    }

    $exePath = $null
    foreach ($process in $processes) {
        try {
            if (-not [string]::IsNullOrWhiteSpace($process.Path)) {
                $exePath = $process.Path
                break
            }
        } catch {
            # Accessing Path can fail for protected processes; try the next one.
        }
    }

    if (-not $ForceClose) {
        $answer = Read-Host "Discord is running. Close it and continue? [y/N]"
        if ($answer -notmatch '^(?i)y') {
            throw "Discord is running. Close Discord and run the installer again."
        }
    }

    Write-Host "Closing Discord..."
    foreach ($process in $processes) {
        Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    }

    $deadline = (Get-Date).AddSeconds(15)
    while ((Get-DiscordProcesses).Count -gt 0 -and (Get-Date) -lt $deadline) {
        Start-Sleep -Milliseconds 250
    }
    if ((Get-DiscordProcesses).Count -gt 0) {
        throw "Discord did not close. Close it manually and try again."
    }

    return $exePath
}

function Restore-Discord {
    param([string]$ExePath)

    if ([string]::IsNullOrWhiteSpace($ExePath)) {
        return
    }
    try {
        Start-Process -FilePath $ExePath | Out-Null
        Write-Host "Discord relaunched."
    } catch {
        Write-Warning "Open Discord manually."
    }
}

function Get-InstallerCli {
    param(
        [string]$ExplicitPath,
        [string]$TempDir
    )

    if (-not [string]::IsNullOrWhiteSpace($ExplicitPath)) {
        $full = [System.IO.Path]::GetFullPath($ExplicitPath)
        if (-not (Test-Path -LiteralPath $full -PathType Leaf)) {
            throw "Vencord Installer CLI not found at $full"
        }
        Write-Host "Using Vencord Installer CLI: $full"
        return $full
    }

    $destination = Join-Path $TempDir $script:CliFileName
    Write-Host "Downloading Vencord Installer CLI $($script:CliVersion)..."
    $path = Get-VencordInstallerCli -Destination $destination -Url (Get-VencordInstallerCliUrl) -ExpectedSha256 $script:CliSha256
    Write-Host "Verified Vencord Installer CLI SHA-256."
    return $path
}

function Invoke-VencordCli {
    param(
        [string]$CliPath,
        [string]$DataDir,
        [string[]]$CliArgs
    )

    $oldUserData = [Environment]::GetEnvironmentVariable("VENCORD_USER_DATA_DIR", "Process")
    $oldDevInstall = [Environment]::GetEnvironmentVariable("VENCORD_DEV_INSTALL", "Process")
    $exitCode = 0
    try {
        [Environment]::SetEnvironmentVariable("VENCORD_USER_DATA_DIR", $DataDir, "Process")
        [Environment]::SetEnvironmentVariable("VENCORD_DEV_INSTALL", "1", "Process")
        & $CliPath @CliArgs
        $exitCode = $LASTEXITCODE
    } finally {
        [Environment]::SetEnvironmentVariable("VENCORD_USER_DATA_DIR", $oldUserData, "Process")
        [Environment]::SetEnvironmentVariable("VENCORD_DEV_INSTALL", $oldDevInstall, "Process")
    }

    if ($null -eq $exitCode) {
        $exitCode = 0
    }
    if ($exitCode -ne 0) {
        throw "Vencord Installer CLI failed with exit code $exitCode."
    }
}

function Copy-PayloadToTarget {
    param(
        [string]$SourceDist,
        [string]$TargetDir
    )

    $distTarget = Join-Path $TargetDir "dist"
    $createdTarget = $false
    if (-not (Test-Path -LiteralPath $TargetDir)) {
        New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null
        $createdTarget = $true
    }

    $staging = Join-Path $TargetDir ("dist.new." + [guid]::NewGuid().ToString("N"))
    $backup = $null
    try {
        Copy-Item -LiteralPath $SourceDist -Destination $staging -Recurse -Force
        [System.IO.File]::WriteAllText((Join-Path $staging "package.json"), "{}", [System.Text.UTF8Encoding]::new($false))

        if (Test-Path -LiteralPath $distTarget) {
            $backup = Join-Path $TargetDir ("dist.old." + [guid]::NewGuid().ToString("N"))
            Move-Item -LiteralPath $distTarget -Destination $backup
        }
        Move-Item -LiteralPath $staging -Destination $distTarget

        return @{
            Dist = $distTarget
            Backup = $backup
            CreatedTarget = $createdTarget
        }
    } catch {
        if (Test-Path -LiteralPath $staging) {
            Remove-Item -LiteralPath $staging -Recurse -Force -ErrorAction SilentlyContinue
        }
        if ($null -ne $backup -and (Test-Path -LiteralPath $backup) -and -not (Test-Path -LiteralPath $distTarget)) {
            Move-Item -LiteralPath $backup -Destination $distTarget -ErrorAction SilentlyContinue
        }
        if ($createdTarget -and (Test-Path -LiteralPath $TargetDir)) {
            if (@(Get-ChildItem -LiteralPath $TargetDir -Force).Count -eq 0) {
                Remove-Item -LiteralPath $TargetDir -Force -ErrorAction SilentlyContinue
            }
        }
        throw
    }
}

function Restore-Install {
    param([hashtable]$State)

    $target = Split-Path -Parent $State.Dist
    if ($null -ne $State.Backup -and (Test-Path -LiteralPath $State.Backup)) {
        if (Test-Path -LiteralPath $State.Dist) {
            Remove-Item -LiteralPath $State.Dist -Recurse -Force
        }
        Move-Item -LiteralPath $State.Backup -Destination $State.Dist
    } elseif ($State.CreatedTarget -and (Test-Path -LiteralPath $State.Dist)) {
        Remove-Item -LiteralPath $State.Dist -Recurse -Force
    }

    if ($State.CreatedTarget -and (Test-Path -LiteralPath $target)) {
        if (@(Get-ChildItem -LiteralPath $target -Force).Count -eq 0) {
            Remove-Item -LiteralPath $target -Force -ErrorAction SilentlyContinue
        }
    }
}

function Invoke-Main {
    param(
        [string]$PayloadDir,
        [string]$TargetDir,
        [string]$InstallerPath,
        [string]$Branch,
        [bool]$DryRun,
        [bool]$Uninstall,
        [bool]$Force
    )

    Assert-Branch -Value $Branch
    if ([string]::IsNullOrWhiteSpace($Branch)) {
        $Branch = "auto"
    }
    $target = Get-TargetDirectory -Requested $TargetDir

    if ($Uninstall) {
        if ($DryRun) {
            Write-Host "Dry run: would run VencordInstallerCli --uninstall --branch $Branch and remove $target."
            return 0
        }

        $discordExe = Stop-DiscordIfRunning -ForceClose $Force
        $tempDir = Join-Path ([System.IO.Path]::GetTempPath()) ("SmartTranslate-Setup-" + [guid]::NewGuid().ToString("N"))
        New-Item -ItemType Directory -Path $tempDir -Force | Out-Null
        try {
            $cli = Get-InstallerCli -ExplicitPath $InstallerPath -TempDir $tempDir
            Write-Host "Uninstalling SmartTranslate from Discord..."
            Invoke-VencordCli -CliPath $cli -DataDir $target -CliArgs @("--uninstall", "--branch", $Branch)
        } catch {
            Restore-Discord -ExePath $discordExe
            throw
        } finally {
            if (Test-Path -LiteralPath $tempDir) {
                Remove-Item -LiteralPath $tempDir -Recurse -Force -ErrorAction SilentlyContinue
            }
        }

        if (Test-Path -LiteralPath $target) {
            Remove-Item -LiteralPath $target -Recurse -Force
        }
        Restore-Discord -ExePath $discordExe
        Write-Host "SmartTranslate uninstalled."
        return 0
    }

    $sourceDist = Assert-Payload -Directory $PayloadDir

    if ($DryRun) {
        Write-Host "Dry run: no changes will be made."
        Write-Host "  Payload: $sourceDist"
        Write-Host "  Target:  $target\dist"
        Write-Host "  Branch:  $Branch"
        if (-not [string]::IsNullOrWhiteSpace($InstallerPath)) {
            Write-Host "  Vencord Installer CLI: $InstallerPath"
        } else {
            Write-Host "  Vencord Installer CLI: download $($script:CliVersion) from GitHub and verify SHA-256 $($script:CliSha256)"
        }
        Write-Host "  Would run VencordInstallerCli --install --branch $Branch with VENCORD_DEV_INSTALL=1"
        return 0
    }

    $discordExe = Stop-DiscordIfRunning -ForceClose $Force
    $tempDir = Join-Path ([System.IO.Path]::GetTempPath()) ("SmartTranslate-Setup-" + [guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $tempDir -Force | Out-Null
    $state = $null

    try {
        $cli = Get-InstallerCli -ExplicitPath $InstallerPath -TempDir $tempDir
        $state = Copy-PayloadToTarget -SourceDist $sourceDist -TargetDir $target

        $cliArgs = @("--install", "--branch", $Branch)

        Write-Host "Patching Discord with SmartTranslate (dev install at $target, branch $Branch)..."
        Invoke-VencordCli -CliPath $cli -DataDir $target -CliArgs $cliArgs

        if ($null -ne $state.Backup -and (Test-Path -LiteralPath $state.Backup)) {
            Remove-Item -LiteralPath $state.Backup -Recurse -Force -ErrorAction SilentlyContinue
        }

        $version = "unknown"
        $versionFile = Join-Path $PayloadDir "VERSION"
        if (Test-Path -LiteralPath $versionFile -PathType Leaf) {
            $version = (Get-Content -LiteralPath $versionFile -Raw).Trim()
        }
        $info = [ordered]@{
            version = $version
            installedAt = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
            targetDir = $target
            cliVersion = $script:CliVersion
        }
        $json = ($info | ConvertTo-Json) + "`n"
        [System.IO.File]::WriteAllText((Join-Path $target "install.json"), $json, [System.Text.UTF8Encoding]::new($false))

        Restore-Discord -ExePath $discordExe
        Write-Host ""
        Write-Host "SmartTranslate $version installed in $target"
        Write-Host "Next steps:"
        Write-Host "  1. Open Discord -> Settings -> Vencord -> Plugins."
        Write-Host "  2. Enable SmartTranslate, paste your API key and click Test connection."
        return 0
    } catch {
        if ($null -ne $state) {
            Restore-Install -State $state
        }
        Restore-Discord -ExePath $discordExe
        throw
    } finally {
        if (Test-Path -LiteralPath $tempDir) {
            Remove-Item -LiteralPath $tempDir -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
}

if ($MyInvocation.InvocationName -ne ".") {
    try {
        $exitCode = Invoke-Main -PayloadDir $PayloadDir -TargetDir $TargetDir -InstallerPath $InstallerPath `
            -Branch $Branch -DryRun $DryRun.IsPresent -Uninstall $Uninstall.IsPresent -Force $Force.IsPresent
        exit $exitCode
    } catch {
        Write-Host ""
        Write-Host ("ERROR: " + $_.Exception.Message) -ForegroundColor Red
        exit 1
    }
}
