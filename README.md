# DracoDesk — Free Plugin Source

Source code for the free DracoDesk WordPress plugin.

Public repository: https://github.com/vectordino/dracodesk

## Repository layout

- `dracodesk.php`, `includes/`, `uninstall.php` — PHP plugin source.
- `frontend/src/` — unminified TypeScript/React source for the admin and customer apps. The WordPress plugin package also bundles this frontend source under `frontend/`.
- `frontend/package.json`, `frontend/package-lock.json`, `frontend/vite.config.ts`, and build configuration files — exact dependency and build setup.
- `assets/dist/` — compiled runtime assets generated from `frontend/`. The Vite manifest at `assets/dist/.vite/manifest.json` maps built entries and chunks back to source entries.
- `legal/` — plain-text copies of the website Terms & Conditions and Privacy Policy included with the plugin package.
- `languages/` — translation template.
- `readme.txt` — WordPress.org plugin readme.

## Rebuild frontend assets

1. `cd frontend`
2. `npm ci`
3. `npm run build`

The build writes compiled files back to `assets/dist`.

## License

DracoDesk is licensed under the GNU General Public License v2.0 or later. See `LICENSE`.
The plugin name and logo are not part of the GPL grant and may not be used to imply endorsement or official affiliation.
