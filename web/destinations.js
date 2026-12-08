// OpenAI Codex assisted with the destination ranking and map integration.
import {distance} from './navigation.js';

export function nearestThree(position, places) {
  return places
    .map(place => ({place, meters: distance(position, place)}))
    .sort((a, b) => a.meters - b.meters)
    .slice(0, 3)
    .map(entry => entry.place);
}

export function nextSelection(index, steps, count) {
  return count ? (index + steps % count) % count : 0;
}

export function mapUrls(place, googleKey) {
  const coords = place.lat + ',' + place.lon;
  const google = new URL('https://www.google.com/maps/search/');
  google.search = new URLSearchParams({api: '1', query: coords});
  if (googleKey) {
    const embed = new URL('https://www.google.com/maps/embed/v1/place');
    embed.search = new URLSearchParams({key: googleKey, q: coords, zoom: '16'});
    return {google, embed};
  }
  const embed = new URL('https://www.openstreetmap.org/export/embed.html');
  embed.search = new URLSearchParams({
    bbox: [Math.max(-180, place.lon - .009), Math.max(-85.05, place.lat - .006),
      Math.min(180, place.lon + .009), Math.min(85.05, place.lat + .006)].join(','),
    layer: 'mapnik',
    marker: coords
  });
  return {google, embed};
}
