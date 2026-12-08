import assert from 'node:assert/strict';
import {mapUrls, nearestThree, nextSelection} from '../web/destinations.js';

const places = [4, 1, 3, 2].map(n => ({name: String(n), lat: 34, lon: -118 + n / 1000}));
assert.deepEqual(nearestThree({lat: 34, lon: -118}, places).map(p => p.name), ['1', '2', '3']);
assert.deepEqual(places.map(p => p.name), ['4', '1', '3', '2']);
assert.equal(nextSelection(0, 1, 3), 1);
assert.equal(nextSelection(2, 1, 3), 0);
assert.equal(nextSelection(1, 4, 3), 2);
assert.equal(nextSelection(0, 1, 1), 0);
const fallback = mapUrls(places[0], '');
assert.equal(fallback.embed.hostname, 'www.openstreetmap.org');
assert.equal(fallback.google.searchParams.get('query'), '34,-117.996');
const google = mapUrls(places[0], 'public-browser-key');
assert.equal(google.embed.pathname, '/maps/embed/v1/place');
assert.equal(google.embed.searchParams.get('q'), '34,-117.996');
console.log('Nearest-three ranking, selector wrapping, and map URLs passed.');
