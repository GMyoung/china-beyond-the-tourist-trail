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

- `data/destinations.json` contains destination stories. `data/citywalk.json` contains the ordered Chongqing walking stops and Chinese map search terms. `data/transport.json` contains transfers and their sources. `data/map.json` contains approximate WGS84 locations.
- `data/gems.json`, `data/apps.json`, `data/checklist.json` and `data/guides.json` contain the rest of the content.
- `layouts/` uses the cover, connection timeline, navy and emerald palette, and photo cards from the Chinese [Suzhou two-day travel guide by siyuan-yuan](https://github.com/siyuan-yuan/suzhou/tree/ea730fdc6193c451d5aaf13bbe736cd0bc145988), adapted for the existing Hugo guide. See `static/vendor/suzhou-MIT` for the template license. The site's original iWriter scaffolding is credited in `LICENSE`.
- `static/assets/` contains the guide’s stylesheet, browser interactions and bundled route data. Original titles, publishers and attributed summaries are stored in `data/sources.json`. Editorial trip choices are stored in `data/trips.json`. The feed reveals destination stories in small batches and each chapter has a sticky heading. Business travel advice is in `layouts/partials/business.html`. The optional connection map initializes when opened. Leaflet uses WGS84 source coordinates with a Web Mercator view. AMap links use Chinese keyword searches, so they do not pass WGS84 coordinates into a GCJ-02 map.

Before changing rail timings or entry guidance, check 12306 and official immigration sources again. Road geometry is based on OpenStreetMap routing. Only show visit or transfer durations when a linked source gives a figure for the specific walk, rail leg or road journey. Download links and outside map services can vary by region.

Photographs and app graphics retain their respective rights and terms. Per-image credits, licenses and originals are listed on the site and in `data/photos.json`. Photo files are resized WebP copies. App marks are used to identify their official apps. The site is a noncommercial travel guide.
