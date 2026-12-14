/**
 * Parcel close-up map for each site page: {folder}/parcels.png
 *
 * Why not zoom the town's AxisGIS map? AxisGIS reads no zoom or location from
 * its web address. Its only parcel link (CamaIdName/CamaIdValue) works only when
 * the visitor arrives from an address on the town's allow list, and this site is
 * not on it (checked in axisgis.com/public/js/app.bundle.js and the DuxburyMA
 * appConfig "referrers" list, 2026-12-14).
 *
 * So we draw our own from the same public state data:
 *   Aerial photo: MassGIS 2023 orthophotos
 *     https://tiles.arcgis.com/tiles/hGdibHYSPO59RG1h/arcgis/rest/services/orthos2023/MapServer
 *   Parcel lines and owners: MassGIS Property Tax Parcels (from Duxbury's assessor maps)
 *     https://services1.arcgis.com/hGdibHYSPO59RG1h/arcgis/rest/services/Massachusetts_Property_Tax_Parcels/FeatureServer/0
 *
 * Parcels whose assessor owner is the Town of Duxbury are outlined in yellow;
 * all others in white. Gaps between parcels are roads and ways. The red ring is
 * the site point from data/sites.json.
 *
 * Usage: node tools/generate-parcel-maps.js [siteId ...]   (no ids = all sites)
 */

const StaticMaps = require('staticmaps');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

// MassGIS serves its photo tiles as "application/octet-stream", which staticmaps
// rejects (it wants image/*). Fetch tiles ourselves; they are plain JPEGs.
StaticMaps.prototype.getTile = async function (data) {
  try {
    const res = await fetch(data.url);
    if (!res.ok) throw new Error(`tile ${res.status}`);
    const body = Buffer.from(await res.arrayBuffer());
    return { success: true, tile: { url: data.url, box: data.box, body } };
  } catch (error) {
    return { success: false, error };
  }
};
const SITES = require('../data/sites.json');

const ZOOM = 19;            // ~0.22 m per pixel at Duxbury's latitude
// Wider views where the site point sits offshore or the site is one huge parcel
// (checked on the contact sheet 2026-12-14). 05, 07, 14 and 17 points are in the
// water and need checking in data/sites.json; see notes/RECORDS-TODO.md.
const ZOOM_OVERRIDE = { '05': 18, '07': 18, '14': 17, '17': 18, 'WW-09': 17 };
const WIDTH = 1200, HEIGHT = 800;
const ORTHO = 'https://tiles.arcgis.com/tiles/hGdibHYSPO59RG1h/arcgis/rest/services/orthos2023/MapServer/tile/{z}/{y}/{x}';
const PARCELS = 'https://services1.arcgis.com/hGdibHYSPO59RG1h/arcgis/rest/services/Massachusetts_Property_Tax_Parcels/FeatureServer/0/query';

// Ground size of the image, in degrees, so we ask only for parcels in view.
function viewBox(lat, lng, zoom) {
  const mPerPx = 156543.03392 * Math.cos(lat * Math.PI / 180) / 2 ** zoom;
  const halfW = WIDTH / 2 * mPerPx, halfH = HEIGHT / 2 * mPerPx;
  const dLat = halfH / 111320, dLng = halfW / (111320 * Math.cos(lat * Math.PI / 180));
  return [lng - dLng, lat - dLat, lng + dLng, lat + dLat];
}

async function fetchParcels(box) {
  const q = new URLSearchParams({
    where: 'TOWN_ID=82',
    geometry: box.join(','),
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326', outSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'MAP_PAR_ID,SITE_ADDR,OWNER1',
    returnGeometry: 'true',
    f: 'geojson',
  });
  const res = await fetch(`${PARCELS}?${q}`);
  if (!res.ok) throw new Error(`parcel query ${res.status}`);
  return (await res.json()).features || [];
}

const isTown = f => /\b(TOWN OF DUXBURY|DUXBURY TOWN OF|INHABITANTS OF DUXBURY)\b/i.test(f.properties.OWNER1 || '');

function rings(geom) {
  if (!geom) return [];
  if (geom.type === 'Polygon') return geom.coordinates;
  if (geom.type === 'MultiPolygon') return geom.coordinates.flat();
  return [];
}

async function renderSite(site) {
  const folder = path.join(ROOT, `${site.id}-${site.slug}`);
  if (!fs.existsSync(folder)) throw new Error(`no folder ${folder}`);
  const zoom = ZOOM_OVERRIDE[site.id] || ZOOM;
  const parcels = await fetchParcels(viewBox(site.lat, site.lng, zoom));

  const map = new StaticMaps({ width: WIDTH, height: HEIGHT, tileUrl: ORTHO, tileSize: 256, zoomRange: { min: 1, max: 20 } });
  // Others first, town-owned on top so yellow is never hidden under white.
  for (const town of [false, true]) {
    for (const f of parcels.filter(p => isTown(p) === town)) {
      for (const ring of rings(f.geometry)) {
        map.addPolygon({
          coords: ring,
          color: town ? '#FFD400' : '#FFFFFFCC',
          fill: town ? '#FFD40033' : '#00000000',
          width: town ? 4 : 2,
        });
      }
    }
  }
  map.addCircle({ coord: [site.lng, site.lat], radius: 9 * 2 ** (ZOOM - zoom), fill: '#00000000', color: '#FFFFFF', width: 7 });
  map.addCircle({ coord: [site.lng, site.lat], radius: 9 * 2 ** (ZOOM - zoom), fill: '#00000000', color: '#E00000', width: 4 });

  await map.render([site.lng, site.lat], zoom);
  const out = path.join(folder, 'parcels.jpg');
  await map.image.save(out, { quality: 80 });
  const towns = parcels.filter(isTown).map(f => f.properties.MAP_PAR_ID);
  console.log(`✓ ${site.id} ${parcels.length} parcels, town-owned: ${towns.join(', ') || 'none'}`);
}

async function main() {
  const ids = process.argv.slice(2);
  const list = ids.length ? SITES.filter(s => ids.includes(s.id)) : SITES;
  for (const site of list) {
    try { await renderSite(site); } catch (e) { console.error(`✗ ${site.id}: ${e.message}`); }
    await new Promise(r => setTimeout(r, 500));
  }
}

main();
