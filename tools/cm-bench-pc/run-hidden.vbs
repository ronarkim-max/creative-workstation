' CM-07 bench: run run-bench.ps1 with no window. Arguments are passed through, e.g.
'   wscript run-hidden.vbs -Tasks B01,B02,B09 -Reps 1
' Output: logs\last-run.txt and logs\cm-bench-<time>\summary.md
Set fso = CreateObject("Scripting.FileSystemObject")
here = fso.GetParentFolderName(WScript.ScriptFullName)
args = ""
For Each a In WScript.Arguments
  args = args & " " & a
Next
cmd = "powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & here & "\run-bench.ps1""" & args
CreateObject("WScript.Shell").Run cmd, 0, False
