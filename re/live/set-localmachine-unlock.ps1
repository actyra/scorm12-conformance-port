<#
  Lets IE-engine pages opened from local files run script and ActiveX (the Java applet tag),
  i.e. Internet Options > Advanced > "Allow active content to run in files on My Computer".
  Edge IE mode applies Local Machine Zone Lockdown to file:// pages but shows no info bar to
  unblock it, so the suite's framesets never run their onload script.
    HKCU\Software\Microsoft\Internet Explorer\Main\FeatureControl\FEATURE_LOCALMACHINE_LOCKDOWN
      iexplore.exe = 0 (DWORD)   (the HKLM default is 1)
  The prior value is recorded in state-lockdown.json; revert-iemode.ps1 restores it.
#>
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$stateFile = Join-Path $here 'state-lockdown.json'
$key = 'HKCU:\Software\Microsoft\Internet Explorer\Main\FeatureControl\FEATURE_LOCALMACHINE_LOCKDOWN'
$name = 'iexplore.exe'

if (Test-Path $stateFile) {
  Write-Output "state-lockdown.json already exists; refusing to overwrite the recorded original state."
  exit 1
}
$keyExisted = Test-Path $key
$prop = if ($keyExisted) { Get-ItemProperty -Path $key -Name $name -ErrorAction SilentlyContinue } else { $null }
$before = [ordered]@{
  recordedAt = (Get-Date).ToString('o')
  keyExisted = $keyExisted
  existed = ($null -ne $prop)
  value = $(if ($null -ne $prop) { $prop.$name } else { $null })
  kind = $(if ($null -ne $prop) { (Get-Item $key).GetValueKind($name).ToString() } else { $null })
}
$before | ConvertTo-Json | Set-Content -Path $stateFile -Encoding UTF8

if (-not $keyExisted) { New-Item -Path $key -Force | Out-Null }
New-ItemProperty -Path $key -Name $name -PropertyType DWord -Value 0 -Force | Out-Null
Write-Output ("FEATURE_LOCALMACHINE_LOCKDOWN\{0} set to 0 (before: keyExisted={1} existed={2} value={3})" -f $name, $keyExisted, $before.existed, $before.value)
