# Lens & Loom browser extension

1. From the repository root, run `npm ci` and `npm run build:extension`.
2. Open `chrome://extensions`, `edge://extensions`, or `brave://extensions`. Turn on Developer mode, choose **Load unpacked**, and select the generated **extension/dist** folder. Reload any tracked tabs that were already open.
3. Open the extension popup and select **Use production URL** to connect to the [hosted companion](https://joshuastanley0506.github.io/lens-and-loom/). For local development, start the companion with `npm run dev` from the repository root and use the localhost setting. Choose which sites to pause, then visit a tracked feed.

Run `npm run test:all` for web-app and extension tests. Run `npm run build` to make the static web app.

The extension uses one active time box across enabled sites. Its settings let you enable or disable the six manifest domains. YouTube pauses on its homepage and Shorts, with an option to pause direct watch links too. Search and channel pages remain available.

Preferences, the current time box, and today’s pause count stay in Chrome’s local extension storage. A pause is counted when you start a session or choose the workspace from the breathing screen. The extension sends text and source domain to your configured companion only when you choose a deconstruction action. Those fields travel in the URL query, so a hosted companion can receive them when its page loads. The claim and reflection URLs are cleared from the companion’s address bar when consumed. No browsing history, downloaded content, or full page body is collected.

For a right-click deconstruction, select a claim on a web page and choose **Deconstruct Claim in Lens & Loom**. Browser-internal pages are outside this menu’s scope. The floating control uses selected text when present and the page title and description otherwise. When time runs out, the reflection action opens the companion in a new tab and closes the feed tab you acted on.
