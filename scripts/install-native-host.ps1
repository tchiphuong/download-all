param(
  [Parameter(Mandatory = $true)]
  [string]$ExtensionId
)

$hostName = 'com.socialvault.helper'
$manifestPath = 'e:\Coding\download-all\native-host\com.socialvault.helper.json'
$batPath = 'e:\Coding\download-all\native-host\host.bat'

$manifest = @{
  name = $hostName
  description = 'SocialVault Native Host (yt-dlp MP3/MP4)'
  path = $batPath
  type = 'stdio'
  allowed_origins = @("chrome-extension://$ExtensionId/")
} | ConvertTo-Json -Depth 3

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($manifestPath, $manifest, $utf8NoBom)

$regPaths = @(
  "HKCU:\Software\Google\Chrome\NativeMessagingHosts\$hostName",
  "HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\$hostName",
  "HKCU:\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\$hostName"
)

foreach ($regPath in $regPaths) {
  New-Item -Path $regPath -Force | Out-Null
  Set-ItemProperty -Path $regPath -Name '(Default)' -Value $manifestPath
}

Write-Output "Đã đăng ký Native Messaging Host thành công cho Extension ID: $ExtensionId"
