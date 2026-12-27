# Đăng ký SocialVault Local Helper tự chạy ngầm khi mở Windows
$startupDir = [Environment]::GetFolderPath('Startup')
$shortcutPath = Join-Path $startupDir 'SocialVaultHelper.lnk'
$targetVbs = 'e:\Coding\download-all\scripts\start-helper-hidden.vbs'

$wshShell = New-Object -ComObject WScript.Shell
$shortcut = $wshShell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = 'wscript.exe'
$shortcut.Arguments = "`"$targetVbs`""
$shortcut.WorkingDirectory = 'e:\Coding\download-all'
$shortcut.Description = 'SocialVault Local Helper (yt-dlp MP3/MP4)'
$shortcut.Save()

Write-Output "Đã tạo Startup shortcut tại: $shortcutPath"
