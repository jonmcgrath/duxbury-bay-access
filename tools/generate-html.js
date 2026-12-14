/**
 * Duxbury Bay — HTML Generator
 * Creates:
 *   all-sites-map.html    — interactive map with clickable numbered markers
 *   {folder}/index.html   — site detail page (maps, parking, conditions, plans)
 *   404.html, vercel.json — send old addresses to the new ones (data/redirects.json)
 *
 * Run AFTER generate-all-sites-map.js (needs images/all-sites-base.png + site folders)
 */

const fs   = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');   // project root = website root

// ─── SITE DATA ────────────────────────────────────────────────────────────────
const ALL_SITES     = require('../data/sites.json').map(s => ({
  ...s,
  color: s.category === 'town-landing' ? '#C0392B' : '#1A6FA8',
}));
const HISTORY       = require('../data/history.json');
const TOWN_LANDINGS = ALL_SITES.filter(s => s.category === 'town-landing');
const WAYS_TO_WATER = ALL_SITES.filter(s => s.category === 'way-to-water');

// ─── MAP PROJECTION (same as generate-all-sites-map.js) ───────────────────────

const ZOOM = 14, WIDTH = 1200, HEIGHT = 1050;
const CENTER_LAT = 42.033, CENTER_LNG = -70.687;
const DOT_R = 14;

function projectAt(lat, lng, zoom, width, height, centerLat, centerLng) {
  const TILE  = 256;
  const scale = Math.pow(2, zoom) * TILE;
  const worldX = (lng + 180) / 360 * scale;
  const sinLat = Math.sin(lat * Math.PI / 180);
  const worldY = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  const cX = (centerLng + 180) / 360 * scale;
  const cS = Math.sin(centerLat * Math.PI / 180);
  const cY = (0.5 - Math.log((1 + cS) / (1 - cS)) / (4 * Math.PI)) * scale;
  return { x: worldX - cX + width / 2, y: worldY - cY + height / 2 };
}

function project(lat, lng) {
  const { x, y } = projectAt(lat, lng, ZOOM, WIDTH, HEIGHT, CENTER_LAT, CENTER_LNG);
  return { x: Math.round(x), y: Math.round(y) };
}

// ─── OVERVIEW MAP PROJECTION (must match BAY_CENTER/BAY_ZOOM in generate-maps.js) ──
const OVERVIEW_ZOOM = 13, OVERVIEW_WIDTH = 1200, OVERVIEW_HEIGHT = 900;
const OVERVIEW_CENTER_LAT = 42.035, OVERVIEW_CENTER_LNG = -70.683;

function overviewMarkerPct(lat, lng) {
  const { x, y } = projectAt(lat, lng, OVERVIEW_ZOOM, OVERVIEW_WIDTH, OVERVIEW_HEIGHT, OVERVIEW_CENTER_LAT, OVERVIEW_CENTER_LNG);
  return { xPct: (x / OVERVIEW_WIDTH * 100).toFixed(2), yPct: (y / OVERVIEW_HEIGHT * 100).toFixed(2) };
}

// ─── LEGEND SVG (same as in generate-all-sites-map.js) ───────────────────────

function legendSVG() {
  const pad=14, lineH=22, ldotR=9, fsize=13, hsize=13, col2X=340;
  const half = Math.ceil(TOWN_LANDINGS.length / 2);
  const col1 = TOWN_LANDINGS.slice(0, half);
  const col2 = TOWN_LANDINGS.slice(half);

  const rowItem = (x, y, color, label, text, approx, href) => `
    <a href="${href}" class="marker-link">
      <circle cx="${x+ldotR}" cy="${y+ldotR-1}" r="${ldotR}" fill="${color}" class="dot"/>
      <text x="${x+ldotR}" y="${y+ldotR-1}" text-anchor="middle" dominant-baseline="central" font-size="8" font-weight="bold" fill="white" font-family="Arial,sans-serif" class="lbl">${label}</text>
    </a>
    <text x="${x+ldotR*2+5}" y="${y+ldotR+4}" font-size="${fsize}" fill="#111" font-family="Arial,sans-serif">${text}${approx?' *':''}</text>`;

  let rows = '';
  let hY = pad+17+17+12;
  rows += `<text x="${pad}" y="${hY}" font-size="${hsize}" font-weight="bold" fill="#C0392B" font-family="Arial,sans-serif" letter-spacing="0.5">TOWN LANDINGS</text>`;
  let rY = hY+lineH*0.85;
  let yC1=rY; for(const s of col1){ rows+=rowItem(pad,yC1,'#C0392B',s.label,`${s.id}. ${s.name}`,s.approx,`${s.id}-${s.slug}/index.html`); yC1+=lineH; }
  let yC2=rY; for(const s of col2){ rows+=rowItem(col2X,yC2,'#C0392B',s.label,`${s.id}. ${s.name}`,s.approx,`${s.id}-${s.slug}/index.html`); yC2+=lineH; }

  const wwHY = Math.max(yC1,yC2)+lineH*0.4;
  rows += `<text x="${pad}" y="${wwHY}" font-size="${hsize}" font-weight="bold" fill="#1A6FA8" font-family="Arial,sans-serif" letter-spacing="0.5">WAYS TO THE WATER</text>`;
  let wY=wwHY+lineH*0.85;
  for(const s of WAYS_TO_WATER){ rows+=rowItem(pad,wY,'#1A6FA8',s.label,`${s.id}. ${s.name}`,s.approx,`${s.id}-${s.slug}/index.html`); wY+=lineH; }

  const noteY=wY+lineH*0.4;
  rows += `<text x="${pad}" y="${noteY}" font-size="11" fill="#888" font-family="Arial,sans-serif">* Location approximate — verify against Chapter 7</text>`;

  const boxW=col2X+320;
  // Links float to the right of the Ways to the Water items
  const wwMid = wwHY + lineH*0.85 + (WAYS_TO_WATER.length * lineH) / 2;
  const rpLeft = col2X + 4;
  const rpWidth = (boxW - pad) - rpLeft - 8;  // boxW-pad = box right edge in g-coords
  const linkX = rpLeft + rpWidth / 2;
  const gisY = wwMid - 14;
  const concomY = wwMid + 14;
  rows += `
  <rect x="${rpLeft}" y="${gisY-20}" width="${rpWidth}" height="${concomY-gisY+36}" rx="4" fill="white" fill-opacity="0.42"/>
  <a href="https://www.axisgis.com/DuxburyMA/" target="_blank" class="legend-link">
    <text x="${linkX}" y="${gisY}" font-size="15" fill="#1A6FA8" font-family="Arial,sans-serif" text-anchor="middle" text-decoration="underline">→ Duxbury GIS Map</text>
  </a>
  <a href="https://www.town.duxbury.ma.us/sites/g/files/vyhlif10506/f/pages/scan_of_2009_conservation_land_and_other_points_of_interest.pdf" target="_blank" class="legend-link">
    <text x="${linkX}" y="${concomY}" font-size="15" fill="#1A6FA8" font-family="Arial,sans-serif" text-anchor="middle" text-decoration="underline">→ Duxbury concom site</text>
  </a>`;

  const boxH=noteY+12;
  return `
  <rect x="${pad}" y="${pad}" width="${boxW}" height="${boxH}" rx="7" fill="white" fill-opacity="0.50" stroke="#bbb" stroke-width="1.2"/>
  <text x="${pad+pad}" y="${pad+pad+17}" font-size="17" font-weight="bold" fill="#111" font-family="Arial,sans-serif">Duxbury Bay — Public Access Points</text>
  <text x="${pad+pad}" y="${pad+pad+34}" font-size="12" fill="#555" font-family="Arial,sans-serif">Red: formally designated public landings  ·  Blue: public rights-of-way to the shoreline  |  Click a marker for details</text>
  <g transform="translate(${pad+pad},${pad})" font-family="Arial,sans-serif">${rows}</g>`;
}

// ─── INTERACTIVE MAP HTML ─────────────────────────────────────────────────────

function generateMapHTML() {
  let markerLinks = '';
  for (const site of ALL_SITES) {
    const { x, y } = project(site.lat, site.lng);
    const fsize = site.label.length <= 2 ? 11 : 9;
    const folder = `${site.id}-${site.slug}`;
    markerLinks += `
  <a href="${folder}/index.html" class="marker-link">
    <title>${site.id}. ${site.name}</title>
    <circle cx="${x}" cy="${y}" r="${DOT_R + 6}" fill="transparent"/>
    <circle cx="${x}" cy="${y}" r="${DOT_R}" fill="${site.color}" class="dot"/>
    <text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central"
          font-size="${fsize}" font-weight="bold" fill="white"
          font-family="Arial,sans-serif" class="lbl">${site.label}</text>
  </a>`;
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Duxbury Bay — Public Access Points</title>
  <link rel="icon" href="app-icon/dbmc-icon.svg" type="image/svg+xml">
  <link rel="icon" href="app-icon/favicon.ico" sizes="any">
  <link rel="icon" type="image/png" sizes="32x32" href="app-icon/dbmc-icon-32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="app-icon/dbmc-icon-16.png">
  <link rel="apple-touch-icon" sizes="180x180" href="app-icon/dbmc-icon-180.png">
  <link rel="manifest" href="manifest.json">
  <meta name="theme-color" content="#1a2634">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #1a2634; font-family: Arial, Helvetica, sans-serif; }
    header {
      background: #2c3e50; color: white;
      padding: 12px 24px; display: flex; align-items: center; gap: 16px;
    }
    header h1 { font-size: 20px; font-weight: bold; }
    header p  { font-size: 13px; color: #aac; }
    .map-container {
      position: relative; display: inline-block;
      margin: 16px auto; display: block; width: ${WIDTH}px;
    }
    #base-map { display: block; width: ${WIDTH}px; height: ${HEIGHT}px; }
    #overlay  { position: absolute; top: 0; left: 0; pointer-events: none; }
    .marker-link { pointer-events: all; cursor: pointer; }
    .marker-link .dot { transition: filter 0.15s, r 0.15s; }
    .marker-link:hover .dot { filter: brightness(1.35); }
    .marker-link:hover .lbl { font-size: 13px; }
    .marker-link:focus { outline: none; }
    .marker-link:focus .dot { stroke: white; stroke-width: 2; }
    .legend-link { pointer-events: all; cursor: pointer; }
    .legend-link:hover text { filter: brightness(1.3); }
    footer {
      text-align: center; padding: 12px; color: #667;
      font-size: 12px;
    }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Duxbury Bay — Public Water Access Points</h1>
      <p>Duxbury Bay Management Commission · Click any marker to view site details</p>
    </div>
  </header>

  <div class="map-container">
    <img id="base-map" src="images/all-sites-base.png" width="${WIDTH}" height="${HEIGHT}" alt="Duxbury Bay map">
    <svg id="overlay" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}"
         xmlns="http://www.w3.org/2000/svg">
      ${legendSVG()}
      ${markerLinks}
    </svg>
  </div>

  <footer>Duxbury Bay Management Plan · Chapter 7 Public Access Points · Map tiles © OpenStreetMap contributors</footer>
</body>
</html>`;

  fs.writeFileSync(path.join(ROOT, 'all-sites-map.html'), html, 'utf8');
  console.log('✓  all-sites-map.html');
}

// ─── SITE INDEX PAGE ──────────────────────────────────────────────────────────

function categoryLabel(site) {
  return site.category === 'town-landing' ? 'Town Landing' : 'Way to the Water';
}
function accentColor(site) {
  return site.category === 'town-landing' ? '#C0392B' : '#1A6FA8';
}

function escapeHTML(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Historical records section, from data/history.json. Page images are linked
// relative to the site folder (one level below the project root).
function historySectionHTML(site) {
  const recs = HISTORY.records[site.id] || [];
  if (!recs.length) {
    return `<section id="history">
    <h2>Historical Records</h2>
    <div class="placeholder">
      <p>No historical records found yet.</p>
      <small>Deeds, town meeting votes, and layouts for this site will be added here.</small>
    </div>
  </section>`;
  }
  const usedSources = new Set();
  // Oldest first; records without a year ("Date unknown") go last.
  const year = r => { const m = String(r.date).match(/\d{4}/); return m ? +m[0] : 9999; };
  const sorted = recs.slice().sort((a, b) => year(a) - year(b));
  const items = sorted.map(r => {
    const src = HISTORY.sources[r.source];
    usedSources.add(r.source);
    const label = src.pageLabel || 'p.';
    // A record cites scanned pages and/or named images (both in the repo), or else a web page.
    // An image may name its own folder (dir), e.g. a Registry plan attached to a town-vote record.
    const pageLinks = (r.pages || []).map(p => `<a href="../${src.pagesDir}/p${p}.jpg" target="_blank" rel="noopener">${label} ${p} ↗</a>`);
    const imageLinks = (r.images || []).map(m => `<a href="../${m.dir || src.pagesDir}/${m.file}" target="_blank" rel="noopener">${escapeHTML(m.label)} ↗</a>`);
    const links = pageLinks.length || imageLinks.length
      ? pageLinks.concat(imageLinks).join('')
      : `<a href="${escapeHTML(r.url)}" target="_blank" rel="noopener">View source ↗</a>`;
    const where = r.pages ? `, ${label} ${r.pages.join(', ')}` : '';
    return `<li>
        <span class="rec-date">${escapeHTML(r.date)}</span>${escapeHTML(r.title)}
        ${r.siteMatch === 'assumed' ? '<span class="rec-assumed" title="The link between this record and this modern site is assumed, not yet verified">site match assumed</span>' : ''}
        <blockquote>“${escapeHTML(r.quote)}”</blockquote>
        <div class="rec-cite">${escapeHTML(r.by)}. ${escapeHTML(src.title)}${where}${r.original ? ` (original ${escapeHTML(r.original)})` : ''}.</div>
        <div class="rec-pages">${links}</div>
      </li>`;
  }).join('\n      ');
  const sourceNotes = [...usedSources].map(k => {
    const s = HISTORY.sources[k];
    const link = s.url ? ` <a href="${s.url}" target="_blank" rel="noopener">${s.pagesDir ? "Full book" : "Source page"} ↗</a>` : '';
    return `<em>${escapeHTML(s.title)}</em>. ${escapeHTML(s.detail)}${link}`;
  }).join('<br>');
  return `<section id="history">
    <h2>Historical Records</h2>
    <ul class="records">
      ${items}
    </ul>
    <p class="records-source">${sourceNotes}</p>
  </section>`;
}

function generateSiteHTML(site, prev, next) {
  const folder   = path.join(ROOT, `${site.id}-${site.slug}`);
  const accent   = accentColor(site);
  const catLabel = categoryLabel(site);
  const approxNote = site.approx
    ? '<p style="color:#c0392b;font-size:13px">⚠️ Coordinates are approximate — verify against Chapter 7.</p>'
    : '';
  const overviewPos = overviewMarkerPct(site.lat, site.lng);

  const prevLink = prev
    ? `<a href="../${prev.id}-${prev.slug}/index.html" class="sitenav-btn">&#8592; ${prev.id}. ${prev.name}</a>`
    : `<span class="sitenav-btn disabled">&#8592; First Site</span>`;
  const nextLink = next
    ? `<a href="../${next.id}-${next.slug}/index.html" class="sitenav-btn">&#8594; ${next.id}. ${next.name}</a>`
    : `<span class="sitenav-btn disabled">Last Site &#8594;</span>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${site.id}. ${site.name} — Duxbury Bay</title>
  <link rel="icon" href="../app-icon/dbmc-icon.svg" type="image/svg+xml">
  <link rel="icon" href="../app-icon/favicon.ico" sizes="any">
  <link rel="icon" type="image/png" sizes="32x32" href="../app-icon/dbmc-icon-32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="../app-icon/dbmc-icon-16.png">
  <link rel="apple-touch-icon" sizes="180x180" href="../app-icon/dbmc-icon-180.png">
  <link rel="manifest" href="../manifest.json">
  <meta name="theme-color" content="${accent}">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, Helvetica, sans-serif; background: #f4f6f8; color: #222; }

    /* ── Header ── */
    header {
      background: ${accent}; color: white;
      padding: 16px 28px;
    }
    header .back {
      font-size: 13px; color: rgba(255,255,255,0.8);
      text-decoration: none; display: inline-block; margin-bottom: 6px;
    }
    header .back:hover { color: white; }
    header h1 { font-size: 24px; margin-bottom: 4px; }
    header .meta { font-size: 13px; opacity: 0.85; }

    /* ── Nav ── */
    nav {
      background: #2c3e50; padding: 0 16px;
      display: flex; flex-wrap: wrap; gap: 4px;
    }
    nav a {
      color: #cde; text-decoration: none;
      padding: 10px 16px; display: inline-block;
      font-size: 14px; border-bottom: 3px solid transparent;
      transition: border-color 0.15s, color 0.15s;
    }
    nav a:hover { color: white; border-bottom-color: ${accent}; }

    /* ── Content ── */
    main { max-width: 1140px; margin: 24px auto; padding: 0 20px 40px; }

    section {
      background: white; border-radius: 8px;
      padding: 24px 28px; margin-bottom: 20px;
      box-shadow: 0 1px 4px rgba(0,0,0,0.08);
    }
    section h2 {
      font-size: 18px; color: ${accent};
      border-bottom: 2px solid ${accent};
      padding-bottom: 8px; margin-bottom: 16px;
    }
    section img {
      max-width: 100%; height: auto;
      border-radius: 6px; border: 1px solid #e0e0e0;
    }

    /* ── Info grid ── */
    .info-grid {
      display: grid; grid-template-columns: 1fr 1fr; gap: 12px 24px;
      font-size: 14px;
    }
    .info-grid dt { font-weight: bold; color: #555; }
    .info-grid dd { margin: 0; }

    /* ── Placeholder ── */
    .placeholder {
      border: 2px dashed #d0d5dd; border-radius: 6px;
      padding: 40px 24px; text-align: center; color: #999;
      background: #fafbfc;
    }
    .placeholder p { font-size: 15px; margin-bottom: 8px; }
    .placeholder small { font-size: 12px; }

    /* ── Maps side by side ── */
    .map-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
    .map-pair figure { margin: 0; }
    .map-pair figcaption { font-size: 13px; color: #666; margin-top: 6px; text-align: center; }
    .map-pair figcaption a { color: ${accent}; }

    /* ── Scroll-to-zoom overview image ── */
    .zoom-container {
      display: block; position: relative; overflow: hidden;
      border-radius: 6px; border: 1px solid #e0e0e0; cursor: zoom-in;
      background: #eee;
    }
    .zoom-content {
      position: relative; transform-origin: 0 0; will-change: transform;
    }
    .zoom-content.settling { transition: transform 0.25s ease-out; }
    .zoom-content img {
      display: block; width: 100%; height: auto; border: none; border-radius: 0;
    }
    .map-marker {
      position: absolute; width: 12px; height: 12px; margin: -6px 0 0 -6px;
      border-radius: 50%; background: #CC0000; border: 2px solid white;
      box-shadow: 0 0 3px rgba(0,0,0,0.7);
      transform-origin: center center; will-change: transform;
      pointer-events: none;
    }
    .zoom-content.settling .map-marker { transition: transform 0.25s ease-out; }

    /* ── Overview lightbox ── */
    .lightbox {
      display: none; position: fixed; inset: 0; z-index: 2000;
      background: rgba(0,0,0,0.85);
      align-items: center; justify-content: center;
    }
    .lightbox.open { display: flex; }
    .lightbox .zoom-container {
      width: min(94vw, 1400px); aspect-ratio: 4 / 3; max-height: 92vh;
      border: none; background: #111;
    }
    .lightbox-close {
      position: absolute; top: 18px; right: 24px;
      background: rgba(255,255,255,0.15); color: white; border: none;
      width: 40px; height: 40px; border-radius: 50%; font-size: 22px;
      cursor: pointer; line-height: 1;
    }
    .lightbox-close:hover { background: rgba(255,255,255,0.3); }
    .lightbox-hint {
      position: absolute; bottom: 14px; left: 50%; transform: translateX(-50%);
      color: rgba(255,255,255,0.7); font-size: 12px;
    }

    /* ── Parcel close-up (tools/generate-parcel-maps.js) ── */
    .parcel-map {
      display: block; width: 100%; height: auto; border: 1px solid #e0e0e0;
      border-radius: 6px;
    }
    .map-pair figcaption .swatch {
      display: inline-block; width: 12px; height: 10px; vertical-align: middle;
      border: 2px solid; border-radius: 2px;
    }
    .swatch.town { border-color: #E6BE00; background: #FFD40055; }
    .swatch.other { border-color: #999; background: transparent; }

    /* ── Site navigation bar ── */
    .sitenav {
      background: #1a2634; padding: 14px 20px;
      display: flex; align-items: center; justify-content: space-between;
      gap: 12px; flex-wrap: wrap;
    }
    .sitenav-btn {
      color: white; text-decoration: none; font-size: 13px;
      background: rgba(255,255,255,0.12); border-radius: 5px;
      padding: 8px 14px; transition: background 0.15s;
      white-space: nowrap; max-width: 320px;
      overflow: hidden; text-overflow: ellipsis;
    }
    .sitenav-btn:hover { background: rgba(255,255,255,0.25); }
    .sitenav-btn.disabled { opacity: 0.35; cursor: default; }
    .sitenav-home {
      color: white; text-decoration: none; font-size: 13px; font-weight: bold;
      background: ${accent}; border-radius: 5px; padding: 8px 18px;
      transition: opacity 0.15s;
    }
    .sitenav-home:hover { opacity: 0.85; }

    /* ── Fixed home tab ── */
    .home-tab {
      position: fixed; left: 0; top: 50%;
      transform: translateY(-50%);
      background: rgba(44,62,80,0.60);
      color: white; text-decoration: none;
      writing-mode: vertical-lr;
      padding: 20px 12px; border-radius: 0 10px 10px 0;
      font-size: 14px; font-weight: bold; letter-spacing: 1px;
      z-index: 1000; transition: background 0.15s;
    }
    .home-tab:hover { background: rgba(44,62,80,0.90); }

    /* ── Historical records ── */
    .records { list-style: none; margin: 0; padding: 0; }
    .records li { padding: 14px 0; border-bottom: 1px solid #eee; font-size: 14px; }
    .records li:last-child { border-bottom: none; }
    .records .rec-date { font-weight: bold; color: ${accent}; margin-right: 8px; }
    .records blockquote {
      margin: 8px 0; padding: 6px 12px; border-left: 3px solid #ccc;
      font-style: italic; color: #444;
    }
    .records .rec-cite { font-size: 12px; color: #666; }
    .records .rec-pages a {
      display: inline-block; margin: 6px 6px 0 0; padding: 4px 10px;
      border: 1px solid ${accent}; border-radius: 4px; color: ${accent};
      text-decoration: none; font-size: 12px;
    }
    .records .rec-pages a:hover { background: ${accent}; color: white; }
    .rec-assumed { font-size: 11px; background: #fff4d6; color: #8a6100; padding: 1px 6px; border-radius: 3px; }
    .records-source { font-size: 12px; color: #666; margin-top: 12px; }

    @media (max-width: 700px) {
      .map-pair { grid-template-columns: 1fr; }
      .info-grid { grid-template-columns: 1fr; }
      .sitenav { justify-content: center; }
    }
  </style>
</head>
<body>

<a href="../all-sites-map.html" class="home-tab">&#8962; All Sites Map</a>

<header>
  <a href="../all-sites-map.html" class="back">← Back to All Sites Map</a>
  <h1>${site.id}. ${site.name}</h1>
  <div class="meta">${catLabel} &nbsp;·&nbsp; ${site.address}</div>
</header>

<nav>
  <a href="#maps">Maps</a>
  <a href="#parking">Parking</a>
  <a href="#history">Historical Records</a>
  <a href="#conditions">Existing Conditions</a>
  <a href="#mitigation">Mitigation Plans</a>
  <span style="flex:1"></span>
  ${prev ? `<a href="../${prev.id}-${prev.slug}/index.html">&#8592; ${prev.id}. ${prev.name}</a>` : ''}
  ${next ? `<a href="../${next.id}-${next.slug}/index.html">${next.id}. ${next.name} &#8594;</a>` : ''}
</nav>

<main>
  ${approxNote}

  <!-- ── Maps ── -->
  <section id="maps">
    <h2>Maps</h2>
    <div class="map-pair">
      <figure>
        <div class="zoom-container zoom-thumb" tabindex="0" role="button" aria-label="Open full-size overview map">
          <div class="zoom-content">
            <img src="../images/bay-overview.png" alt="Overview map — ${site.name}">
            <span class="map-marker" style="left:${overviewPos.xPct}%; top:${overviewPos.yPct}%;"></span>
          </div>
        </div>
        <figcaption>Overview — full Duxbury Bay context (scroll to zoom, click to enlarge)</figcaption>
      </figure>
      <figure>
        <a href="parcels.jpg" target="_blank" rel="noopener"><img class="parcel-map" src="parcels.jpg" alt="Aerial photo with parcel lines around ${escapeHTML(site.name)}" loading="lazy"></a>
        <figcaption>Parcel close-up (click to enlarge). Red ring: site point. <span class="swatch town"></span> Town of Duxbury parcel &nbsp;<span class="swatch other"></span> other parcel. Gaps between parcels are roads and ways. Assessor lines are approximate, not a survey. Sources: MassGIS 2023 aerial photos and Property Tax Parcels. For owner details, search ${escapeHTML(site.address)} on the <a href="https://www.axisgis.com/DuxburyMA/" target="_blank" rel="noopener">Duxbury GIS map ↗</a></figcaption>
      </figure>
    </div>
  </section>

  <div class="lightbox" id="overview-lightbox">
    <button type="button" class="lightbox-close" aria-label="Close">&times;</button>
    <div class="zoom-container">
      <div class="zoom-content">
        <img src="../images/bay-overview.png" alt="Overview map — ${site.name} (full size)">
        <span class="map-marker" style="left:${overviewPos.xPct}%; top:${overviewPos.yPct}%;"></span>
      </div>
    </div>
    <div class="lightbox-hint">Scroll to zoom &nbsp;·&nbsp; Esc or click outside to close</div>
  </div>

  <!-- ── Parking ── -->
  <section id="parking">
    <h2>Parking &amp; Access</h2>
    <dl class="info-grid">
      <dt>Capacity</dt>
      <dd>${site.parking || 'Unknown'}</dd>
      <dt>Address</dt>
      <dd>${site.address}</dd>
      <dt>Coordinates</dt>
      <dd>${site.lat}, ${site.lng}${site.approx ? ' (approx.)' : ''}
        &nbsp;<a href="https://www.google.com/maps?q=${site.lat},${site.lng}&ll=${site.lat},${site.lng}&z=18"
           target="_blank" rel="noopener" style="font-size:12px;color:#1a6fa8;">Verify on Google Maps ↗</a>
      </dd>
      <dt>Category</dt>
      <dd>${catLabel}</dd>
    </dl>
    ${site.notes ? `<p style="margin-top:14px;font-size:14px;color:#444;">${site.notes}</p>` : ''}
  </section>

  <!-- ── Historical Records ── -->
  ${historySectionHTML(site)}

  <!-- ── Existing Conditions ── -->
  <section id="conditions">
    <h2>Existing Conditions</h2>
    <div class="placeholder">
      <p>No conditions data recorded yet.</p>
      <small>Add field notes, photos, and observations here.</small>
    </div>
  </section>

  <!-- ── Mitigation Plans ── -->
  <section id="mitigation">
    <h2>Mitigation Plans</h2>
    <div class="placeholder">
      <p>No mitigation plan recorded yet.</p>
      <small>Add proposed improvements, timeline, and responsible parties here.</small>
    </div>
  </section>

</main>

<!-- ── Bottom site navigation ── -->
<div class="sitenav">
  ${prevLink}
  <a href="../all-sites-map.html" class="sitenav-home">&#8962; All Sites Map</a>
  ${nextLink}
</div>

<script>
  // Normalize wheel delta across deltaMode (0=pixel, 1=line, 2=page) so zoom
  // speed stays consistent regardless of OS/mouse "lines per scroll" settings —
  // some mice report line-mode deltas as small as ±3, others report pixel-mode ~100.
  function normalizedDeltaY(e) {
    if (e.deltaMode === 1) return e.deltaY * 16;
    if (e.deltaMode === 2) return e.deltaY * window.innerHeight;
    return e.deltaY;
  }

  function attachZoomBehavior(container) {
    var content = container.querySelector('.zoom-content');
    var marker = container.querySelector('.map-marker');
    var scale = 1, tx = 0, ty = 0;
    var MIN = 1, MAX = 10, STEP = 0.003;

    function render() {
      content.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
      if (marker) marker.style.transform = 'scale(' + (1 / scale) + ')';
    }

    function reset(withTransition) {
      content.classList.toggle('settling', !!withTransition);
      scale = 1; tx = 0; ty = 0;
      render();
    }

    container.addEventListener('wheel', function (e) {
      e.preventDefault();
      content.classList.remove('settling');

      var rect = container.getBoundingClientRect();
      var mx = e.clientX - rect.left;
      var my = e.clientY - rect.top;
      var dy = normalizedDeltaY(e);

      var newScale = Math.min(MAX, Math.max(MIN, scale * Math.exp(-dy * STEP)));
      // Keep the point under the cursor fixed on screen as scale changes.
      var cx = (mx - tx) / scale;
      var cy = (my - ty) / scale;
      tx = mx - cx * newScale;
      ty = my - cy * newScale;
      scale = newScale;

      // Clamp so the zoomed image always fully covers the container (no blank edges).
      tx = Math.min(0, Math.max(rect.width - rect.width * scale, tx));
      ty = Math.min(0, Math.max(rect.height - rect.height * scale, ty));

      render();
    }, { passive: false });

    container.addEventListener('mouseleave', function () { reset(true); });

    return { reset: reset };
  }

  document.querySelectorAll('.zoom-thumb').forEach(attachZoomBehavior);

  var lightbox = document.getElementById('overview-lightbox');
  if (lightbox) {
    var thumb = document.querySelector('.zoom-thumb');
    var stage = attachZoomBehavior(lightbox.querySelector('.zoom-container'));

    function openLightbox() {
      lightbox.classList.add('open');
      document.body.style.overflow = 'hidden';
    }
    function closeLightbox() {
      lightbox.classList.remove('open');
      document.body.style.overflow = '';
      stage.reset(false);
    }

    thumb.addEventListener('click', openLightbox);
    thumb.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(); }
    });
    lightbox.querySelector('.lightbox-close').addEventListener('click', closeLightbox);
    lightbox.addEventListener('click', function (e) {
      if (e.target === lightbox) closeLightbox();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && lightbox.classList.contains('open')) closeLightbox();
    });
  }
</script>

</body>
</html>`;

  fs.writeFileSync(path.join(folder, 'index.html'), html, 'utf8');
  console.log(`✓  ${site.id}-${site.slug}/index.html`);
}

// ─── REDIRECTS (old address → new) ────────────────────────────────────────────
// Keeps earlier links working after sites were renumbered and files moved
// (see data/redirects.json). Vercel uses the list in vercel.json; GitHub Pages
// has no redirect rules, so it serves 404.html, which looks the address up.
function generateRedirects() {
  const { redirects, files } = require('../data/redirects.json');
  const current = new Set(ALL_SITES.map(s => `${s.id}-${s.slug}`));
  for (const [oldFolder, newFolder] of Object.entries(redirects)) {
    if (current.has(oldFolder)) throw new Error(`Redirect source ${oldFolder} is a live site folder`);
    if (!current.has(newFolder)) throw new Error(`Redirect target ${newFolder} is not a site folder`);
  }
  for (const target of Object.values(files)) {
    if (!fs.existsSync(path.join(ROOT, target))) throw new Error(`Redirect target ${target} does not exist`);
  }

  const vercelFile = path.join(ROOT, 'vercel.json');
  const vercel = JSON.parse(fs.readFileSync(vercelFile, 'utf8'));
  // Parentheses, colons etc. are pattern syntax in Vercel sources; none are used today.
  vercel.redirects = [
    // Vercel's `/:path*` pattern does not match the bare folder with a trailing
    // slash ("/old-folder/" gave 404 on 2026-12-14), so that form gets its own rule.
    ...Object.entries(redirects).flatMap(([from, to]) => [
      { source: `/${from}/`, destination: `/${to}/index.html`, permanent: false },
      { source: `/${from}/:path*`, destination: `/${to}/index.html`, permanent: false },
    ]),
    ...Object.entries(files).map(([from, to]) => ({ source: encodeURI(`/${from}`), destination: encodeURI(`/${to}`), permanent: false })),
  ];
  fs.writeFileSync(vercelFile, JSON.stringify(vercel, null, 2) + '\n', 'utf8');

  const moved = { ...files };
  for (const [from, to] of Object.entries(redirects)) moved[from] = `${to}/index.html`;
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Page not found — Duxbury Bay</title>
  <style>body { font-family: Arial, Helvetica, sans-serif; margin: 60px auto; max-width: 560px; padding: 0 20px; color: #222; }</style>
  <script>
    // Old address -> new address. Written by tools/generate-html.js; do not edit by hand.
    var MOVED = ${JSON.stringify(moved, null, 2).replace(/\n/g, '\n    ')};
    // The site lives at the domain root on Vercel and under /duxbury-bay-access/ on GitHub Pages.
    var base = /^\\/duxbury-bay-access(\\/|$)/.test(location.pathname) ? '/duxbury-bay-access/' : '/';
    var key = decodeURIComponent(location.pathname.slice(base.length)).replace(/\\/(index(\\.html)?)?$/, '');
    if (Object.prototype.hasOwnProperty.call(MOVED, key)) location.replace(base + encodeURI(MOVED[key]) + location.hash);
  </script>
</head>
<body>
  <h1>Page not found</h1>
  <p>This page may have moved. <a id="home" href="/">Go to the Duxbury Bay Public Access Points map</a>.</p>
  <script>document.getElementById('home').href = base;</script>
</body>
</html>
`;
  fs.writeFileSync(path.join(ROOT, '404.html'), html, 'utf8');
  console.log(`✓  404.html + vercel.json (${Object.keys(moved).length} old addresses)`);
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────

function main() {
  console.log('Generating interactive map HTML…');
  generateMapHTML();

  console.log('\nGenerating site pages…');
  for (let i = 0; i < ALL_SITES.length; i++) {
    const prev = i > 0                    ? ALL_SITES[i - 1] : null;
    const next = i < ALL_SITES.length - 1 ? ALL_SITES[i + 1] : null;
    generateSiteHTML(ALL_SITES[i], prev, next);
  }

  console.log('\nGenerating redirects for old addresses…');
  generateRedirects();

  console.log('\nDone.');
  console.log('Open all-sites-map.html in a browser to use the interactive map.');
}

main();
