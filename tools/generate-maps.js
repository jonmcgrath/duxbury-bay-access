/**
 * Duxbury Bay Public Access - Map Generator
 * Generates one shared bay overview map + a detail map per site using OpenStreetMap tiles
 *
 * images/bay-overview.png: full bay area at zoom 13, no marker (each page overlays its own)
 * {folder}/detail.png:     site zoomed in at zoom 17, red circle marker
 */

const StaticMaps = require('staticmaps');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

// ─── SITE DATA ────────────────────────────────────────────────────────────────
const BAY_CENTER = { lat: 42.035, lng: -70.683 };
const BAY_ZOOM = 13;
const DETAIL_ZOOM = 17;

const SITES = require('../data/sites.json');

// ─── MAP GENERATION ───────────────────────────────────────────────────────────

async function renderMap(options) {
  const { center, zoom, width, height, marker, outputPath } = options;
  const map = new StaticMaps({ width, height });

  if (marker) {
    // White outline ring for visibility against any background
    map.addCircle({
      coord: [marker.lng, marker.lat],
      radius: marker.radius + 30,
      fill: false,
      color: '#FFFFFF',
      width: 4,
    });
    // Red filled marker
    map.addCircle({
      coord: [marker.lng, marker.lat],
      radius: marker.radius,
      fill: true,
      color: '#CC0000DD',
      width: 3,
    });
  }

  await map.render([center.lng, center.lat], zoom);
  await map.image.save(outputPath);
}

async function createSiteFolder(site) {
  const folderName = `${site.id}-${site.slug}`;
  const folderPath = path.join(ROOT, folderName);
  fs.mkdirSync(folderPath, { recursive: true });

  return folderPath;
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log(`Duxbury Bay Map Generator — ${SITES.length} sites`);
  console.log('─'.repeat(60));

  // One OVERVIEW map (full bay) shared by every site page. The site marker is an
  // HTML/CSS overlay added by generate-html.js, so the image is the same for all.
  try {
    await renderMap({
      center: BAY_CENTER,
      zoom: BAY_ZOOM,
      width: 1200,
      height: 900,
      marker: null,
      outputPath: path.join(ROOT, 'images', 'bay-overview.png'),
    });
    console.log('✓ images/bay-overview.png');
  } catch (e) {
    console.error(`✗ bay-overview.png FAILED: ${e.message}`);
  }

  for (let i = 0; i < SITES.length; i++) {
    const site = SITES[i];
    console.log(`\n[${i + 1}/${SITES.length}] ${site.name}`);

    // Create folder if needed
    const folderPath = await createSiteFolder(site);
    console.log(`  ✓ Folder: ${path.basename(folderPath)}/`);

    // Generate DETAIL map (zoomed in to site)
    try {
      await renderMap({
        center: { lat: site.lat, lng: site.lng },
        zoom: DETAIL_ZOOM,
        width: 1200,
        height: 900,
        marker: { lat: site.lat, lng: site.lng, radius: 20 },
        outputPath: path.join(folderPath, 'detail.png'),
      });
      console.log(`  ✓ detail.png`);
    } catch (e) {
      console.error(`  ✗ detail.png FAILED: ${e.message}`);
    }

    // Delay between sites
    await new Promise(r => setTimeout(r, 1000));
  }

  console.log('\n' + '─'.repeat(60));
  console.log('Done! Check images/bay-overview.png and detail.png in each site folder');
}

main().catch(console.error);
