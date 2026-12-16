Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
WshShell.Run "cmd /c node server.js", 0, False
WScript.Sleep 1200
WshShell.Run "msedge.exe --app=http://127.0.0.1:4321 --window-size=465,265 --window-position=1420,40", 1, False
