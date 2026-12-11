# Weird Fishes

## Architecture

- The site is served directly from the repository root. `index.html` loads `app.js`, `styles.css`, and local assets. `design.js` defines editorial collections and filter options. Navigation uses hash routes and relative resource paths for GitHub Pages project URLs. `translations.js` contains UI translations. Keep data keys stable when translating labels.
- `library.js` owns the versioned `localStorage` schema and backup import validation. Keep the existing storage key and permanent species IDs compatible. Route schema changes through explicit migrations.
- `data/catalog.json` is generated from editorial inputs, Wikimedia Commons image credits, and the saved GBIF snapshot. Edit both editorial source files and rebuild the JSON. See [CATALOG.md](CATALOG.md) for the catalogue workflow and [SOURCES.md](SOURCES.md) for credits and licensing.
- Keep images, fonts, and map assets local. Preserve per-file author, source, and license details when replacing or processing images.

## Commands

Run commands from the repository root. Use Python 3 and Node.js 22 or later. The site and offline checks need no third-party packages.

```sh
python -m http.server 4173 --bind 127.0.0.1
node scripts/validate.mjs
python scripts/prepare.py --offline
```

Open `http://127.0.0.1:4173/` for the preview. On Linux use `python3` if `python` is unavailable. For UI changes, use a browser to exercise the affected routes, including direct hash links and mobile widths. Run the catalogue validator again after regenerating the data.

Media refreshes require `curl`, network access to the documented source hosts, and a project-local Python environment with `python -m pip install -r requirements-media.txt`. The static deployment uses the checked-in files directly. GitHub Pages publishes the root of `main` and uses `.nojekyll`.
