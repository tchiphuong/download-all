Set objShell = CreateObject("WScript.Shell")
objShell.CurrentDirectory = "e:\Coding\download-all"
objShell.Run "node.exe ""e:\Coding\download-all\server\localHelper.mjs""", 0, False
