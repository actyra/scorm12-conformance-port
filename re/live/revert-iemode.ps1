<#
  Restores exactly the state recorded by setup-iemode.ps1 (state-before.json):
  Edge IE-mode policy values and the Java exception site entry.
  Requires an elevated shell (HKLM write).
#>
param(
  [string]$Site = 'file:///H:/'
)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$stateFile = Join-Path $here 'state-before.json'
$polKey = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge'
$sitesFile = Join-Path $env:USERPROFILE 'AppData\LocalLow\Sun\Java\Deployment\security\exception.sites'

# TabProcGrowth (set by set-tabprocgrowth.ps1), restored independently of the main state.
$tabState = Join-Path $here 'state-tabproc.json'
if (Test-Path $tabState) {
  $t = Get-Content $tabState -Raw | ConvertFrom-Json
  $ieKey = 'HKCU:\Software\Microsoft\Internet Explorer\Main'
  if ($t.existed) {
    New-ItemProperty -Path $ieKey -Name TabProcGrowth -PropertyType $t.kind -Value $t.value -Force | Out-Null
  } else {
    Remove-ItemProperty -Path $ieKey -Name TabProcGrowth -ErrorAction SilentlyContinue
  }
  Remove-Item $tabState
  Write-Output "TabProcGrowth restored (existed before: $($t.existed))."
}

# Local Machine Zone Lockdown override (set by set-localmachine-unlock.ps1).
$lockState = Join-Path $here 'state-lockdown.json'
if (Test-Path $lockState) {
  $l = Get-Content $lockState -Raw | ConvertFrom-Json
  $lockKey = 'HKCU:\Software\Microsoft\Internet Explorer\Main\FeatureControl\FEATURE_LOCALMACHINE_LOCKDOWN'
  if ($l.existed) {
    New-ItemProperty -Path $lockKey -Name 'iexplore.exe' -PropertyType $l.kind -Value $l.value -Force | Out-Null
  } else {
    Remove-ItemProperty -Path $lockKey -Name 'iexplore.exe' -ErrorAction SilentlyContinue
    if (-not $l.keyExisted -and (Test-Path $lockKey)) {
      $left = (Get-Item $lockKey).GetValueNames().Count + (Get-ChildItem $lockKey).Count
      if ($left -eq 0) { Remove-Item -Path $lockKey }
    }
  }
  Remove-Item $lockState
  Write-Output "Local machine lockdown override restored (existed before: $($l.existed))."
}

if (-not (Test-Path $stateFile)) {
  Write-Output "No state-before.json; nothing recorded to restore."
  exit 1
}
$before = Get-Content $stateFile -Raw | ConvertFrom-Json

# Edge policies: put back the original value, or remove the value if it did not exist.
if (Test-Path $polKey) {
  foreach ($p in $before.policies.PSObject.Properties) {
    if ($null -eq $p.Value) {
      Remove-ItemProperty -Path $polKey -Name $p.Name -ErrorAction SilentlyContinue
    } else {
      New-ItemProperty -Path $polKey -Name $p.Name -PropertyType DWord -Value ([int]$p.Value) -Force | Out-Null
    }
  }
  if (-not $before.policyKeyExisted) {
    $left = (Get-Item $polKey).GetValueNames().Count + (Get-ChildItem $polKey).Count
    if ($left -eq 0) { Remove-Item -Path $polKey }
  }
}

# Java exception site: remove only the line setup added.
if ((Test-Path $sitesFile) -and -not $before.siteAlreadyListed) {
  $rest = @(Get-Content $sitesFile | Where-Object { $_.Trim() -ne $Site })
  if ($rest.Count -eq 0 -and -not $before.sitesFileExisted) {
    Remove-Item $sitesFile
  } else {
    Set-Content -Path $sitesFile -Value $rest -Encoding ASCII
  }
}

Remove-Item $stateFile
Write-Output "Restored. Edge policy key present: $(Test-Path $polKey); exception.sites present: $(Test-Path $sitesFile)"
