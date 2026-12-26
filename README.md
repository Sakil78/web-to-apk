# Android Packager

Turn a static website, a React build, or a Next.js export into an **APK**, a file you can install on an Android phone. The command-line tool bundles your web files with Capacitor and displays them in Android WebView.

[**Build your first APK**](docs/first-apk.md) · [Why I built it](#why-i-built-it) · [Package your own site](#package-your-own-site) · [How it works](#how-it-works) · [Troubleshooting](docs/first-apk.md#troubleshooting)

<p align="center">
  <img src="docs/tap-counter.png" width="500" alt="Browser preview of the included Tap Counter showing a count of seven and the Offline check page">
</p>

<p align="center"><em>The <a href="example/index.html">included demo</a>, shown here in a browser, looks the same in the Android app. It saves a count on your device and opens a second page at <code>/about</code>.</em></p>

## Why I built it

Web developers can preview a site in seconds, but trying it as an Android app means learning Gradle, SDK setup and project structure first. Mistakes are also easy to miss: a site that works in the browser can break on a phone because a script is missing or an API call points to `localhost`.

Android Packager handles the Android project for you and checks for those problems before the build starts.

## Try it with Node.js

You can check the demo before installing any Android tools. Install [Node.js 24 or newer](https://nodejs.org/en/download), download this repository from **Code → Download ZIP**, and extract it. Open a terminal in the folder containing `package.json`, `src` and `example`.

```sh
npm ci
npm run pack -- check example
```

Look for **`Validated 2 files in`** followed by the path to `example`. If PowerShell blocks `npm.ps1`, use `npm.cmd` in place of `npm`.

**Why pass a folder?** The demo has two pages. Passing `example` gives the packager both files. Passing `example/index.html` by itself triggers a directory error.

### Build the demo

You’ll need **JDK 21** and the **Android SDK**. The [first APK walkthrough](docs/first-apk.md) covers installation, finding the APK, and trying it on a phone. Android Studio is optional.

```sh
npm run pack -- build example --id com.example.tapcounter --name "Tap Counter"
```

When Gradle finishes, copy the file shown on the **`Debug APK:`** line. Each build creates a fresh folder under `builds/` in the packager folder.

## Package your own site

**Find the folder that contains `index.html`.** Include the full folder with its images, scripts and styles. Give every HTML page an explicit `<head>` tag. The packager checks nested pages too.

| Your project | What to do in the website folder | Folder to package |
| --- | --- | --- |
| Plain HTML, CSS and JavaScript | Put the public files together with `index.html` | The folder containing those files |
| React or Vue with Vite | Run `npm run build` | `dist/` by default |
| Next.js | Enable static export, then run `npm run build` | `out/` |
| A hosted website | Download the static export from your site builder or get the build files from the developer | The exported folder |

<details>
<summary><strong>Next.js example</strong> · Export pages into <code>out/</code></summary>

Merge these options into your existing Next.js configuration. For `next.config.mjs`:

```js
export default {
  output: 'export',
  trailingSlash: true,
};
```

Run `npm run build` in your Next.js project. Look for `out/index.html`. The default image optimizer needs a server, so use a custom loader or add `images: { unoptimized: true }` if your build needs it. Server Actions and pages rendered on each request need a running server. [Next.js static exports](https://nextjs.org/docs/app/guides/static-exports)

</details>

### Example with a React shop

Suppose your packager and website sit next to each other. Open a terminal in each folder.

```text
workspace/
├── android-packager/        ← run the packager here
│   ├── package.json
│   └── example/
└── my-shop/                 ← build the website here
    └── dist/
        ├── index.html
        └── assets/
```

**In `my-shop`**, install the website’s dependencies and build it.

```sh
npm install
npm run build
```

**In `android-packager`**, run `npm ci` if you skipped the demo. Then check and build the exported site.

```sh
npm run pack -- check "../my-shop/dist"
npm run pack -- build "../my-shop/dist" --id com.example.myshop --name "My Shop"
```

- **`../my-shop/dist`** goes up one folder, then into the website’s build output. A full path like `"C:\Sites\My Shop\dist"` also works.
- **`--id`** identifies the app to Android. Pick a unique ID such as `com.yourcompany.shop`. Use at least two dot-separated parts, start each with a letter and avoid Java keywords like `class`. Keep the same ID and signing key for updates.
- **`--name`** sets the label under the app icon.

The packager copies the entire input folder. Only include files you would publish on the web. Each APK includes the version of the frontend you packaged. Rebuild and reinstall after frontend changes.

### What happens to my backend?

A React shop can still fetch live orders from a Spring Boot API. The frontend runs on the phone at `https://localhost`. Your backend and database keep running on your server.

For example, change `fetch('/api/orders')` to use your hosted API URL, such as `fetch('https://api.example.com/orders')`. A relative URL goes to the bundled app, and `localhost:8080` points to the phone. Check your API’s allowed origins, cookies and login redirects on a device.

## How it works

```text
Website folder  →  Check files  →  Create Android project  →  Run Gradle  →  APK
```

1. **Check** the pages for missing scripts, server-only features and private files such as `.env`.
2. **Create** a fresh Android project and copy the website into it.
3. **Build** the project with Gradle and print the path to the finished APK.

The [TypeScript CLI](src/cli.ts) runs locally. You can run `build` directly because it includes validation and project generation.

| Command | What happens |
| --- | --- |
| [`check`](src/web.ts) | Parses each HTML page, resolves local asset paths, and flags common API issues before Gradle runs. |
| [`prepare`](src/android.ts) | Copies the web build into a fresh Capacitor project, adds the Java activity and verifies that the files arrived. |
| [`build`](src/android.ts) | Runs the generated Gradle wrapper and prints the path to the debug APK or unsigned release bundle. |

**What the check catches.** A missing local script stops the build and names the page that referenced it. A request to `/api/orders` produces a warning because the app may need a live server. The checker reads the files without executing the site’s JavaScript, so test any URLs your code creates at runtime on a phone.

### A challenge: pages that worked on the web but not in the app

**Problem.** The [demo](example/index.html) links to `/about`, but the file on disk is [`about.html`](example/about.html). A web server usually connects the two. The app has no website host to do that, and Capacitor answers an address like `/about` with the home page.

**Solution.** [MainActivity.java](src/MainActivity.java) steps in when a page is requested. It looks for `about.html`, then `about/index.html`, which covers both Next.js export layouts. If neither exists, it hands the request back to Capacitor so single-page apps can still do their own routing. The same file makes the Android Back button go to the previous page.

### Build options

| Goal | Command from the packager folder |
| --- | --- |
| Generate a project for Android Studio | `npm run pack -- prepare example --id com.example.tapcounter --name "Tap Counter"` |
| Generate an unsigned release bundle | `npm run pack -- build example --id com.example.tapcounter --name "Tap Counter" --format aab` |
| List the available commands | `npm run pack -- --help` |

Keep the generated Android project in its build folder, and keep the packager’s `node_modules` in place. Gradle uses the Capacitor files installed there. You can copy the finished APK or AAB elsewhere. The debug APK is for phone testing. The AAB needs [release signing](https://developer.android.com/build/building-cmdline) before a Google Play upload.

### Run the tests

After `npm ci`, run:

```sh
npm run typecheck
npm test
```

The [web tests](test/web.test.ts) cover asset paths, nested exports, server dependencies and sensitive input files. The [integration tests](test/packager.test.ts) generate temporary Android projects and check the Java package, app ID, bundled files and output location. They don’t run Gradle, so they work without the Android SDK. For device behavior, use the [phone checklist](docs/first-apk.md#test-the-demo).

## License

[MIT](LICENSE)
