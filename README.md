# Lens & Loom

Lens & Loom is a local-first web app and Chromium browser extension for mindful scrolling and critical thinking. It helps you pause before opening a feed, examine a claim that caught your attention, and turn it into a question or small research task.

- [Open the live app](https://joshuastanley0506.github.io/lens-and-loom/)
- [Read the project guide (PDF)](docs/Lens-and-Loom-Project-Guide.pdf)
- [Install the browser extension](extension/README.md)

## What you can do

| Workspace | How it works |
| --- | --- |
| Deconstruct a Post | Paste a claim, headline, or video takeaway, or try one of four samples. Review attention hooks, a verification checklist, a steelman scratchpad, and a five-minute curiosity exercise. The rule-based analyzer flags language and suggests checks. You decide what the evidence supports. |
| Mindful Session | Set an intention and a 5-, 10-, 15-, or 25-minute timer. At time-up or when you stop early, record your mood, whether the session felt intentional or reactive, and an optional takeaway. |
| Curiosity Vault | Find saved deconstructions and reflections, track completed micro-actions, and review your own patterns. Export JSON for backup and restoration or Markdown for reading elsewhere. |

Share a deconstruction as a portrait or square PNG, or copy a link that carries a read-only snapshot. Recipients can save the shared card to their own Vault.

## Browser extension

The Manifest V3 extension adds a five-second breathing pause on supported Instagram, X, Twitter, YouTube, Reddit, and LinkedIn pages. Choose an intention and a time box, or open the companion instead. The timer is shared across tabs. YouTube home and Shorts are covered, with a setting for direct video links.

Use **Deconstruct Page** during a session or select text and choose **Deconstruct Claim in Lens & Loom** from Chrome's context menu. The companion opens with the claim and source and runs the analysis. At time-up, extend once for five minutes or close the feed tab and open the reflection form. The full unpacked flow was verified in Chrome.

## Architecture and privacy

The static app uses React 19, TypeScript, Vite, Tailwind CSS, and Lucide. The analyzer runs in the browser. Web data stays in localStorage, and the extension keeps preferences and its timer in chrome.storage.local. The app requires no account, backend API, or API key. Shared-card and extension handoff URLs can carry the selected text to the configured site, so review what you include before sharing.

GitHub Actions runs the tests, builds both packages, and publishes the web app to GitHub Pages from main. See [AGENTS.md](AGENTS.md) for the analyzer, storage, and extension internals.

## Run locally

| Command | Purpose |
| --- | --- |
| `npm ci` | Install the locked dependencies. |
| `npm run dev` | Start the companion at localhost:5173. |
| `npm run test:all` | Run the web and extension test suites. |
| `npm run build` | Build the static web app into dist/. |
| `npm run build:extension` | Build the unpacked extension into extension/dist/. |
