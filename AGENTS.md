# Lens & Loom

Lens & Loom is a static React 19 app. Node and npm are needed to build and test it. The deployed app requires a browser and a static file host.

```sh
npm ci
npm test
npm run build
npm run dev
```

Run `npm run preview` to inspect the static production build in `dist/`. Hash navigation works when the site is served from a subdirectory.

## Architecture

- `src/engine/analyzer.ts` takes plain text and returns the four structured views of a claim. It has no browser, network, clock, or randomness dependencies.
- `src/engine/curiosityPrompts.ts` maps themes to three Socratic questions and a small practical research action.
- `src/engine/samples.ts` provides sample text and platform tags.
- `src/storage/vaultStore.ts` owns the versioned localStorage schema, example data, validation, Markdown and JSON exports, and derived insights.
- `src/App.tsx` owns navigation, persistence, and the session lifecycle. A timer uses an absolute wall-clock deadline, so returning from a backgrounded or reloaded tab catches up to elapsed time. The timer does not track activity in another tab. Finishing opens a reflection for the user to classify.
- `src/components/` contains the three workspaces and shared layout. `src/styles.css` defines the editorial theme using Tailwind CSS and app styles.

The key `lens-and-loom:v1` stores drafts, elapsed and completed sessions, normalized claim text for distinct counts, and saved cards. Examples appear on the first visit and are excluded from insights. Reset creates an empty vault. JSON imports replace the full vault after validation and confirmation. Markdown is a readable record of saved cards, reflections, and insights. A corrupt stored value stays in localStorage until a successful reset or restore. An explicit search link opens a third-party provider with a query derived from the post.

## Extending the heuristics

1. Add a named pattern and reader-facing explanation to `hookRules`. Use word boundaries where appropriate and cover both straight and curly apostrophes. Each hook returns its first matched phrase. Multiple kinds can match.
2. Add a pattern and a question to `evidenceRules` when a claim cites a vague authority, a clip, a number, or another evidence cue. Phrase the question as a check the reader can perform. An apparent link changes the primary-source prompt.
3. Extend `termsByTheme` to improve topic recognition. The theme with the most distinct matched terms wins. A matching multiword term suppresses its own shorter terms. Ties use theme declaration order, and no matches produce General.
4. For a new theme, update the theme union, term dictionary, theme-specific verification question, and curiosity prompt entry. Theme filters inherit the updated list.
5. Extend `analyzer.test.ts` with positive, neutral, and ambiguous examples. Update `vaultStore.test.ts` when changing stored data or insights. Make intentional schema changes with a versioned migration so existing browser data remains readable.

These pattern matches are cues for inquiry. A match may appear in a quotation, a negation, or a well-supported claim. Verification links open searches and require an internet connection. The workspace, timer, and vault have no runtime service dependencies.

## Share cards

- `src/utils/shareCodec.ts` serializes a version-1 snapshot as JSON, encodes it as UTF-8, compresses it with the browser's native gzip streams, and puts unpadded Base64url in `?card=`. Links use the current deployment path. Share a link from the deployed static site so recipients can reach it.
- The snapshot fields are `version`, `claim`, `theme`, `hooks`, `verification`, `steelman`, `curiosity`, and `pivot`. The claim is limited to 160 Unicode code points, and each longer text field to 240. The pivot selects either the research question or the included steelman note. The hook keys and theme come from bounded lists. Aspect ratio and color theme apply to PNG exports.
- The decoder checks the URL alphabet and length, caps decompressed bytes, and validates UTF-8 and schema. One malformed or duplicate parameter falls back to the workspace. The link carries readable text and can be forwarded or edited, so it provides neither confidentiality nor proof of authorship. The selected text is part of the query sent to the static host.
- `SharedCardLanding.tsx` renders the decoded snapshot directly. Saving stores an optional `shared` snapshot on a Vault card, preserves it across backups, and excludes it from the personal claims-questioned count. Existing Vault backups remain readable.
- `ShareCardModal.tsx` and `src/utils/shareImage.ts` use the same Canvas for preview and export. The renderer draws at a logical width of 540 pixels with a 2× backing store, yielding 1080×1350 portrait or 1080×1080 square PNGs. Text wraps using measured system fonts and adjusts to the available height. No font, image, or export service is fetched. The modal prepares the PNG before the click so supported browsers can share the file within the user gesture. PNG download remains available independently of native sharing.
