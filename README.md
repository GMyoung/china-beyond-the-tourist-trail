# China Beyond the Tourist Trail

An English travel guide for a first visit to Chongqing, Zhangjiajie, Furong and western Hubei.

[Open the guide](https://gmyoung.github.io/china-beyond-the-tourist-trail/)

## Run locally

Install Hugo Extended 0.171.0, then run:

```sh
hugo server
```

The production build is `hugo --minify`. It writes to `public/`. GitHub Actions publishes the main branch to GitHub Pages. No API key, user account, application server or JavaScript build is required.

## Edit the guide

- The page is one long scroll in travel order: cover, how it works, the route, ways to go, then each stop with the journey to it in between, Dunhuang as a separate trip, the journal and the reading list.
- `data/destinations.json` holds each stop: Chinese name (`zh`), the transfer that leads to it (`leg`, `legKind` = rail, road or boat), extra photos (`strip`) and nearby gems (`nearby`). `data/citywalk.json`, `data/transport.json`, `data/gems.json`, `data/apps.json`, `data/checklist.json`, `data/guides.json`, `data/trips.json` and `data/sources.json` hold the rest.
- `layouts/partials/sheets.html` holds the bottom sheets: Route, Before you fly (checklist, apps, entry and money), On the trip (driver name card, transfers and tips per stop) and the composer for new journal moments.
- `static/assets/guide.css` and `static/assets/guide.js` hold all styling and behavior. No framework or build step. Scroll effects run from one requestAnimationFrame loop that only updates scenes on screen, and respect reduced motion.
- The journal (stamps, photos, selfies, food and notes) is stored only in the visitor's browser: stamps in localStorage, moments with resized photos in IndexedDB. Nothing is uploaded. "Save a copy" exports a self-contained HTML file.

Before changing rail timings or entry guidance, check 12306 and official immigration sources again. Only show visit or transfer durations when a linked source gives a figure for the specific walk, rail leg or road journey. Download links and outside map services can vary by region.

Photographs and app graphics retain their respective rights and terms. Per-image credits, licenses and originals are listed on the site and in `data/photos.json`. Photo files are resized WebP copies. App marks are used to identify their official apps. The site is a noncommercial travel guide.
