# Your first Android APK

[← Android Packager](../README.md) · [Install the tools](#install-the-build-tools) · [Build the demo](#build-tap-counter) · [Try it on your phone](#test-the-demo) · [Troubleshooting](#troubleshooting)

You’ll use the two HTML files in [example/](../example/) to build **Tap Counter**. The goal is to get `app-debug.apk` onto an Android phone and try it in airplane mode. You can leave your website alone until the demo works.

This guide uses **Windows PowerShell**. On macOS or Linux, use a terminal, replace `npm.cmd` with `npm`, and follow the SDK instructions for your system.

## Open the project

1. On GitHub, click **Code → Download ZIP**. In File Explorer, right-click the ZIP and select **Extract All**. If you already cloned the project, open the cloned folder.
2. Open the folder where **`package.json`**, **`src`** and **`example`** appear together. You may need to open one more folder after extracting the ZIP.
3. Click the File Explorer address bar, type `powershell`, and press **Enter**. Commands you paste here will run in this folder.
4. Install [Node.js 24 or newer](https://nodejs.org/en/download) if needed. Reopen PowerShell after installing it.

Run one line at a time. If a command fails, find the message in [Troubleshooting](#troubleshooting) before continuing.

```powershell
node --version
npm.cmd ci
npm.cmd run pack -- check example
```

The first line should print `v24` or higher. The second installs the exact dependencies listed in the lockfile. The last line checks the demo files. Keep the double dash after `pack` so npm passes the rest of the command to the packager.

**Checkpoint** — look for `Validated 2 files in` followed by the path to `example`. To try the buttons on your computer, open the extracted `example` folder and double-click `index.html`. Save the **How to test this app** link for the phone. Android handles its `/about` address.

## Install the build tools

| Tool | Why you need it |
| --- | --- |
| Node.js 24+ | Runs the packager and checks the website files |
| Java Development Kit (JDK) 21 | Runs Gradle, the tool that compiles the app |
| Android Software Development Kit (SDK) | Provides the Android platform and packaging tools |

Already have Java and the Android SDK installed? [Check the SDK location](#check-the-sdk-location) and skip to the build. A fresh clone needs an SDK from Google. The packager also detects an SDK in `.android-sdk` at the project root when both `ANDROID_HOME` and `ANDROID_SDK_ROOT` are unset.

**Install [JDK 21](https://adoptium.net/temurin/releases/?version=21).** Choose the JDK package. Enable the installer’s PATH and `JAVA_HOME` options if offered. Reopen PowerShell in the project folder and run:

```powershell
java --version
javac --version
```

Both commands should show version 21. Next, choose **one** way to install the SDK.

### Option A · Use the Android Studio setup wizard

1. Install [Android Studio](https://developer.android.com/studio) and complete the setup wizard. On the welcome screen, open **More Actions → SDK Manager**. With a project open, choose **Tools → SDK Manager**.
2. Under **SDK Platforms**, install **Android SDK Platform 37**. Under **SDK Tools**, select **Android SDK Platform-Tools** and enable **Show Package Details**. Select **Android SDK Build-Tools 36.0.0** and **37.0.0**.
3. Click **Apply** and finish the installation. Copy the **Android SDK Location** shown at the top of SDK Manager.
4. In Windows, search for **Edit environment variables for your account**. Under **User variables**, create or edit `ANDROID_HOME`. Paste the SDK location as the value. Close and reopen PowerShell in the project folder.

You can close Android Studio after setup. [Google’s SDK Manager guide](https://developer.android.com/studio/intro/update)

### Option B · Use the Android command line tools

1. Go to [Android downloads](https://developer.android.com/studio#command-line-tools-only), scroll to **Command line tools only**, and download the Windows ZIP.
2. Extract it. Open the extracted `cmdline-tools` folder. Copy its **contents**, including `bin` and `lib`.
3. In File Explorer, type `%USERPROFILE%` in the address bar. Create the folders shown below and paste the copied contents inside `latest`.

```text
Android/
└── Sdk/
    └── cmdline-tools/
        └── latest/
            ├── bin/
            │   └── sdkmanager.bat
            ├── lib/
            └── ...
```

Run these commands in PowerShell. The first two set the SDK path for this terminal and future terminals. Installing the packages means you accept the [Android SDK terms](https://developer.android.com/studio/terms). You can ignore the `sdkmanager` deprecation warning.

```powershell
$env:ANDROID_HOME = "$env:USERPROFILE\Android\Sdk"
[Environment]::SetEnvironmentVariable("ANDROID_HOME", $env:ANDROID_HOME, "User")
$manager = "$env:ANDROID_HOME\cmdline-tools\latest\bin\sdkmanager.bat"
& $manager --install "platform-tools" "platforms/android-37.0" "build-tools/36.0.0" "build-tools/37.0.0"
```

On macOS or Linux, download the corresponding ZIP, set `ANDROID_HOME` in your shell profile and use `cmdline-tools/latest/bin/sdkmanager`. [Google’s command-line instructions](https://developer.android.com/tools/sdkmanager) · [Environment variables](https://developer.android.com/tools/variables)

### Check the SDK location

If you set `ANDROID_HOME`, run these commands in a new PowerShell window. The first prints the SDK location. The next two should each print `True`.

```powershell
$env:ANDROID_HOME
Test-Path "$env:ANDROID_HOME\platforms\android-37.0\android.jar"
Test-Path "$env:ANDROID_HOME\build-tools\36.0.0\aapt.exe"
```

## Build Tap Counter

In the same folder as the packager’s `package.json`, run:

```powershell
npm.cmd run pack -- build example --id com.example.tapcounter --name "Tap Counter"
```

The first build downloads Gradle and Android libraries, so keep your computer online. Wait for `BUILD SUCCESSFUL`. The last line starts with **`Debug APK:`** and gives the full path to the installable file.

To locate it in File Explorer, open `builds`, sort by **Date modified** and open the newest folder starting with `com.example.tapcounter-`. The six characters at the end will be different for you.

```text
builds/
└── com.example.tapcounter-Ab12Cd/
    └── android/app/build/outputs/apk/debug/
        └── app-debug.apk    ← copy this file
```

## Test the demo

Use an Android phone running **Android 8.0 or newer**.

If USB transfer is unavailable, you can send the APK to your own phone using a private file share. Download it in the phone’s browser and continue at step 2.

1. Connect your phone by USB. Unlock it, choose **File transfer** in the USB notification and copy `app-debug.apk` into the phone’s **Download** folder.
2. On the phone, open **Files → Downloads**, tap the APK and choose **Install**. If prompted, allow this file manager to install the app you built. You can turn that permission off after installation. [Android installation help](https://support.google.com/android/answer/9457058?hl=en)
3. Open **Tap Counter**. Press **Reset**, tap **+** seven times, and open **How to test this app**. The second page should say **Offline check**.
4. Use Android Back. The counter should still show **7**. Turn on airplane mode, close the app and reopen it. Check that the page loads and the buttons still work.

Ready to swap in your own files? [Find your website’s build folder and package it](../README.md#package-your-own-site).

## Troubleshooting

| What happened? | What to try |
| --- | --- |
| PowerShell can’t find `node` or `npm` | Install Node.js, reopen PowerShell, and run `node --version`. If you see a script execution policy error, use `npm.cmd`. |
| `Missing script: pack` or missing `package.json` | Open the packager folder alongside `src` and `example`. Run `npm.cmd ci` there. Use a separate terminal to build the website. |
| `SDK location not found` | Set `ANDROID_HOME` to the folder containing `platforms` and `build-tools`. Reopen PowerShell after changing it. |
| `sdkmanager.bat` cannot be found | Look for an extra `cmdline-tools` folder inside `latest`. The correct path ends in `latest\bin\sdkmanager.bat`. |
| Gradle reports a Java version error | Check `java --version` and `$env:JAVA_HOME`. The latter should point to the JDK 21 installation folder. |
| `Downloading ... gradle-...zip failed: timeout` | Open the download URL from the error in your browser to check connectivity. If the download starts slowly, try the [longer timeout](#retry-a-slow-gradle-download). |
| `Expected a web build containing index.html` | Open the exported folder and look for `index.html`. For Vite, pass `dist/`. For Next.js static exports, pass `out/`. |
| `Use a Java package ID` | Try `--id com.example.myshop`. Each part must start with a letter. Replace hyphens, spaces and reserved words such as `class`. |
| `Missing local asset` or a blank page | Find the file named in the error. Rebuild and copy the entire output, including the `assets/` or `_next/` directory. Verify your site’s base path. |
| The site loads but login or data fails | Check the API address, allowed origin and session cookies. [Connecting a backend](../README.md#what-happens-to-my-backend) |
| Android reports a package conflict | An installed app may have the same ID and a different signing key. Give your test build a separate ID to install it alongside the existing app. |

### Retry a slow Gradle download

If you see a timeout while downloading Gradle, the packager has already created the Android project. You can retry just the download and compilation with a longer wait.

1. Find the **`Android project:`** line above the error. Open that exact folder in File Explorer.
2. Open `gradle → wrapper → gradle-wrapper.properties` in a text editor. Change `networkTimeout=10000` to `networkTimeout=60000` and save it. This gives the download 60 seconds to respond.
3. Go back to the **`android`** folder containing `gradlew.bat`. Open PowerShell there. If you use the workspace SDK, set `ANDROID_HOME` to its full path or keep the generated `local.properties` in place.

```powershell
.\gradlew.bat assembleDebug
```

After `BUILD SUCCESSFUL`, open `app\build\outputs\apk\debug\` in that folder. Copy `app-debug.apk` to your phone. This edit applies to this generated project. Running the packager again creates another folder with the default timeout.
