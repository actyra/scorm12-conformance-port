<#
  Keeps IE-engine page content in the main (64-bit) iexplore process so the 64-bit Java plugin
  (jp2iexp.dll, the only one installed) can load the suite's applets. Without it, Edge IE mode
  renders pages in 32-bit IEXPLORE.EXE processes where no Java plugin is registered.
    HKCU\Software\Microsoft\Internet Explorer\Main  TabProcGrowth = 0 (DWORD)
  The prior value is recorded in state-tabproc.json; revert-iemode.ps1 restores it.
#>
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$stateFile = Join-Path $here 'state-tabproc.json'
$key = 'HKCU:\Software\Microsoft\Internet Explorer\Main'

if (Test-Path $stateFile) {
  Write-Output "state-tabproc.json already exists; refusing to overwrite the recorded original state."
  exit 1
}
$prop = Get-ItemProperty -Path $key -Name TabProcGrowth -ErrorAction SilentlyContinue
$before = [ordered]@{
  recordedAt = (Get-Date).ToString('o')
  keyExisted = (Test-Path $key)
  existed = ($null -ne $prop)
  value = $(if ($null -ne $prop) { $prop.TabProcGrowth } else { $null })
  kind = $(if ($null -ne $prop) { (Get-Item $key).GetValueKind('TabProcGrowth').ToString() } else { $null })
}
$before | ConvertTo-Json | Set-Content -Path $stateFile -Encoding UTF8

if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
New-ItemProperty -Path $key -Name TabProcGrowth -PropertyType DWord -Value 0 -Force | Out-Null
Write-Output ("TabProcGrowth set to 0 (before: existed={0} value={1})" -f $before.existed, $before.value)
