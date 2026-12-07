export const labels = ['Ahead', 'Ahead R', 'Right', 'Back R', 'Back', 'Back L', 'Left', 'Ahead L'];
export const normalize = degrees => ((degrees % 360) + 360) % 360;
export function distance(a, b) {
  const rad = n => n * Math.PI / 180;
  const h = Math.sin(rad(b.lat-a.lat)/2)**2 + Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(rad(b.lon-a.lon)/2)**2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(Math.min(1,h)), Math.sqrt(Math.max(0,1-h)));
}
export function bearing(a,b) {
  const rad = n => n*Math.PI/180;
  const d = rad(b.lon-a.lon);
  return normalize(Math.atan2(Math.sin(d)*Math.cos(rad(b.lat)), Math.cos(rad(a.lat))*Math.sin(rad(b.lat))-Math.sin(rad(a.lat))*Math.cos(rad(b.lat))*Math.cos(d))*180/Math.PI);
}
export const ledFor = (target, heading) => Math.round(normalize(target-heading)/45)%8;
export function validPlace(p) { return p && typeof p.name==='string' && p.name.trim().length>0 && Number.isFinite(p.lat) && Math.abs(p.lat)<=90 && Number.isFinite(p.lon) && Math.abs(p.lon)<=180; }
