; GramBasket Employee NSIS Custom Hook
; Ensures any running instance is closed, previous versions are cleanly uninstalled,
; and old installer/app executables are removed before installing the new version.

!macro customInit
  ; Gracefully terminate any running GramBasket Employee executable so files aren't locked
  nsExec::ExecToLog 'taskkill /F /IM "GramBasket Employee.exe" /T'

  ; Remove any previously installed user-scope or machine-scope version cleanly before installing
  ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.grambasket.employee" "QuietUninstallString"
  ${If} $R0 == ""
    ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.grambasket.employee" "UninstallString"
  ${EndIf}
  ${If} $R0 != ""
    ExecWait '$R0 /S'
  ${EndIf}

  ReadRegStr $R1 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.grambasket.employee" "QuietUninstallString"
  ${If} $R1 == ""
    ReadRegStr $R1 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.grambasket.employee" "UninstallString"
  ${EndIf}
  ${If} $R1 != ""
    ExecWait '$R1 /S'
  ${EndIf}
!macroend

!macro customInstall
  ; Clean out any leftover previous installers stored in TEMP/Downloads update cache
  RMDir /r "$LOCALAPPDATA\Programs\gbt-employee\old"
  Delete "$DESKTOP\GramBasket Employee (old).lnk"
!macroend
