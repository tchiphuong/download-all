# Gỡ SocialVault Local Helper khỏi Windows Startup
$startupDir = [Environment]::GetFolderPath('Startup')
$shortcutPath = Join-Path $startupDir 'SocialVaultHelper.lnk'

if (Test-Path $shortcutPath) {
  Remove-Item $shortcutPath -Force
  Write-Output "Đã gỡ Startup shortcut: $shortcutPath"
} else {
  Write-Output "Không tìm thấy Startup shortcut."
}
