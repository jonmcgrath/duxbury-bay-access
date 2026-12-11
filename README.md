# Duxbury Ways to the Water

Map and records of the 27 public access sites (17 town landings, 10 ways to the water) for the Duxbury Bay Management Commission.

| Where | What is in it |
|---|---|
| `index.html`, `all-sites-map.html` | The website's home page and clickable map. Open `all-sites-map.html` to view it on this computer. |
| `01-…` to `17-…` | One folder per town landing: its web page and close-up map |
| `WW-01-…` to `WW-10-…` | One folder per way to the water |
| `notes/` | To-do lists and research notes. **Start with `RECORDS-TODO.md`.** |
| `data/` | `sites.json` (site facts), `history.json` (records per site), `redirects.json` (old addresses) |
| `sources/` | Historical records: page images and `FINDINGS.md` for each source |
| `reference/` | Bay Management Plan, 2009 conservation land scan, original overview sketch |
| `images/`, `app-icon/` | Map images and icons used by the website |
| `tools/` | Scripts that build the pages, the location editor, and town report search |

The web pages are generated, so don't edit them by hand. Change `data/`, then run `node tools/generate-html.js`. Use `npm run build` if a coordinate changed.

These must stay in the top folder for the website to work: `index.html`, `all-sites-map.html`, `404.html`, `manifest.json`, `vercel.json`, and the site folders.
