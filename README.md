# SlopOTY

a chrome extension that gives [albumoftheyear.org](https://www.albumoftheyear.org) a calmer, apple music inspired look without changing its layout.

## what it does

- restyles every page: home, charts, artists, users, lists and forms
- liquid glass on the top bar, menus, buttons and score panel, with real edge refraction
- blurred album art behind the album header
- large scores with a thin bar, and decimals (93.9 instead of 94) when the page provides them
- cleaner track lists, reviews, album grids, artwork and navigation
- follows the site's light or dark theme
- a popup to switch each of these on or off, or everything at once

it works alongside [DontInfluenceMe](https://github.com/flshpog/DontInfluenceMe): anything that hides stays hidden, including the decimals and bars.

## install

1. download or clone this repo.
2. open `chrome://extensions` and turn on **developer mode**.
3. click **load unpacked** and select the repo folder.

## test

needs playwright and a copy of DontInfluenceMe. this uses a stand-in page, not the live site.

```bash
node test/run.js ../DontInfluenceMe screenshots
node test/run.js ../DontInfluenceMe screenshots "live markup"   # one section
```

the bundled font is [inter](https://rsms.me/inter/), under the SIL open font license (`fonts/LICENSE`).
