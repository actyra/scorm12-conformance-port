# Running the Original ADL SCORM 1.2 Test Suite 1.2.7 in Microsoft Edge IE Mode

A how-to for Windows 10 and 11. Written from a working setup verified on November 30, 2026.

## 1. What this does and why it is needed

The ADL SCORM Version 1.2 Conformance Test Suite 1.2.7 (Self Test) dates from 2001. Its Sharable Content Object (SCO) Run-Time Environment test is a Java applet (`testsuite.jar`, class `org.adl.testsuite.rte.sco.SCORTEDriver`) that acts as the LMS API adapter, and its pages talk to the applet through Internet Explorer and the Java browser plug-in. Modern browsers no longer run Java applets, and Internet Explorer 11 is retired on Windows 11.

Microsoft Edge's Internet Explorer mode still contains the IE11 engine and can still load the Java 8 plug-in. Four settings make the suite work there. Each one fixes a specific symptom, and each is listed below with that symptom and a way to confirm the fix.

## 2. Requirements

| Item | What was used in the verified setup |
|---|---|
| Windows | Windows 11 Home (build 26300), 64-bit |
| Microsoft Edge | Version 158.0.4370.45 |
| Java runtime with the browser plug-in | Oracle JRE 1.8.0_491, 64-bit (`C:\Program Files\Java\jre1.8.0_491`). Only Oracle's Java 8 still ships the IE plug-in (`jp2iexp.dll`); OpenJDK builds such as Temurin do not. Oracle Java 8 is under Oracle's license terms, so confirm you may use it. |
| The suite | Installed from `CTS1_2_7STSetup.exe` to `H:\ADL\TestSuite1_2_7`. The JRE 1.3.1 installer that ships with the suite is not needed. |
| Account rights | Administrator rights for one step (the Edge policies are machine-wide). |

The helper scripts named below are in `re/live/` of this project. Every script records the original values first, in a `state-*.json` file next to it, so `revert-iemode.ps1` can put back exactly what was there before.

## 3. The four settings

### Setting 1: Allow Edge to open local files in IE mode

**Symptom without it:** the suite's pages open in normal Edge (Chromium), where the applet tag does nothing.

**Change:** Edge machine policies under `HKLM\SOFTWARE\Policies\Microsoft\Edge` (DWORD values):

```
InternetExplorerIntegrationLevel                 = 1   (IE mode on)
InternetExplorerIntegrationLocalFileAllowed      = 1   (file:// pages may open in IE mode)
InternetExplorerIntegrationReloadInIEModeAllowed = 1   (the "Reload in IE mode" button)
```

The same script also adds a Java exception site entry (see Setting 4). Run it in an **elevated** PowerShell, and pass the folder that holds your suite:

```
powershell -NoProfile -ExecutionPolicy Bypass -File re\live\setup-iemode.ps1 -Site file:///H:/
```

**Confirm:** `edge://policy` lists the three values.

### Setting 2: Keep IE-mode pages in the 64-bit process

**Symptom without it:** the page asks to allow ActiveX, you allow it, and the left (instructions) frame of the SCO test still never appears. No `jp2launcher.exe` process starts.

**Cause:** Edge IE mode renders pages in 32-bit `IEXPLORE.EXE` processes (under `C:\Program Files (x86)\Internet Explorer\`). A 64-bit JRE registers its plug-in for 64-bit processes only, so the 32-bit page process finds no Java.

**Change:** `HKCU\Software\Microsoft\Internet Explorer\Main`, DWORD `TabProcGrowth = 0`. Page content then stays in the 64-bit `C:\Program Files\Internet Explorer\iexplore.exe`.

```
powershell -NoProfile -ExecutionPolicy Bypass -File re\live\set-tabprocgrowth.ps1
```

**Confirm:** after restarting Edge and opening a suite page, only the 64-bit `iexplore.exe` runs:

```
Get-CimInstance Win32_Process -Filter "Name='iexplore.exe'" | Select-Object ProcessId, ExecutablePath
```

Alternative not tested here: install a 32-bit Oracle JRE 8 instead of changing this value.

### Setting 3: Let local pages run script

**Symptom without it:** the SCO test page shows its top banner, but the two lower frames stay blank, and **no** "Allow blocked content" bar appears.

**Cause:** IE's Local Machine Zone Lockdown blocks script in `file://` pages. Standalone IE showed an information bar to unblock it; Edge IE mode blocks silently. The suite's framesets fill their lower frames from an `onload` script, so nothing loads.

**Change:** `HKCU\Software\Microsoft\Internet Explorer\Main\FeatureControl\FEATURE_LOCALMACHINE_LOCKDOWN`, DWORD `iexplore.exe = 0`. This is the setting behind Internet Options, Advanced, "Allow active content to run in files on My Computer".

```
powershell -NoProfile -ExecutionPolicy Bypass -File re\live\set-localmachine-unlock.ps1
```

**Confirm:** a one-line test page whose script changes `document.title` shows the new title when opened in IE mode. In the verified setup the title stayed unchanged before this setting and changed after it.

### Setting 4: Java exception site for the suite's folder

**Why:** `testsuite.jar` is signed with MD5withRSA, which Java 8 rejects, so the applet is treated as unsigned. Java's default security level blocks unsigned applets unless their location is on the Exception Site List.

**Change:** one line in `%USERPROFILE%\AppData\LocalLow\Sun\Java\Deployment\security\exception.sites` (added by `setup-iemode.ps1` in Setting 1):

```
file:///H:/
```

**What was and was not proven:** with this entry in place the suite's applet ran. A test page stored on a different drive, outside the listed folder, was blocked with "Application Blocked by Java Security", which is consistent with the entry doing its job. The setup was not re-run without the entry, so its necessity was not isolated. Use the drive or folder that holds your suite.

## 4. Starting the suite

Close every Edge window, then start Edge with the suite's page as a local file in IE mode:

```
"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --ie-mode-file-url file:///H:/ADL/TestSuite1_2_7/TestSuite/main.htm
```

The `--ie-mode-file-url` switch is how Edge opens a local file in IE mode once `InternetExplorerIntegrationLocalFileAllowed` is on. The address bar shows the IE icon and "Internet Explorer mode was used to launch a document in this tab." To keep this separate from your everyday browsing, you can add `--user-data-dir=<folder>` for a dedicated profile.

### Prompts you will see, and the answers that worked

| Prompt | Answer |
|---|---|
| The page wants to run an ActiveX control | Allow |
| Java says your version is out of date and asks to update | Later (the update prompt appears because the JRE has passed its built-in expiration date) |
| Java asks whether to run the application | Run |

**Confirm Java started:** `jp2launcher.exe` processes appear in Task Manager as soon as the applet loads.

## 5. Running the SCO Run-Time Environment test

1. From `main.htm`, open "Sharable Content Object (SCO) Run-Time Environment Conformance Test". The instructions appear on the left and the log on the right.
2. For the SCO, choose the **launch file named in the package's manifest**, not the zip and not an inner content page. Extract the package, open `imsmanifest.xml`, and use the `href` of the `<resource>` with `adlcp:scormtype="sco"`. For example, a Rustici-style package uses `scormdriver/indexAPI.html`. Choosing the zip makes the SCO window show the zip's contents as a folder listing.
3. Click **Launch SCO(s)**. The SCO opens in a new "SCO Launch Stage" window and its API calls appear in the log.
4. Finish the SCO the normal way (its own exit control), or click **Complete Test**, which closes the SCO window. The verdict then comes from the applet's conformance reporter.

> **End Test is an abort button.** The "End Test" button (labelled for SCOs that never call `LMSFinish`) always writes "LMSFinish() was never called" and "NON-CONFORMANT Sharable Content Object", without checking anything (`finishTest()` in `SCORTEInstructions.htm`). A verdict produced by that button says nothing about the SCO.

## 6. Known limitation: modern courses that fetch their own files

The suite launches SCOs only from local files: it prepends `file:///` to the path you choose (`fixString()` in `SCORTEInstructions.htm`). IE's `XMLHttpRequest` refuses `file://` URLs ("Access is denied"; confirmed in IE mode with a test page). A course whose player loads JSON or XML at start-up, as many current authoring tools' players do, therefore shows a blank page. In the observed case, the course's API layer still found the adapter and called `LMSInitialize`, so the log fills while the screen stays blank. This limits what can be tested under the original suite; it is not a fault in the course.

## 7. Troubleshooting summary

| What you see | Likely cause | Fix |
|---|---|---|
| Page opens in normal Edge, no IE icon | IE mode policies missing, or Edge was not started with `--ie-mode-file-url` | Setting 1; start Edge as in section 4 |
| ActiveX allowed, but the left panel never appears; no `jp2launcher.exe` | 32-bit page process, 64-bit Java plug-in | Setting 2, then restart Edge |
| Banner shows, lower frames blank, no information bar | Local Machine Zone Lockdown | Setting 3, then restart Edge |
| "Application Blocked by Java Security" | Applet location not on the Exception Site List | Setting 4 for the folder you launched from |
| SCO window shows a folder listing with "Compressed size" columns | A zip was chosen as the SCO | Extract and choose the manifest's launch file |
| SCO window blank, but the log shows API calls | The course fetches local files, which IE blocks | See section 6 |

## 8. Undoing the changes

All four settings relax IE and Java security for local files, for your account (and the Edge policies for the whole machine). Undo them when you are finished. In an **elevated** PowerShell:

```
powershell -NoProfile -ExecutionPolicy Bypass -File re\live\revert-iemode.ps1
```

It restores each value to what was recorded before the change, removes only the exception-site line it added, and deletes the `state-*.json` files. Run the scripts from the same Windows account in both directions, because Settings 2 and 3 are per-user (HKCU).

## 9. Evidence and further reading in this project

- `re/live/`: the four scripts. Each one writes its `state-*.json` file there when you run it; those files describe your own machine, so they are not part of the repository.
- `port/oracle/live/README.md`: the live comparison run in this setup. The original applet in Edge IE mode was driven through 4,340 API calls, and the TypeScript port matched every call (return values, exceptions, 16,924 log entries).

---

Questions about this guide: hello@actyra.com · +1 (407) 222-5432 · https://actyra.com
