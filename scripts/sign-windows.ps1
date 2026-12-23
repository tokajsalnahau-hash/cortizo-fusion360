<#
.SYNOPSIS
    Windows Code Signing Automation for Cortizo & IZOS CAD/CAM Studio (.exe / .msi)

.DESCRIPTION
    Supports two signing workflows:
      1) -Mode WorkshopSelfSigned : Creates & installs an internal enterprise .PFX certificate
         into Trusted Root Certification Authorities so workshop/office PCs bypass Windows SmartScreen.
      2) -Mode ProductionPublic   : Signs release .exe and .msi installers using EV/OV hardware token,
         a commercial .PFX, or Azure Trusted Signing with SHA-256 RFC 3161 timestamping.

.EXAMPLE
    .\scripts\sign-windows.ps1 -Mode WorkshopSelfSigned -Password "CortizoWorkshop2026!"
    .\scripts\sign-windows.ps1 -Mode ProductionPublic -UseAzureTrustedSigning -AzureEndpoint "https://weu.codesigning.azure.net" -AccountName "cortizo-signing" -ProfileName "cad-release"
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [ValidateSet("WorkshopSelfSigned", "ProductionPublic")]
    [string]$Mode = "WorkshopSelfSigned",

    [Parameter(Mandatory = $false)]
    [string]$BundleDir = "src-tauri\target\release\bundle",

    [Parameter(Mandatory = $false)]
    [string]$CertDir = "scripts\certs",

    [Parameter(Mandatory = $false)]
    [string]$SubjectName = "CN=Cortizo & IZOS Engineering Workshop, O=Cortizo CAD Studio, C=CZ",

    [Parameter(Mandatory = $false)]
    [string]$Password = "CortizoInternalCert2026!",

    [Parameter(Mandatory = $false)]
    [string]$ProductionPfxPath = "",

    [Parameter(Mandatory = $false)]
    [string]$TimestampUrl = "http://timestamp.digicert.com",

    [switch]$InstallToLocalRoot,
    [switch]$UseAzureTrustedSigning,
    [string]$AzureEndpoint = "https://weu.codesigning.azure.net",
    [string]$AccountName = "",
    [string]$ProfileName = ""
)

$ErrorActionPreference = "Stop"

function Find-SignTool {
    $cmd = Get-Command "signtool.exe" -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    $kitsRoot = "${env:ProgramFiles(x86)}\Windows Kits\10\bin"
    if (Test-Path $kitsRoot) {
        $candidate = Get-ChildItem -Path $kitsRoot -Recurse -Filter "signtool.exe" -ErrorAction SilentlyContinue |
            Where-Object { $_.FullName -match "x64\\signtool\.exe$" } |
            Sort-Object FullName -Descending |
            Select-Object -First 1
        if ($candidate) { return $candidate.FullName }
    }
    throw "signtool.exe not found. Install Windows 10/11 SDK (Signing Tools) and retry."
}

$artifacts = @()
if (Test-Path $BundleDir) {
    $artifacts = Get-ChildItem -Path $BundleDir -Recurse -Include *.exe, *.msi -File
}

if ($Mode -eq "WorkshopSelfSigned") {
    New-Item -ItemType Directory -Force -Path $CertDir | Out-Null
    $pfxPath = Join-Path $CertDir "Cortizo_Workshop_Internal.pfx"
    $cerPath = Join-Path $CertDir "Cortizo_Workshop_Internal.cer"

    $existing = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert |
        Where-Object { $_.Subject -eq $SubjectName } |
        Select-Object -First 1

    if (-not $existing) {
        Write-Host "[1/3] Generating internal workshop Code Signing certificate..." -ForegroundColor Cyan
        $existing = New-SelfSignedCertificate `
            -Type CodeSigningCert `
            -Subject $SubjectName `
            -KeyUsage DigitalSignature `
            -FriendlyName "Cortizo IZOS CAD Workshop Signing" `
            -CertStoreLocation "Cert:\CurrentUser\My" `
            -NotAfter (Get-Date).AddYears(5)
    }

    $securePwd = ConvertTo-SecureString -String $Password -Force -AsPlainText
    Export-PfxCertificate -Cert $existing -FilePath $pfxPath -Password $securePwd | Out-Null
    Export-Certificate -Cert $existing -FilePath $cerPath | Out-Null
    Write-Host "[2/3] Exported PFX ($pfxPath) and CER ($cerPath)." -ForegroundColor Green

    if ($InstallToLocalRoot) {
        Write-Host "Installing .cer to Trusted Root & Trusted Publishers (Admin required)..." -ForegroundColor Yellow
        Import-Certificate -FilePath $cerPath -CertStoreLocation "Cert:\LocalMachine\Root" | Out-Null
        Import-Certificate -FilePath $cerPath -CertStoreLocation "Cert:\LocalMachine\TrustedPublisher" | Out-Null
    } else {
        Write-Host "Deployment tip for workshop PCs (run as Admin on target machines):" -ForegroundColor DarkGray
        Write-Host "  certutil.exe -addstore Root `"$cerPath`"" -ForegroundColor Gray
        Write-Host "  certutil.exe -addstore TrustedPublisher `"$cerPath`"" -ForegroundColor Gray
    }

    if ($artifacts.Count -gt 0) {
        $signTool = Find-SignTool
        Write-Host "[3/3] Signing $($artifacts.Count) installer/binary artifact(s)..." -ForegroundColor Cyan
        foreach ($file in $artifacts) {
            & $signTool sign /fd SHA256 /f $pfxPath /p $Password /tr $TimestampUrl /td SHA256 /d "Cortizo & IZOS CAD/CAM Studio" $file.FullName
            if ($LASTEXITCODE -ne 0) { throw "signtool failed for $($file.Name)" }
            & $signTool verify /pa /all $file.FullName | Out-Null
            Write-Host "  Signed: $($file.FullName)" -ForegroundColor Green
        }
    } else {
        Write-Host "[3/3] No built .exe/.msi found yet under '$BundleDir'. Build first with 'npm run tauri build'." -ForegroundColor Yellow
    }
}
elseif ($Mode -eq "ProductionPublic") {
    if ($artifacts.Count -eq 0) {
        throw "No .exe or .msi installers found in '$BundleDir'. Run 'npm run tauri build' first."
    }

    if ($UseAzureTrustedSigning) {
        if ([string]::IsNullOrWhiteSpace($AccountName) -or [string]::IsNullOrWhiteSpace($ProfileName)) {
            throw "Specify -AccountName and -ProfileName for Azure Trusted Signing."
        }
        Write-Host "[Production] Signing via Azure Trusted Signing ($AzureEndpoint)..." -ForegroundColor Cyan
        foreach ($file in $artifacts) {
            azuresigntool sign `
                --endpoint $AzureEndpoint `
                --account-name $AccountName `
                --certificate-profile-name $ProfileName `
                --file-digest sha256 `
                --timestamp-rfc3161 $TimestampUrl `
                --description "Cortizo & IZOS CAD/CAM Studio" `
                $file.FullName
            if ($LASTEXITCODE -ne 0) { throw "Azure Trusted Signing failed for $($file.Name)" }
        }
    } else {
        $signTool = Find-SignTool
        Write-Host "[Production] Signing via signtool.exe ($TimestampUrl)..." -ForegroundColor Cyan
        foreach ($file in $artifacts) {
            if (-not [string]::IsNullOrWhiteSpace($ProductionPfxPath)) {
                & $signTool sign /fd SHA256 /f $ProductionPfxPath /p $Password /tr $TimestampUrl /td SHA256 /d "Cortizo & IZOS CAD/CAM Studio" $file.FullName
            } else {
                # Auto-selects installed OV/EV hardware token / SmartCard certificate
                & $signTool sign /a /fd SHA256 /tr $TimestampUrl /td SHA256 /d "Cortizo & IZOS CAD/CAM Studio" $file.FullName
            }
            if ($LASTEXITCODE -ne 0) { throw "Production signing failed for $($file.Name)" }
            & $signTool verify /pa $file.FullName
        }
    }
}
