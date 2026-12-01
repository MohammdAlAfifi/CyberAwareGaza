# Dependency remediation ledger

Original: 23 advisories. Final: 3 registry warnings. These are package warnings, not counts of demonstrated application exploits.

| Advisory | Package | Official first patch | Local disposition |
|---|---|---|---|
| [GHSA-67mh-4wv8-2f99](https://github.com/evanw/esbuild/security/advisories/GHSA-67mh-4wv8-2f99) | esbuild | 0.25.0 | UNRESOLVED / CONDITIONAL |
| [GHSA-w5hq-g745-h8pq](https://github.com/uuidjs/uuid/security/advisories/GHSA-w5hq-g745-h8pq) | uuid | 12.0.1 | UNRESOLVED / CONDITIONAL |
| [GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) | source-map-js | 1.2.2 | FIXED LOCALLY (affected version removed) |
| [GHSA-3w37-wq28-93x7](https://github.com/vercel/next.js/security/advisories/GHSA-3w37-wq28-93x7) | next | 16.3.8 | FIXED LOCALLY (affected version removed) |
| [GHSA-4jqv-mc3x-m676](https://github.com/vercel/next.js/security/advisories/GHSA-4jqv-mc3x-m676) | next | 16.3.8 | FIXED LOCALLY (affected version removed) |
| [GHSA-39w2-rjm5-chcv](https://github.com/vercel/next.js/security/advisories/GHSA-39w2-rjm5-chcv) | next | 16.3.8 | FIXED LOCALLY (affected version removed) |
| [GHSA-f87g-xv8r-7p7x](https://github.com/vercel/next.js/security/advisories/GHSA-f87g-xv8r-7p7x) | next | 16.3.8 | FIXED LOCALLY (affected version removed) |
| [GHSA-mcj8-r9mp-w47p](https://github.com/vercel/next.js/security/advisories/GHSA-mcj8-r9mp-w47p) | next | 16.3.8 | FIXED LOCALLY (affected version removed) |
| [GHSA-cjq9-62q9-8jv4](https://github.com/vercel/next.js/security/advisories/GHSA-cjq9-62q9-8jv4) | next | 16.3.8 | FIXED LOCALLY (affected version removed) |
| [GHSA-698v-4r3x-3vcv](https://github.com/vitejs/launch-editor/security/advisories/GHSA-698v-4r3x-3vcv) | vite | 8.3.3 | FIXED LOCALLY (affected version removed) |
| [GHSA-r825-w8mm-5pxw](https://github.com/vitejs/launch-editor/security/advisories/GHSA-r825-w8mm-5pxw) | vite | 8.3.3 | FIXED LOCALLY (affected version removed) |
| [GHSA-587h-7wmj-h5pm](https://github.com/vitejs/launch-editor/security/advisories/GHSA-587h-7wmj-h5pm) | vite | 8.3.3 | FIXED LOCALLY (affected version removed) |
| [GHSA-9jrq-w75r-8gcw](https://github.com/vitejs/vite/security/advisories/GHSA-9jrq-w75r-8gcw) | vite | 8.3.3 | FIXED LOCALLY (affected version removed) |
| [GHSA-rq7h-c2jc-7f22](https://github.com/vitejs/vite/security/advisories/GHSA-rq7h-c2jc-7f22) | vite | 8.3.3 | FIXED LOCALLY (affected version removed) |
| [GHSA-vfpm-58rq-9qcg](https://github.com/vitejs/vite/security/advisories/GHSA-vfpm-58rq-9qcg) | vite | 8.3.3 | FIXED LOCALLY (affected version removed) |
| [GHSA-qxg6-89mg-rqv8](https://github.com/vitest-dev/vitest/security/advisories/GHSA-qxg6-89mg-rqv8) | @vitest/mocker | 5.0.3 | FIXED LOCALLY (affected version removed) |
| [GHSA-xp26-3454-mjgp](https://github.com/vitest-dev/vitest/security/advisories/GHSA-xp26-3454-mjgp) | @vitest/mocker | 5.0.3 | FIXED LOCALLY (affected version removed) |
| [GHSA-2464-fhr4-w9xw](https://github.com/vercel/next.js/security/advisories/GHSA-2464-fhr4-w9xw) | next | 16.4.1 | FIXED LOCALLY (affected version removed) |
| [GHSA-p3m5-59mp-jv5r](https://github.com/vercel/next.js/security/advisories/GHSA-p3m5-59mp-jv5r) | next | 16.4.1 | FIXED LOCALLY (affected version removed) |
| [GHSA-h694-7cp9-m8p3](https://github.com/vercel/next.js/security/advisories/GHSA-h694-7cp9-m8p3) | next | 16.3.8 | FIXED LOCALLY (affected version removed) |
| [GHSA-673q-mjm6-r5xr](https://github.com/vercel/next.js/security/advisories/GHSA-673q-mjm6-r5xr) | next | 16.4.1 | FIXED LOCALLY (affected version removed) |
| [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) | zod | 4.6.6 | FIXED LOCALLY (affected version removed) |
| [GHSA-g3hv-75wg-m249](https://github.com/isaacs/minimatch/security/advisories/GHSA-g3hv-75wg-m249) | minimatch | 11.0.1 | UNRESOLVED / CONDITIONAL |

- **GHSA-67mh-4wv8-2f99:** Only the old Drizzle esm-loader toolchain remains affected. The advisory concerns an exposed esbuild development server, not build/CLI use. No such server was run. Updating 0.18 to 0.24 through an override would cross the parent compatibility boundary; await a reviewed parent upgrade.
- **GHSA-w5hq-g745-h8pq:** ExcelJS reviewed call sites use v4. The affected v3/v5/v6 caller-buffer functions are not used; no XLSX uploads exist. Do not force uuid 11 into an ExcelJS dependency declaring uuid 8.
- **GHSA-g3hv-75wg-m249:** Lint tooling only. Vendor describes attacker-controlled glob preprocessing with optimizationLevel >= 2. Application requests do not supply lint globs. Parent toolchain currently declares minimatch 10; do not force major 11 into it.

All 23 identities/package names matched the saved official GitHub advisory records. Zod now has a primary upstream fix reference and was patched; differences between registry and official severity labels are preserved in JSON. The installed sharp workaround remains present, but the Next upgrade also removes that version-range warning. Production installed dependencies remain uninspected.

Final versions: next 16.4.1, zod 4.6.6, vitest 5.0.3, vite 8.3.3, eslint-config-next 16.4.1, sharp 0.35.5.

See `official-fetch.json`, individual official records, `audit-before.json`, `audit-after-direct.json`, `audit-final.json` (intermediate), and final `audit-after-vite.json`.
