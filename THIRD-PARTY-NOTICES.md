# Third-party notices

> **This is an engineering inventory, not legal advice.** It was put together by the engineering
> team on 16 Nov 2026 from the licence fields in each package's `package.json` (`npm ls --omit=dev --all`),
> the projects' own licence files and pages, and the sources cited in the knowledge packs. Nobody who
> wrote it is a lawyer. Licence fields can be wrong or incomplete; before a release, someone qualified
> should check the items under "Needs attention".

OpenCores itself is licensed under the Apache License 2.0 (see `LICENSE` and `NOTICE`). The Core-1
and Core-1 mini models are released under Apache 2.0; they are downloaded by the
installer and are not part of this repository.

## Needs attention

1. **libvips (LGPL-3.0-or-later)** – `@img/sharp-libvips-darwin-arm64` 1.3.4 (and the matching
   package for other platforms), a prebuilt native library pulled in by `sharp`, an optional
   dependency of `next` used for image optimisation. LGPL is a weak copyleft licence: shipping it
   unmodified as a separate dynamically loaded library alongside Apache-2.0 code is a common
   arrangement, but it carries obligations (keep its licence text, allow replacing the library, offer
   its source). OpenCores does not use Next's image optimisation; the package could likely be left out
   (`npm ci --omit=optional` or `images.unoptimized`), which should be tested before relying on it.
2. **`@img/sharp-wasm32` 0.35.5 (Apache-2.0 AND LGPL-3.0-or-later AND MIT)** – present in this
   checkout's `node_modules` as an *extraneous* package (not required by `package-lock.json`); a clean
   `npm ci` does not install it. Same LGPL note as above if it ever is.
3. **Emergency pack sources with restrictive or no reuse terms** (content, not code; see
   "Knowledge packs" below): Government of Canada pages (non-commercial reproduction only), gov.br
   (CC BY-ND 3.0, no derivatives), gob.mx (no reproduction for public or commercial purposes), and
   several government sites with no stated reuse licence. The pack uses these **only as cited facts**
   (no adapted text); whether that is enough is a legal question. Copyrighted guidance used in the
   16 Nov 2026 review (IFRC, WHO, PAHO, AHA, ERC, Resuscitation Council UK, America's Poison Centers)
   is likewise cited for facts only.
4. **CUDA libraries in the Linux training environment** – `torch` wheels from PyPI bring NVIDIA CUDA
   runtime libraries under NVIDIA's own licence terms. They are downloaded by the user's machine with
   pip when learning is turned on, not redistributed by OpenCores; keep it that way.
5. **`shadcn` 4.23.0 is listed under `dependencies`** although it is a CLI; only its
   `shadcn/tailwind.css` is imported (in `app/globals.css`). It is MIT, but it adds many transitive
   runtime packages to the inventory below. Moving what is needed to a dev dependency or copying the
   CSS would shrink the list.
6. **`caniuse-lite` (CC-BY-4.0)** – data used by the build tooling; CC BY 4.0 needs attribution
   (this file) and is compatible with redistribution.
7. **Map data (ODbL)** – OpenStreetMap data in the Protomaps planet builds is under the Open Database
   License. OpenCores does not ship map data; the user downloads extracts. The app shows the required
   attribution. Sharing a downloaded extract further would carry ODbL's share-alike terms.

No GPL or AGPL licence, and no "non-commercial" licence, was found among the npm runtime dependencies
of the app or the hive. Licences that allow a choice (`MIT OR Apache-2.0`, `MPL-2.0 OR Apache-2.0`,
`MIT OR WTFPL`, `MIT OR CC0-1.0`, `BSD-2-Clause OR MIT OR Apache-2.0`) are used under their permissive
option. `BlueOak-1.0.0`, `0BSD` and `Unlicense` are permissive.

## Software downloaded or bundled outside npm

| Component | Where it comes from | Licence | Notes |
|---|---|---|---|
| llama.cpp (`llama-server`) | Homebrew on macOS; a prebuilt release from github.com/ggml-org/llama.cpp on Linux (`install.sh`) | MIT | Linux CUDA builds also fetch `cudart-*` archives from the same release (NVIDIA CUDA runtime, NVIDIA licence terms). On Debian/Ubuntu without libgomp, `libgomp1` is taken from the distribution (GCC runtime, GPL-3.0 with the GCC Runtime Library Exception, which permits this use). |
| llama.cpp source (converter scripts, `gguf-py`) | downloaded by `learn setup` when learning is on | MIT | |
| Node.js 22 | nodejs.org, only when Node.js 20+ is missing (`install.sh`), checked against the published SHA-256 | MIT (Node.js), plus the licences of its bundled components listed in Node's own `LICENSE` (OpenSSL Apache-2.0, ICU, V8 BSD-3-Clause, and others) | Installed privately in `~/.opencores/node`. |
| go-pmtiles (`pmtiles` command) | github.com/protomaps/go-pmtiles releases (`install.sh`) | BSD-3-Clause | |
| Protomaps basemaps-assets: fonts | github.com/protomaps/basemaps-assets (`install.sh`) | SIL Open Font License 1.1 (Noto Sans and others; licence in its `fonts/` folder) | |
| Protomaps basemaps-assets: sprites | same | MIT (derived from tangrams/icons) | |
| Protomaps planet builds (map tiles) | build.protomaps.com, downloaded by the user | Data: ODbL (OpenStreetMap contributors) | See item 7 above. |
| MapLibre GL JS | npm `maplibre-gl`, copied to `public/maplibre/` at build time | BSD-3-Clause | |
| Python training packages (`learn/requirements-*.txt`) | PyPI, into the engine's own virtual environment, only when learning is turned on | mlx-lm: MIT (with mlx: MIT); torch 2.15.0: BSD-3-Clause; transformers 5.23.0: Apache-2.0; peft 0.21.3: Apache-2.0; accelerate 1.15.0: Apache-2.0; bitsandbytes 0.50.2: MIT; safetensors 0.8.0: Apache-2.0 | Their own dependencies are not listed here. torch brings NVIDIA libraries (item 4). The learning engine itself uses only the Python standard library. |
| Fonts in the app interface | none bundled: the interface uses the system font stack | – | |

## Knowledge packs in `packs/`

| Pack | Licence statement (from `pack.json`) | Notes |
|---|---|---|
| `packs/sample` | MIT | Example pack. |
| `packs/emergency` (English) | Text written for OpenCores from official public sources: US federal sources public domain; UK sources under the Open Government Licence v3.0; EU sources CC BY 4.0; argentina.gob.ar CC BY 4.0; WREMO (New Zealand) CC BY 4.0; Government of Canada, gov.br, gob.mx and sites without a stated reuse licence cited for facts only | Every file lists its sources with a licence note; `packs/emergency/VERIFICATION.md` has a per-site terms table. Diagrams in `images/` were drawn for the pack (`images/CREDITS.md`). The attribution notices that OGL and CC BY require are in each file's Sources list and in `pack.json`. Sources added in the 16 Nov 2026 review are marked "cited for facts only". See item 3 above. |
| `packs/emergency-es` (Spanish) | Same as the English edition | Translation of the English edition, same sources. |
| `emergency-numbers.json`, `emergency-radio.json` | Facts (telephone numbers, frequencies) from UK FCDO travel advice (OGL) and national sources, each with its source | |

## npm runtime dependencies of the app

530 packages installed by `npm ci` for production (`npm ls --omit=dev --all`, 16 Nov 2026),
direct and transitive. By licence: MIT: 415, ISC: 67, BSD-3-Clause: 17, Apache-2.0: 12, BSD-2-Clause: 6, LGPL-3.0-or-later: 1, Apache-2.0 AND LGPL-3.0-or-later AND MIT: 1, (MIT OR Apache-2.0): 1, CC-BY-4.0: 1, (MPL-2.0 OR Apache-2.0): 1, (MIT OR WTFPL): 1, UNREAD: 1, BlueOak-1.0.0: 1, UNKNOWN: 1, (BSD-2-Clause OR MIT OR Apache-2.0): 1, Unlicense: 1, 0BSD: 1, (MIT OR CC0-1.0): 1. "UNREAD" and "UNKNOWN" were checked by hand:
`fdir` 6.5.0 is MIT and `khroma` 2.1.0 is MIT (its `license` file; no field in `package.json`).
Optional platform packages that are not installed on a given machine (other `@img/sharp-*` and
`@next/swc-*` builds) are not listed; they carry the same licences as their installed counterparts.

| Package | Version | Licence (package.json) | Direct |
|---|---|---|---|
| @antfu/install-pkg | 2.1.0 | MIT |  |
| @babel/code-frame | 7.29.7 | MIT |  |
| @babel/compat-data | 7.29.7 | MIT |  |
| @babel/core | 7.29.13 | MIT |  |
| @babel/generator | 7.29.14 | MIT |  |
| @babel/helper-annotate-as-pure | 7.29.7 | MIT |  |
| @babel/helper-compilation-targets | 7.29.13 | MIT |  |
| @babel/helper-create-class-features-plugin | 7.29.13 | MIT |  |
| @babel/helper-globals | 7.29.7 | MIT |  |
| @babel/helper-member-expression-to-functions | 7.29.14 | MIT |  |
| @babel/helper-module-imports | 7.29.7 | MIT |  |
| @babel/helper-module-transforms | 7.29.14 | MIT |  |
| @babel/helper-optimise-call-expression | 7.29.7 | MIT |  |
| @babel/helper-plugin-utils | 7.29.7 | MIT |  |
| @babel/helper-replace-supers | 7.29.7 | MIT |  |
| @babel/helper-skip-transparent-expression-wrappers | 7.29.13 | MIT |  |
| @babel/helper-string-parser | 7.29.14 | MIT |  |
| @babel/helper-validator-identifier | 7.29.7 | MIT |  |
| @babel/helper-validator-option | 7.29.7 | MIT |  |
| @babel/helpers | 7.29.14 | MIT |  |
| @babel/parser | 7.29.14 | MIT |  |
| @babel/plugin-syntax-jsx | 7.29.7 | MIT |  |
| @babel/plugin-syntax-typescript | 7.29.7 | MIT |  |
| @babel/plugin-transform-modules-commonjs | 7.29.14 | MIT |  |
| @babel/plugin-transform-typescript | 7.29.9 | MIT |  |
| @babel/preset-typescript | 7.29.7 | MIT |  |
| @babel/runtime | 8.1.2 | MIT |  |
| @babel/template | 7.29.7 | MIT |  |
| @babel/traverse | 7.29.14 | MIT |  |
| @babel/types | 7.29.14 | MIT |  |
| @base-ui/react | 1.9.0 | MIT | yes |
| @base-ui/utils | 0.5.0 | MIT |  |
| @braintree/sanitize-url | 7.1.2 | MIT |  |
| @chevrotain/types | 11.1.2 | Apache-2.0 |  |
| @dotenvx/dotenvx | 1.75.1 | BSD-3-Clause |  |
| @dotenvx/primitives | 0.8.0 | BSD-3-Clause |  |
| @emnapi/runtime | 1.11.3 | MIT | yes |
| @floating-ui/core | 1.8.0 | MIT |  |
| @floating-ui/dom | 1.8.0 | MIT |  |
| @floating-ui/react-dom | 2.1.9 | MIT |  |
| @floating-ui/utils | 0.2.12 | MIT |  |
| @iconify/types | 2.0.0 | MIT |  |
| @iconify/utils | 3.1.7 | MIT |  |
| @img/colour | 1.1.0 | MIT |  |
| @img/sharp-darwin-arm64 | 0.35.5 | Apache-2.0 |  |
| @img/sharp-libvips-darwin-arm64 | 1.3.4 | LGPL-3.0-or-later |  |
| @img/sharp-wasm32 | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later AND MIT | yes |
| @jridgewell/gen-mapping | 0.3.13 | MIT |  |
| @jridgewell/remapping | 2.3.5 | MIT |  |
| @jridgewell/resolve-uri | 3.1.3 | MIT |  |
| @jridgewell/sourcemap-codec | 1.6.0 | MIT |  |
| @jridgewell/trace-mapping | 0.3.31 | MIT |  |
| @mapbox/jsonlint-lines-primitives | 2.0.3 | MIT |  |
| @mapbox/point-geometry | 1.1.0 | ISC |  |
| @mapbox/tiny-sdf | 2.3.0 | BSD-2-Clause |  |
| @mapbox/unitbezier | 1.0.0 | BSD-2-Clause |  |
| @mapbox/vector-tile | 3.0.0 | BSD-3-Clause |  |
| @maplibre/geojson-vt | 6.3.1 | ISC |  |
| @maplibre/maplibre-gl-style-spec | 26.8.0 | ISC |  |
| @maplibre/mlt | 1.3.0 | (MIT OR Apache-2.0) |  |
| @maplibre/vt-pbf | 4.3.3 | MIT |  |
| @mermaid-js/parser | 1.2.1 | MIT |  |
| @modelcontextprotocol/core | 2.4.0 | Apache-2.0 |  |
| @modelcontextprotocol/server | 2.4.0 | Apache-2.0 |  |
| @next/env | 16.4.6 | MIT |  |
| @next/swc-darwin-arm64 | 16.4.6 | MIT |  |
| @nodelib/fs.scandir | 2.1.5 | MIT |  |
| @nodelib/fs.stat | 2.0.5 | MIT |  |
| @nodelib/fs.walk | 1.2.8 | MIT |  |
| @protomaps/basemaps | 5.7.2 | BSD-3-Clause | yes |
| @sec-ant/readable-stream | 0.4.1 | MIT |  |
| @shadcn/registry | 0.2.1 | MIT |  |
| @sindresorhus/merge-streams | 4.0.0 | MIT |  |
| @swc/helpers | 0.5.23 | Apache-2.0 |  |
| @ts-morph/common | 0.27.0 | MIT |  |
| @types/d3 | 7.4.3 | MIT |  |
| @types/d3-array | 3.2.2 | MIT |  |
| @types/d3-axis | 3.0.6 | MIT |  |
| @types/d3-brush | 3.0.6 | MIT |  |
| @types/d3-chord | 3.0.6 | MIT |  |
| @types/d3-color | 3.1.3 | MIT |  |
| @types/d3-contour | 3.0.6 | MIT |  |
| @types/d3-delaunay | 6.0.4 | MIT |  |
| @types/d3-dispatch | 3.0.7 | MIT |  |
| @types/d3-drag | 3.0.7 | MIT |  |
| @types/d3-dsv | 3.0.7 | MIT |  |
| @types/d3-ease | 3.0.2 | MIT |  |
| @types/d3-fetch | 3.0.7 | MIT |  |
| @types/d3-force | 3.0.10 | MIT |  |
| @types/d3-format | 3.0.4 | MIT |  |
| @types/d3-geo | 3.1.1 | MIT |  |
| @types/d3-hierarchy | 3.1.7 | MIT |  |
| @types/d3-interpolate | 3.0.4 | MIT |  |
| @types/d3-path | 3.1.1 | MIT |  |
| @types/d3-polygon | 3.0.2 | MIT |  |
| @types/d3-quadtree | 3.0.6 | MIT |  |
| @types/d3-random | 3.0.4 | MIT |  |
| @types/d3-scale | 4.0.9 | MIT |  |
| @types/d3-scale-chromatic | 3.1.0 | MIT |  |
| @types/d3-selection | 3.0.12 | MIT |  |
| @types/d3-shape | 3.2.0 | MIT |  |
| @types/d3-time | 3.0.4 | MIT |  |
| @types/d3-time-format | 4.0.3 | MIT |  |
| @types/d3-timer | 3.0.2 | MIT |  |
| @types/d3-transition | 3.0.9 | MIT |  |
| @types/d3-zoom | 3.0.9 | MIT |  |
| @types/debug | 4.1.13 | MIT |  |
| @types/estree | 1.0.10 | MIT |  |
| @types/estree-jsx | 1.0.5 | MIT |  |
| @types/geojson | 7946.0.16 | MIT |  |
| @types/hast | 3.0.5 | MIT |  |
| @types/mdast | 4.0.4 | MIT |  |
| @types/ms | 2.1.0 | MIT |  |
| @types/react | 19.3.0 | MIT |  |
| @types/trusted-types | 2.0.7 | MIT |  |
| @types/unist | 3.0.3 | MIT |  |
| @types/unist | 2.0.11 | MIT |  |
| @types/validate-npm-package-name | 4.0.2 | MIT |  |
| @ungap/structured-clone | 1.4.0 | ISC |  |
| @upsetjs/venn.js | 2.0.0 | MIT |  |
| ajv | 8.20.0 | MIT |  |
| ajv-formats | 2.1.1 | MIT |  |
| ansi-colors | 4.1.3 | MIT |  |
| ansi-regex | 5.0.1 | MIT |  |
| ansi-regex | 6.6.0 | MIT |  |
| ast-types | 0.16.3 | MIT |  |
| atomically | 1.7.0 | MIT |  |
| bail | 2.0.2 | MIT |  |
| balanced-match | 4.0.4 | MIT |  |
| base64-js | 1.5.1 | MIT |  |
| baseline-browser-mapping | 2.11.37 | Apache-2.0 |  |
| better-sqlite3 | 12.11.1 | MIT | yes |
| bidi-js | 1.1.0 | MIT |  |
| bindings | 1.5.0 | MIT |  |
| bl | 4.1.0 | MIT |  |
| brace-expansion | 5.0.13 | MIT |  |
| braces | 3.0.3 | MIT |  |
| browserslist | 4.29.5 | MIT |  |
| buffer | 5.7.1 | MIT |  |
| bundle-name | 4.1.1 | MIT |  |
| caniuse-lite | 1.0.30001826 | CC-BY-4.0 |  |
| ccount | 2.0.1 | MIT |  |
| chalk | 5.6.2 | MIT |  |
| character-entities | 2.0.2 | MIT |  |
| character-entities-html4 | 2.1.0 | MIT |  |
| character-entities-legacy | 3.0.0 | MIT |  |
| character-reference-invalid | 2.0.1 | MIT |  |
| chownr | 1.1.4 | ISC |  |
| class-variance-authority | 0.7.1 | Apache-2.0 | yes |
| cli-cursor | 5.0.0 | MIT |  |
| cli-spinners | 2.9.2 | MIT |  |
| client-only | 0.0.1 | MIT |  |
| clsx | 2.1.1 | MIT |  |
| cn | 0.5.2 | MIT | yes |
| cn | 0.2.6 | MIT |  |
| code-block-writer | 13.0.3 | MIT |  |
| comma-separated-tokens | 2.0.3 | MIT |  |
| commander | 7.2.0 | MIT |  |
| commander | 8.3.0 | MIT |  |
| commander | 11.1.0 | MIT |  |
| commander | 14.0.3 | MIT |  |
| conf | 10.2.0 | MIT |  |
| convert-source-map | 2.0.0 | MIT |  |
| cose-base | 1.0.3 | MIT |  |
| cose-base | 2.2.0 | MIT |  |
| croner | 11.0.1 | MIT | yes |
| cross-spawn | 7.0.6 | MIT |  |
| csstype | 3.2.3 | MIT |  |
| cytoscape | 3.35.0 | MIT |  |
| cytoscape-cose-bilkent | 4.1.0 | MIT |  |
| cytoscape-fcose | 2.2.0 | MIT |  |
| d3 | 7.9.2 | ISC |  |
| d3-array | 2.12.1 | ISC |  |
| d3-array | 3.2.5 | ISC |  |
| d3-axis | 3.0.1 | ISC |  |
| d3-brush | 3.0.1 | ISC |  |
| d3-chord | 3.0.2 | ISC |  |
| d3-color | 3.1.1 | ISC |  |
| d3-contour | 4.0.3 | ISC |  |
| d3-delaunay | 6.0.6 | ISC |  |
| d3-dispatch | 3.0.2 | ISC |  |
| d3-drag | 3.0.1 | ISC |  |
| d3-dsv | 3.0.2 | ISC |  |
| d3-ease | 3.0.2 | BSD-3-Clause |  |
| d3-fetch | 3.0.2 | ISC |  |
| d3-force | 3.0.1 | ISC |  |
| d3-format | 3.1.3 | ISC |  |
| d3-geo | 3.1.2 | ISC |  |
| d3-hierarchy | 3.1.3 | ISC |  |
| d3-interpolate | 3.0.2 | ISC |  |
| d3-path | 1.0.9 | ISC |  |
| d3-path | 3.1.1 | ISC |  |
| d3-polygon | 3.0.2 | ISC |  |
| d3-quadtree | 3.0.2 | ISC |  |
| d3-random | 3.0.2 | ISC |  |
| d3-sankey | 0.12.3 | BSD-3-Clause |  |
| d3-scale | 4.0.3 | ISC |  |
| d3-scale-chromatic | 3.1.1 | ISC |  |
| d3-selection | 3.0.1 | ISC |  |
| d3-shape | 1.3.7 | ISC |  |
| d3-shape | 3.2.1 | ISC |  |
| d3-time | 3.1.1 | ISC |  |
| d3-time-format | 4.1.1 | ISC |  |
| d3-timer | 3.0.2 | ISC |  |
| d3-transition | 3.0.2 | ISC |  |
| d3-zoom | 3.0.1 | ISC |  |
| dagre-d3-es | 7.0.14 | MIT |  |
| dayjs | 1.11.23 | MIT |  |
| debounce-fn | 4.0.0 | MIT |  |
| debug | 4.4.3 | MIT |  |
| decode-named-character-reference | 1.3.0 | MIT |  |
| decompress-response | 6.0.0 | MIT |  |
| dedent | 1.7.2 | MIT |  |
| deep-extend | 0.6.0 | MIT |  |
| deepmerge | 4.3.1 | MIT |  |
| default-browser | 5.5.1 | MIT |  |
| default-browser-id | 5.0.1 | MIT |  |
| define-lazy-prop | 2.0.0 | MIT |  |
| define-lazy-prop | 3.0.0 | MIT |  |
| delaunator | 5.1.0 | ISC |  |
| dequal | 2.0.3 | MIT |  |
| detect-libc | 2.1.2 | Apache-2.0 |  |
| devlop | 1.1.0 | MIT |  |
| diff | 8.0.4 | BSD-3-Clause |  |
| dompurify | 3.4.18 | (MPL-2.0 OR Apache-2.0) |  |
| dot-prop | 6.0.1 | MIT |  |
| dotenv | 17.4.2 | BSD-2-Clause |  |
| earcut | 3.2.4 | ISC |  |
| electron-to-chromium | 1.5.485 | ISC |  |
| emoji-regex | 10.6.0 | MIT |  |
| end-of-stream | 1.4.5 | MIT |  |
| enquirer | 2.4.1 | MIT |  |
| env-paths | 2.2.1 | MIT |  |
| es-toolkit | 1.53.2 | MIT |  |
| escalade | 3.2.0 | MIT |  |
| escape-string-regexp | 5.0.0 | MIT |  |
| esprima | 4.0.1 | BSD-2-Clause |  |
| estree-util-is-identifier-name | 3.0.0 | MIT |  |
| execa | 5.1.1 | MIT |  |
| execa | 9.6.1 | MIT |  |
| expand-template | 2.0.3 | (MIT OR WTFPL) |  |
| extend | 3.0.2 | MIT |  |
| fast-deep-equal | 3.1.3 | MIT |  |
| fast-glob | 3.3.3 | MIT |  |
| fast-uri | 3.1.9 | BSD-3-Clause |  |
| fastdom | 1.0.12 | MIT |  |
| fastq | 1.20.3 | ISC |  |
| fdir | 6.5.0 | MIT (checked by hand) |  |
| fflate | 0.8.3 | MIT |  |
| figures | 6.1.0 | MIT |  |
| file-uri-to-path | 1.0.0 | MIT |  |
| fill-range | 7.1.1 | MIT |  |
| find-up | 3.0.0 | MIT |  |
| fs-constants | 1.0.0 | MIT |  |
| fs-extra | 11.4.1 | MIT |  |
| fuzzysort | 3.1.0 | MIT |  |
| gensync | 1.0.0-beta.2 | MIT |  |
| get-east-asian-width | 1.7.0 | MIT |  |
| get-own-enumerable-keys | 1.0.0 | MIT |  |
| get-stream | 6.0.1 | MIT |  |
| get-stream | 9.0.1 | MIT |  |
| github-from-package | 0.0.0 | MIT |  |
| gl-matrix | 3.4.4 | MIT |  |
| glob-parent | 5.1.2 | ISC |  |
| graceful-fs | 4.2.12 | BlueOak-1.0.0 |  |
| hachure-fill | 0.5.2 | MIT |  |
| hast-util-to-jsx-runtime | 2.3.7 | MIT |  |
| hast-util-to-text | 4.0.3 | MIT |  |
| hast-util-whitespace | 3.0.0 | MIT |  |
| highlight.js | 11.12.0 | BSD-3-Clause | yes |
| highlight.js | 11.11.2 | BSD-3-Clause |  |
| html-url-attributes | 3.0.1 | MIT |  |
| human-signals | 2.1.0 | Apache-2.0 |  |
| human-signals | 8.0.1 | Apache-2.0 |  |
| iconv-lite | 0.6.3 | MIT |  |
| ieee754 | 1.2.1 | BSD-3-Clause |  |
| ignore | 5.3.2 | MIT |  |
| import-meta-resolve | 4.2.0 | MIT |  |
| inherits | 2.0.4 | ISC |  |
| ini | 1.3.8 | ISC |  |
| inline-style-parser | 0.2.9 | MIT |  |
| internmap | 1.0.1 | ISC |  |
| internmap | 2.0.3 | ISC |  |
| ip-address | 10.7.6 | MIT |  |
| is-alphabetical | 2.0.1 | MIT |  |
| is-alphanumerical | 2.0.1 | MIT |  |
| is-decimal | 2.0.1 | MIT |  |
| is-docker | 2.2.1 | MIT |  |
| is-docker | 3.0.0 | MIT |  |
| is-extglob | 2.1.1 | MIT |  |
| is-glob | 4.0.3 | MIT |  |
| is-hexadecimal | 2.0.1 | MIT |  |
| is-in-ssh | 1.0.0 | MIT |  |
| is-inside-container | 1.0.0 | MIT |  |
| is-interactive | 2.0.0 | MIT |  |
| is-number | 7.0.0 | MIT |  |
| is-obj | 2.0.0 | MIT |  |
| is-obj | 3.0.0 | MIT |  |
| is-plain-obj | 4.1.0 | MIT |  |
| is-regexp | 3.1.0 | MIT |  |
| is-stream | 2.0.1 | MIT |  |
| is-stream | 4.0.1 | MIT |  |
| is-unicode-supported | 2.1.0 | MIT |  |
| is-unicode-supported | 1.3.0 | MIT |  |
| is-wsl | 2.2.0 | MIT |  |
| is-wsl | 3.1.1 | MIT |  |
| isexe | 3.1.5 | ISC |  |
| isexe | 2.0.0 | ISC |  |
| js-tokens | 4.0.0 | MIT |  |
| jsesc | 3.1.0 | MIT |  |
| json-schema-traverse | 1.0.0 | MIT |  |
| json-schema-typed | 7.0.3 | BSD-2-Clause |  |
| json-stringify-pretty-compact | 4.0.0 | MIT |  |
| json5 | 2.2.3 | MIT |  |
| jsonfile | 6.2.1 | MIT |  |
| katex | 0.16.47 | MIT |  |
| kdbush | 4.1.0 | ISC |  |
| khroma | 2.1.0 | MIT (from its license file; package.json has no field) |  |
| kleur | 4.1.5 | MIT |  |
| kleur | 3.0.3 | MIT |  |
| layout-base | 1.0.2 | MIT |  |
| layout-base | 2.0.1 | MIT |  |
| locate-path | 3.0.0 | MIT |  |
| lodash-es | 4.18.1 | MIT |  |
| log-symbols | 6.0.0 | MIT |  |
| longest-streak | 3.1.0 | MIT |  |
| lowlight | 3.3.0 | MIT |  |
| lru-cache | 5.1.1 | ISC |  |
| lucide-react | 1.73.0 | ISC | yes |
| maplibre-gl | 6.18.0 | BSD-3-Clause | yes |
| markdown-table | 3.1.0 | MIT |  |
| marked | 16.4.2 | MIT |  |
| mdast-util-find-and-replace | 3.0.4 | MIT |  |
| mdast-util-from-markdown | 2.1.0 | MIT |  |
| mdast-util-gfm | 3.1.0 | MIT |  |
| mdast-util-gfm-autolink-literal | 2.1.0 | MIT |  |
| mdast-util-gfm-footnote | 2.1.0 | MIT |  |
| mdast-util-gfm-strikethrough | 2.0.1 | MIT |  |
| mdast-util-gfm-table | 2.0.1 | MIT |  |
| mdast-util-gfm-task-list-item | 2.0.1 | MIT |  |
| mdast-util-mdx-expression | 2.0.1 | MIT |  |
| mdast-util-mdx-jsx | 3.2.1 | MIT |  |
| mdast-util-mdxjs-esm | 2.0.1 | MIT |  |
| mdast-util-phrasing | 4.1.0 | MIT |  |
| mdast-util-to-hast | 13.2.2 | MIT |  |
| mdast-util-to-markdown | 2.2.3 | MIT |  |
| mdast-util-to-string | 4.0.0 | MIT |  |
| merge-stream | 2.0.0 | MIT |  |
| merge2 | 1.4.1 | MIT |  |
| mermaid | 11.17.2 | MIT | yes |
| micromark | 4.0.3 | MIT |  |
| micromark-core-commonmark | 2.0.4 | MIT |  |
| micromark-extension-gfm | 3.0.0 | MIT |  |
| micromark-extension-gfm-autolink-literal | 2.1.0 | MIT |  |
| micromark-extension-gfm-footnote | 2.1.0 | MIT |  |
| micromark-extension-gfm-strikethrough | 2.1.0 | MIT |  |
| micromark-extension-gfm-table | 2.1.2 | MIT |  |
| micromark-extension-gfm-tagfilter | 2.0.0 | MIT |  |
| micromark-extension-gfm-task-list-item | 2.1.0 | MIT |  |
| micromark-factory-destination | 2.0.1 | MIT |  |
| micromark-factory-label | 2.0.1 | MIT |  |
| micromark-factory-space | 2.1.0 | MIT |  |
| micromark-factory-title | 2.0.1 | MIT |  |
| micromark-factory-whitespace | 2.0.1 | MIT |  |
| micromark-util-character | 2.1.1 | MIT |  |
| micromark-util-chunked | 2.0.1 | MIT |  |
| micromark-util-classify-character | 2.0.1 | MIT |  |
| micromark-util-combine-extensions | 2.0.1 | MIT |  |
| micromark-util-decode-numeric-character-reference | 2.0.2 | MIT |  |
| micromark-util-decode-string | 2.0.1 | MIT |  |
| micromark-util-edit-map | 1.0.0 | MIT |  |
| micromark-util-encode | 2.0.1 | MIT |  |
| micromark-util-html-tag-name | 2.0.1 | MIT |  |
| micromark-util-normalize-identifier | 2.0.1 | MIT |  |
| micromark-util-resolve-all | 2.0.1 | MIT |  |
| micromark-util-sanitize-uri | 2.0.1 | MIT |  |
| micromark-util-subtokenize | 2.1.0 | MIT |  |
| micromark-util-symbol | 2.0.1 | MIT |  |
| micromark-util-types | 2.0.3 | MIT |  |
| micromatch | 4.0.8 | MIT |  |
| mimic-fn | 3.1.0 | MIT |  |
| mimic-fn | 2.1.0 | MIT |  |
| mimic-function | 5.0.1 | MIT |  |
| mimic-response | 3.1.0 | MIT |  |
| minimatch | 10.2.6 | ISC |  |
| minimist | 1.2.8 | MIT |  |
| mkdirp-classic | 0.5.3 | MIT |  |
| ms | 2.1.3 | MIT |  |
| murmurhash-js | 1.0.0 | MIT |  |
| nanoid | 3.3.20 | MIT |  |
| napi-build-utils | 2.0.0 | MIT |  |
| next | 16.4.6 | MIT | yes |
| node-abi | 3.101.0 | MIT |  |
| node-releases | 2.0.64 | MIT |  |
| npm-run-path | 4.0.1 | MIT |  |
| npm-run-path | 6.0.0 | MIT |  |
| object-treeify | 1.1.33 | MIT |  |
| once | 1.4.0 | ISC |  |
| onetime | 5.1.2 | MIT |  |
| onetime | 7.0.0 | MIT |  |
| open | 8.4.2 | MIT |  |
| open | 11.0.4 | MIT |  |
| ora | 8.2.0 | MIT |  |
| p-limit | 2.3.0 | MIT |  |
| p-locate | 3.0.0 | MIT |  |
| p-try | 2.2.0 | MIT |  |
| package-manager-detector | 1.9.0 | MIT |  |
| parse-entities | 4.0.2 | MIT |  |
| parse-ms | 4.0.0 | MIT |  |
| path-browserify | 1.0.1 | MIT |  |
| path-data-parser | 0.1.0 | MIT |  |
| path-exists | 3.0.0 | MIT |  |
| path-key | 3.1.1 | MIT |  |
| path-key | 4.0.0 | MIT |  |
| pbf | 5.1.2 | BSD-3-Clause |  |
| picocolors | 1.1.1 | ISC |  |
| picomatch | 4.0.7 | MIT |  |
| picomatch | 2.3.2 | MIT |  |
| pkg-up | 3.1.0 | MIT |  |
| pmtiles | 4.5.0 | BSD-3-Clause | yes |
| points-on-curve | 0.2.0 | MIT |  |
| points-on-path | 0.2.1 | MIT |  |
| postcss | 8.5.23 | MIT |  |
| postcss-selector-parser | 7.2.1 | MIT |  |
| potpack | 2.1.0 | ISC |  |
| powershell-utils | 0.2.1 | MIT |  |
| prebuild-install | 7.1.3 | MIT |  |
| pretty-ms | 9.3.1 | MIT |  |
| prompts | 2.4.2 | MIT |  |
| property-information | 7.2.0 | MIT |  |
| protocol-buffers-schema | 3.6.1 | MIT |  |
| pump | 3.0.4 | MIT |  |
| queue-microtask | 1.2.3 | MIT |  |
| quickselect | 3.0.0 | ISC |  |
| rc | 1.2.8 | (BSD-2-Clause OR MIT OR Apache-2.0) |  |
| react | 19.3.0 | MIT | yes |
| react-dom | 19.3.0 | MIT | yes |
| react-markdown | 10.1.0 | MIT | yes |
| readable-stream | 3.6.2 | MIT |  |
| recast | 0.23.21 | MIT |  |
| rehype-highlight | 7.0.2 | MIT | yes |
| remark-gfm | 4.0.1 | MIT | yes |
| remark-parse | 11.0.0 | MIT |  |
| remark-rehype | 11.1.2 | MIT |  |
| remark-stringify | 11.0.0 | MIT |  |
| require-from-string | 2.0.2 | MIT |  |
| reselect | 5.3.0 | MIT |  |
| resolve-protobuf-schema | 2.1.0 | MIT |  |
| restore-cursor | 5.1.0 | MIT |  |
| reusify | 1.1.0 | MIT |  |
| robust-predicates | 3.0.3 | Unlicense |  |
| roughjs | 4.6.6 | MIT |  |
| run-applescript | 7.1.0 | MIT |  |
| run-parallel | 1.2.0 | MIT |  |
| rw | 1.3.3 | BSD-3-Clause |  |
| safe-buffer | 5.2.1 | MIT |  |
| safer-buffer | 2.1.2 | MIT |  |
| scheduler | 0.28.0 | MIT |  |
| semver | 7.8.6 | ISC |  |
| semver | 6.3.2 | ISC |  |
| shadcn | 4.23.0 | MIT | yes |
| sharp | 0.35.5 | Apache-2.0 |  |
| shebang-command | 2.0.0 | MIT |  |
| shebang-regex | 3.0.0 | MIT |  |
| signal-exit | 3.0.7 | ISC |  |
| signal-exit | 4.1.0 | ISC |  |
| simple-concat | 1.0.1 | MIT |  |
| simple-get | 4.0.1 | MIT |  |
| sisteransi | 1.0.5 | MIT |  |
| smart-buffer | 4.2.0 | MIT |  |
| socks | 2.8.10 | MIT |  |
| source-map | 0.6.1 | BSD-3-Clause |  |
| source-map-js | 1.2.2 | BSD-3-Clause |  |
| space-separated-tokens | 2.0.2 | MIT |  |
| stdin-discarder | 0.2.2 | MIT |  |
| strictdom | 1.0.1 | MIT |  |
| string_decoder | 1.3.0 | MIT |  |
| string-width | 7.2.0 | MIT |  |
| stringify-entities | 4.0.4 | MIT |  |
| stringify-object | 5.0.0 | BSD-2-Clause |  |
| strip-ansi | 6.0.1 | MIT |  |
| strip-ansi | 7.2.0 | MIT |  |
| strip-bom | 3.0.0 | MIT |  |
| strip-final-newline | 2.0.0 | MIT |  |
| strip-final-newline | 4.0.0 | MIT |  |
| strip-json-comments | 2.0.1 | MIT |  |
| style-to-object | 2.0.2 | MIT |  |
| styled-jsx | 5.1.6 | MIT |  |
| stylis | 4.4.0 | MIT |  |
| systeminformation | 5.33.22 | MIT |  |
| tar-fs | 2.1.5 | MIT |  |
| tar-stream | 2.2.0 | MIT |  |
| tiny-invariant | 1.3.3 | MIT |  |
| tinyexec | 1.3.1 | MIT |  |
| tinyqueue | 3.0.0 | ISC |  |
| to-regex-range | 5.0.1 | MIT |  |
| trim-lines | 3.0.1 | MIT |  |
| trough | 2.2.0 | MIT |  |
| ts-dedent | 2.3.0 | MIT |  |
| ts-morph | 26.0.0 | MIT |  |
| tsconfig-paths | 4.2.0 | MIT |  |
| tslib | 2.9.1 | 0BSD |  |
| tunnel-agent | 0.6.0 | Apache-2.0 |  |
| tw-animate-css | 1.4.0 | MIT | yes |
| type-fest | 4.41.0 | (MIT OR CC0-1.0) |  |
| undici | 7.30.2 | MIT |  |
| unicorn-magic | 0.3.0 | MIT |  |
| unified | 11.0.5 | MIT |  |
| unist-util-is | 6.0.1 | MIT |  |
| unist-util-position | 5.0.0 | MIT |  |
| unist-util-stringify-position | 4.0.0 | MIT |  |
| unist-util-visit | 5.2.0 | MIT |  |
| unist-util-visit-parents | 6.1.0 | MIT |  |
| universalify | 2.0.1 | MIT |  |
| update-browserslist-db | 1.3.4 | MIT |  |
| use-sync-external-store | 1.7.0 | MIT |  |
| util-deprecate | 1.0.2 | MIT |  |
| uuid | 14.0.3 | MIT |  |
| validate-npm-package-name | 7.0.2 | ISC |  |
| vfile | 6.0.3 | MIT |  |
| vfile-message | 4.0.4 | MIT |  |
| which | 4.0.0 | ISC |  |
| which | 2.0.2 | ISC |  |
| wrappy | 1.0.2 | ISC |  |
| wsl-utils | 1.0.1 | MIT |  |
| yallist | 3.1.1 | ISC |  |
| yocto-spinner | 1.2.2 | MIT |  |
| yoctocolors | 2.2.0 | MIT |  |
| zod | 4.6.7 | MIT |  |
| zwitch | 2.0.4 | MIT |  |

## npm runtime dependencies of the hive process (`hive/`)

112 packages (`npm ls --omit=dev --all` in `hive/`). By licence: Apache-2.0 OR MIT: 68, MIT: 40, Apache-2.0: 3, BlueOak-1.0.0: 1.

| Package | Version | Licence (package.json) | Direct |
|---|---|---|---|
| @achingbrain/nat-port-mapper | 4.0.5 | Apache-2.0 OR MIT |  |
| @achingbrain/ssdp | 4.2.4 | Apache-2.0 OR MIT |  |
| @chainsafe/as-chacha20poly1305 | 0.1.0 | Apache-2.0 |  |
| @chainsafe/as-sha256 | 1.2.5 | Apache-2.0 |  |
| @chainsafe/is-ip | 2.1.0 | MIT |  |
| @chainsafe/libp2p-noise | 17.0.0 | Apache-2.0 OR MIT | yes |
| @chainsafe/libp2p-yamux | 8.0.1 | Apache-2.0 OR MIT | yes |
| @chainsafe/netmask | 2.0.0 | MIT |  |
| @dnsquery/dns-packet | 6.1.1 | MIT |  |
| @leichtgewicht/ip-codec | 2.0.5 | MIT |  |
| @libp2p/autonat | 3.0.32 | Apache-2.0 OR MIT | yes |
| @libp2p/circuit-relay-v2 | 4.2.17 | Apache-2.0 OR MIT | yes |
| @libp2p/crypto | 5.2.0 | Apache-2.0 OR MIT | yes |
| @libp2p/dcutr | 3.0.32 | Apache-2.0 OR MIT | yes |
| @libp2p/identify | 4.1.18 | Apache-2.0 OR MIT | yes |
| @libp2p/interface | 3.4.0 | Apache-2.0 OR MIT |  |
| @libp2p/interface-internal | 3.2.2 | Apache-2.0 OR MIT |  |
| @libp2p/logger | 6.2.16 | Apache-2.0 OR MIT |  |
| @libp2p/mdns | 12.0.36 | Apache-2.0 OR MIT | yes |
| @libp2p/multistream-select | 7.0.32 | Apache-2.0 OR MIT |  |
| @libp2p/peer-collections | 7.0.32 | Apache-2.0 OR MIT |  |
| @libp2p/peer-id | 6.0.18 | Apache-2.0 OR MIT | yes |
| @libp2p/peer-record | 9.0.19 | Apache-2.0 OR MIT |  |
| @libp2p/peer-store | 12.0.32 | Apache-2.0 OR MIT |  |
| @libp2p/ping | 3.1.17 | Apache-2.0 OR MIT | yes |
| @libp2p/tcp | 11.0.32 | Apache-2.0 OR MIT | yes |
| @libp2p/upnp-nat | 4.0.32 | Apache-2.0 OR MIT | yes |
| @libp2p/utils | 7.4.5 | Apache-2.0 OR MIT | yes |
| @libp2p/websockets | 10.1.25 | Apache-2.0 OR MIT | yes |
| @multiformats/dns | 1.0.15 | Apache-2.0 OR MIT |  |
| @multiformats/multiaddr | 13.0.3 | Apache-2.0 OR MIT | yes |
| @multiformats/multiaddr-matcher | 3.0.2 | Apache-2.0 OR MIT |  |
| @multiformats/multiaddr-to-uri | 12.0.0 | Apache-2.0 OR MIT |  |
| @noble/ciphers | 2.4.0 | MIT |  |
| @noble/curves | 2.4.0 | MIT |  |
| @noble/hashes | 2.4.0 | MIT |  |
| @sindresorhus/fnv1a | 3.1.0 | MIT |  |
| @types/dns-packet | 5.6.5 | MIT |  |
| @types/multicast-dns | 7.2.4 | MIT |  |
| @types/node | 26.6.6 | MIT |  |
| abort-error | 1.0.2 | Apache-2.0 OR MIT |  |
| any-signal | 4.2.0 | Apache-2.0 OR MIT |  |
| cborg | 6.2.1 | Apache-2.0 |  |
| datastore-core | 12.0.1 | Apache-2.0 OR MIT |  |
| delay | 7.0.0 | MIT |  |
| dns-packet | 5.6.1 | MIT |  |
| err-code | 3.0.1 | MIT |  |
| eventemitter3 | 5.0.4 | MIT |  |
| freeport-promise | 2.0.0 | Apache-2.0 OR MIT |  |
| hashlru | 2.3.0 | MIT |  |
| interface-datastore | 10.0.1 | Apache-2.0 OR MIT |  |
| interface-store | 8.0.0 | Apache-2.0 OR MIT |  |
| is-electron | 2.2.2 | MIT |  |
| is-loopback-addr | 2.1.0 | MIT |  |
| is-network-error | 1.3.2 | MIT |  |
| is-plain-obj | 2.1.0 | MIT |  |
| it-all | 3.0.11 | Apache-2.0 OR MIT |  |
| it-drain | 3.0.12 | Apache-2.0 OR MIT |  |
| it-filter | 3.1.6 | Apache-2.0 OR MIT |  |
| it-length-prefixed | 11.0.1 | Apache-2.0 OR MIT |  |
| it-map | 3.1.6 | Apache-2.0 OR MIT |  |
| it-merge | 3.0.15 | Apache-2.0 OR MIT |  |
| it-parallel | 3.0.16 | Apache-2.0 OR MIT |  |
| it-peekable | 3.0.10 | Apache-2.0 OR MIT |  |
| it-pipe | 3.0.1 | Apache-2.0 OR MIT |  |
| it-pushable | 3.2.4 | Apache-2.0 OR MIT |  |
| it-queue | 1.1.4 | Apache-2.0 OR MIT |  |
| it-queueless-pushable | 2.0.5 | Apache-2.0 OR MIT |  |
| it-reader | 7.0.0 | Apache-2.0 OR MIT |  |
| it-sort | 3.0.11 | Apache-2.0 OR MIT |  |
| it-stream-types | 2.0.4 | Apache-2.0 OR MIT |  |
| it-take | 3.0.11 | Apache-2.0 OR MIT |  |
| libp2p | 3.5.1 | Apache-2.0 OR MIT | yes |
| main-event | 1.0.5 | Apache-2.0 OR MIT |  |
| merge-options | 3.0.4 | MIT |  |
| mortice | 3.3.1 | Apache-2.0 OR MIT |  |
| ms | 4.0.0-nightly.202508271359 | MIT |  |
| multicast-dns | 7.2.5 | MIT |  |
| multiformats | 14.0.5 | Apache-2.0 OR MIT |  |
| multiformats | 13.4.2 | Apache-2.0 OR MIT |  |
| nanoid | 6.0.2 | MIT |  |
| netmask | 2.1.1 | MIT |  |
| p-defer | 4.0.1 | MIT |  |
| p-event | 8.0.2 | MIT |  |
| p-queue | 9.3.5 | MIT |  |
| p-retry | 8.0.1 | MIT |  |
| p-timeout | 8.1.0 | MIT |  |
| p-timeout | 7.0.2 | MIT |  |
| progress-events | 1.1.0 | Apache-2.0 OR MIT |  |
| protons-runtime | 5.6.0 | Apache-2.0 OR MIT |  |
| protons-runtime | 7.1.2 | Apache-2.0 OR MIT |  |
| race-event | 1.6.1 | Apache-2.0 OR MIT |  |
| race-signal | 2.0.2 | Apache-2.0 OR MIT |  |
| random-int | 3.1.0 | MIT |  |
| retimeable-signal | 1.0.1 | Apache-2.0 OR MIT |  |
| sax | 1.6.1 | BlueOak-1.0.0 |  |
| supports-color | 10.2.2 | MIT |  |
| thunky | 1.1.0 | MIT |  |
| uint8-varint | 2.0.5 | Apache-2.0 OR MIT |  |
| uint8-varint | 3.0.0 | Apache-2.0 OR MIT |  |
| uint8arraylist | 3.0.2 | Apache-2.0 OR MIT |  |
| uint8arraylist | 2.4.9 | Apache-2.0 OR MIT |  |
| uint8arrays | 6.1.1 | Apache-2.0 OR MIT |  |
| uint8arrays | 5.1.1 | Apache-2.0 OR MIT |  |
| undici-types | 8.9.0 | MIT |  |
| unlimited-timeout | 0.1.0 | MIT |  |
| utf8-codec | 1.0.0 | MIT |  |
| weald | 1.1.3 | Apache-2.0 OR MIT |  |
| wherearewe | 2.0.1 | Apache-2.0 OR MIT |  |
| ws | 8.23.0 | MIT |  |
| xml2js | 0.6.2 | MIT |  |
| xmlbuilder | 11.0.1 | MIT |  |


## How to refresh this file

Run `npm ls --omit=dev --all --json` in the repository and in `hive/`, read the `license` field of
each package, and check anything that is not a plain permissive licence by hand. Re-check the
non-npm table when `install.sh`, `learn/requirements-*.txt` or the packs change.
