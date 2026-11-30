<#
  Enables running the original ADL SCORM 1.2 Test Suite (Java applets) in Microsoft Edge IE mode.
  Changes (all recorded first in state-before.json so revert-iemode.ps1 restores exactly):
    1. HKLM\SOFTWARE\Policies\Microsoft\Edge
         InternetExplorerIntegrationLevel            = 1  (IE mode on)
         InternetExplorerIntegrationLocalFileAllowed = 1  (file:// pages may open in IE mode)
         InternetExplorerIntegrationReloadInIEModeAllowed = 1 (the "Reload in IE mode" button)
    2. Java exception site list (%USERPROFILE%\AppData\LocalLow\Sun\Java\Deployment\security\exception.sites)
         + file:///H:/   so the 2001-signed testsuite.jar is allowed to run (after a prompt)
  Requires an elevated shell (HKLM write).
#>
param(
  [string]$Site = 'file:///H:/'
)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$stateFile = Join-Path $here 'state-before.json'
$polKey = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge'
$policies = [ordered]@{
  InternetExplorerIntegrationLevel = 1
  InternetExplorerIntegrationLocalFileAllowed = 1
  InternetExplorerIntegrationReloadInIEModeAllowed = 1
}
$secDir = Join-Path $env:USERPROFILE 'AppData\LocalLow\Sun\Java\Deployment\security'
$sitesFile = Join-Path $secDir 'exception.sites'

if (Test-Path $stateFile) {
  Write-Output "state-before.json already exists; refusing to overwrite the recorded original state. Run revert-iemode.ps1 first."
  exit 1
}

# 1. Record the original state.
$before = [ordered]@{
  recordedAt = (Get-Date).ToString('o')
  policyKeyExisted = (Test-Path $polKey)
  policies = [ordered]@{}
  sitesFileExisted = (Test-Path $sitesFile)
  siteAlreadyListed = $false
}
foreach ($name in $policies.Keys) {
  $v = $null
  if (Test-Path $polKey) { $v = (Get-ItemProperty -Path $polKey -Name $name -ErrorAction SilentlyContinue).$name }
  $before.policies[$name] = $v
}
if (Test-Path $sitesFile) {
  $before.siteAlreadyListed = [bool](Get-Content $sitesFile | Where-Object { $_.Trim() -eq $Site })
}
$before | ConvertTo-Json -Depth 4 | Set-Content -Path $stateFile -Encoding UTF8

# 2. Edge policies.
if (-not (Test-Path $polKey)) { New-Item -Path $polKey -Force | Out-Null }
foreach ($name in $policies.Keys) {
  New-ItemProperty -Path $polKey -Name $name -PropertyType DWord -Value $policies[$name] -Force | Out-Null
}

# 3. Java exception site.
if (-not (Test-Path $secDir)) { New-Item -ItemType Directory -Path $secDir -Force | Out-Null }
if (-not $before.siteAlreadyListed) { Add-Content -Path $sitesFile -Value $Site -Encoding ASCII }

Write-Output "Recorded original state to $stateFile"
Get-ItemProperty -Path $polKey | Select-Object InternetExplorerIntegration* | Format-List | Out-String | Write-Output
Write-Output "exception.sites:"
Get-Content $sitesFile | Write-Output
