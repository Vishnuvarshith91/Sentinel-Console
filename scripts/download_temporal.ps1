$version = "1.8.0"
$url = "https://github.com/temporalio/cli/releases/download/v$version/temporal_cli_${version}_windows_amd64.zip"
$outputZip = Join-Path $PSScriptRoot "temporal_cli.zip"
$targetDir = Join-Path $PSScriptRoot "..\temporal-cli"

Write-Host "Downloading Temporal CLI version $version from GitHub..."
Write-Host "URL: $url"

try {
    # Download the ZIP
    Invoke-WebRequest -Uri $url -OutFile $outputZip -UseBasicParsing
    
    # Ensure target directory exists
    if (!(Test-Path $targetDir)) {
        New-Item -ItemType Directory -Path $targetDir | Out-Null
    }
    
    Write-Host "Extracting archive to: $targetDir"
    Expand-Archive -Path $outputZip -DestinationPath $targetDir -Force
    
    Write-Host "Cleaning up temporary files..."
    Remove-Item -Path $outputZip -Force
    
    Write-Host "Temporal CLI installed successfully in: $targetDir"
} catch {
    Write-Error "Failed to install Temporal CLI: $_"
}
