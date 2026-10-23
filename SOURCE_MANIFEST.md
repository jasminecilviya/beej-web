# Beej — source manifest

Live: https://site-5d7f7c49643846d3ae0fa48e7ee72720.freebuff.page/

Engine v1.2.0 · 22 crops · 2,200 training rows · 25 unit tests · 36 live API checks.

Deployed: 2026-10-23T17:00:28Z (includes the plan-narration and voice-fallback fixes).

## Deployed artifacts (not tracked; run `npm run build`)

```
dist-worker/index.js        9e04e50603a670c20a4151d9e3e74c6189791a273e0ec09584b88795b013e3ee
dist/assets/index-Bwio46rJ.js  0ceeeb5b8b6645b01a926f279c413c102fbdcb183f1979f52a2b2fb05268c10d
dist/assets/index-bCJ6Kiwf.css 5903c6ff40630e77b511444b38d6d99e7a169747354d4b6afd15affc110e3de8
```

## Tracked source

| Lines | SHA-256 | File |
|---:|---|---|
| 14 | `a7fa1c134d6ec175f20636dda4ec1c09ddf05d71d05a5c32afac024339672fd0` | .gitignore |
| 355 | `f081465c974c7125e934b4659bb762ad8d46c4d8437e0b42b04525ed57afbe2a` | PITCH.md |
| 2201 | `808e1d84a544647f1ab2fdae04f434b1842692d6be09eee18a5c2d43eb78d77c` | data/crop_recommendation.csv |
| 23 | `991edf56fec35c07e804e8ade642edc7735c10d0827603c44f3be49c00a06e5a` | index.html |
| 7 | `567415a3ac7861050649d644b02bdabfb616ddb831f04b376b0a77256a523535` | manifest.sites.json |
| 5 | `2c28f1c666cdfa2932ec02554e546e6b6ae4b843855e26bb6ba1648b4ce11269` | neon.ts |
| 3624 | `0197c704656a5e9be500266c98764b0710ede02503c6fa4065aaba54d2481ae0` | package-lock.json |
| 38 | `d487006736136fce325d1923f8a85afbd190f541a022a5c01325f640a746792a` | package.json |
| 361 | `0ba6f2e37ac4055735da4a649bca83b6869e1945e48d2610dbc5beb367fbedcb` | shared/crops.ts |
| 576 | `7a1e3a33da2ac7823e11f3b52df6d9cb8f7948c9aa7e5fa5ff3e1eaada4e56f1` | shared/engine.ts |
| 591 | `53a468384e905848f0faef87f36c2e323cc0b0f97ceaeda18931760ac87908ec` | shared/model.ts |
| 170 | `8b3c3a64aac473432a40847c54d55a021baaed57f090899dbf8d77e783ada949` | shared/types.ts |
| 390 | `2ee2311cd10fb3dc207d2bc0f1ac04fb9172aa5975afb21bbccc76d7dc6fc743` | src/App.tsx |
| 328 | `fbed528b36f4d83b92dd20e89ba9a529e881e61d46efab383466342d340a38f6` | src/components/Advisor.tsx |
| 276 | `35e8d04e7a325169bfe1c39c981a200d72e77f33c817cda29604cb1f86204bf0` | src/components/ProfileForm.tsx |
| 322 | `22b080c20df51300d7ef1f2d06b04d05143c2b88091c92d453606f09b1a76a66` | src/components/Results.tsx |
| 190 | `7b4365d62edc4ff86813555c736574f6508b8eeb8fd72048768a4121f51475f9` | src/components/ui.tsx |
| 154 | `0100b36707edca44058772e5135d3c53bb88a482bdd98f211093c559d664e739` | src/lib/api.ts |
| 88 | `6a6d5f429a4192c81949b6190299674db64fd2fcf02780bb345f212ec45e9a62` | src/lib/climate.ts |
| 358 | `b10367d5b45ed369d843d592d11154a9a70c77f640c7d2110c75f7ab9c652d14` | src/lib/i18n.ts |
| 56 | `4cb9f87453b18c15c75c33ecc9034b5ba1d0af47f1e882999b65666b8ef9f023` | src/lib/store.ts |
| 13 | `4f13ba8236b872c2db4c3eb2dfd9a9544b3ca0388dd38c8427e1e1ca40489df4` | src/main.tsx |
| 785 | `40e6cdca2cbce73fd1512e47ae5516dbbafb9acf064df150e7b7e4f70052dbae` | src/styles.css |
| 288 | `354e6c4d63a68e3b0dab7f405c34b388ce736a7491d5b6346bd46ae1e26b223c` | tests/engine.test.ts |
| 245 | `95356ba42b77a97c818075f0edac601659bae4c211e613c08f4f732694d0ed49` | tools/e2e.mjs |
| 116 | `fd96cc6f6bc6e66d16fe926aace61f2db149f44c0259cc1a2c44b180f8f86c87` | tools/train.mjs |
| 24 | `b24fd15ea6c5cf61b7be6933494f47faeb2d4897a56558811de630bf4b384c09` | tsconfig.json |
| 19 | `a8ec30939919dbf29776aa0d7f68bde54db64b0aaeaacce27f04013366ab8b69` | tsconfig.worker.json |
| 26 | `bb3ca68ddfc93924f947e1f739eddae38e72ef96dd50360a2f2da6222caedaf9` | vite.config.ts |
| 299 | `3d34bc27aa9ee497fd404d85b18b50be686105f88d2ed76c913e4fca6a04653f` | worker/db.ts |
| 17 | `3c455715018d3bbb095fa4d371f06835b9522bdeb6bd35fab25a06df8fb20328` | worker/env.ts |
| 145 | `41c82dbfdd066a31522c71e2a785a039854d79e3ee6228cfe4f4ccdc7c219aca` | worker/groq.ts |
| 456 | `eb546adeaffab3c297f7a48ed5c0ee389d40164d7a9e7d0be24f0f638ac1bd5e` | worker/index.ts |
| 13 | `53571bc3a273547f384a921ffac52d2fcd055308719da80a78c959f795e122b4` | wrangler.toml |

## Rebuild

```bash
npm ci
npm run typecheck && npm test
npm run build
npm run worker   # API on :8787
npm run dev      # UI on :5273
```
