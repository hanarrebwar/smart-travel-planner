// UC006 View Map & Route: numbered markers in chronological order joined by a route line
// (Leaflet + OpenStreetMap). <<extend>> View Route: detailed road route from the free OSRM service.
(async function () {
  const user = await App.init('map');
  if (!user) return;
  const { esc, fmtTime } = App;
  const trip = await App.tripSelector('map');
  const msg = document.getElementById('map-msg');
  if (!trip) { document.getElementById('map-grid').classList.add('hidden'); document.getElementById('route-btn').classList.add('hidden'); return; }
  if (typeof L === 'undefined') { msg.innerHTML = `<div class="alert error">${esc(t('map.unavailable'))}</div>`; return; }

  const data = await App.api('GET', `/api/trips/${trip.trip_id}/map`);
  const center = data.center ? [data.center.lat, data.center.lng] : [36.19, 44.01];
  const map = L.map('map').setView(center, 12);
  let tileErrorShown = false;
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).on('tileerror', () => {
    if (!tileErrorShown) { tileErrorShown = true; msg.innerHTML = `<div class="alert error">${esc(t('map.unavailable'))}</div>`; }
  }).addTo(map);

  const days = [...new Set(data.markers.map(m => m.day_number))];
  const filter = document.getElementById('day-filter');
  filter.innerHTML = `<option value="">${esc(t('map.allDays'))}</option>` + days.map(d => `<option value="${d}">${esc(t('itinerary.day', { n: d }))}</option>`).join('');

  let layer = L.layerGroup().addTo(map);
  let routeLayer = L.layerGroup().addTo(map);

  function current() { return data.markers.filter(m => !filter.value || m.day_number === Number(filter.value)); }

  function draw() {
    layer.clearLayers(); routeLayer.clearLayers();
    document.getElementById('route-info').innerHTML = '';
    const list = current();
    if (!data.markers.length) {
      msg.innerHTML = `<div class="alert info">${esc(t('map.noLocations'))}</div>`;
      if (data.center) L.marker(center).addTo(layer).bindPopup(esc(trip.destination));
      map.setView(center, 11);
      document.getElementById('stops').innerHTML = '';
      document.getElementById('route-btn').disabled = true;
      return;
    }
    if (!tileErrorShown) msg.innerHTML = data.withoutCoords.length ? `<div class="alert warn">${esc(t('map.someMissing'))}: ${data.withoutCoords.map(esc).join(', ')}</div>` : '';
    const pts = list.map((m, i) => {
      const icon = L.divIcon({ className: '', html: `<div class="num-marker">${i + 1}</div>`, iconSize: [28, 28], iconAnchor: [14, 14] });
      L.marker([m.lat, m.lng], { icon }).addTo(layer)
        .bindPopup(`<strong>${i + 1}. ${esc(m.activity_name)}</strong><br>${esc(t('itinerary.day', { n: m.day_number }))}${m.start_time ? ' · ' + fmtTime(m.start_time) : ''}<br>${esc(m.location || '')}`);
      return [m.lat, m.lng];
    });
    if (pts.length > 1) L.polyline(pts, { color: '#1F3864', weight: 4, opacity: .75, dashArray: '8 6' }).addTo(layer);
    map.fitBounds(L.latLngBounds(pts).pad(0.25), { maxZoom: 15 });
    document.getElementById('stops').innerHTML = list.map(m => `<li><strong>${esc(m.activity_name)}</strong><div class="small muted">${esc(t('itinerary.day', { n: m.day_number }))}${m.start_time ? ' · ' + fmtTime(m.start_time) : ''}</div></li>`).join('');
    document.getElementById('route-btn').disabled = list.length < 2;
  }

  // <<extend>> View Route: turn-by-turn directions between consecutive markers (OSRM, free)
  function stepText(s) {
    const type = s.maneuver.type; const mod = s.maneuver.modifier || '';
    let key = 'route.' + type;
    if (type === 'turn' || type === 'end of road' || type === 'fork' || type === 'new name' || type === 'continue') key = 'route.turn.' + (mod || 'straight');
    let text = t(key);
    if (text === key) text = t('route.continue');
    const road = s.name ? ` ${t('route.onto')} ${s.name}` : '';
    return `${text}${type === 'depart' || type === 'arrive' ? '' : road} <span class="muted small num">(${s.distance >= 1000 ? (s.distance / 1000).toFixed(1) + ' km' : Math.round(s.distance) + ' m'})</span>`;
  }

  document.getElementById('route-btn').onclick = async () => {
    const list = current();
    if (list.length < 2) return;
    const btn = document.getElementById('route-btn'); btn.disabled = true;
    const info = document.getElementById('route-info');
    info.innerHTML = `<p class="muted">${esc(t('map.loadingRoute'))}</p>`;
    try {
      const coords = list.map(m => `${m.lng},${m.lat}`).join(';');
      const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=true`);
      const json = await res.json();
      if (json.code !== 'Ok') throw new Error('route');
      const route = json.routes[0];
      routeLayer.clearLayers();
      L.geoJSON(route.geometry, { style: { color: '#f0a500', weight: 6, opacity: .9 } }).addTo(routeLayer);
      info.innerHTML = `<h3 style="margin-top:14px">${esc(t('map.detailedRoute'))}</h3>
        <p><strong class="num">${(route.distance / 1000).toFixed(1)} km</strong> · <span class="num">${Math.round(route.duration / 60)}</span> ${esc(t('unit.minutes'))} ${esc(t('map.byCar'))}</p>
        ${route.legs.map((leg, i) => `<div class="small" style="margin-top:8px"><strong>${i + 1} → ${i + 2}: ${esc(list[i].activity_name)} → ${esc(list[i + 1].activity_name)}</strong>
          <ol class="route-steps">${leg.steps.map(s => `<li>${stepText(s)}</li>`).join('')}</ol></div>`).join('')}`;
    } catch (e) {
      info.innerHTML = `<div class="alert error">${esc(t('map.routeUnavailable'))}</div>`;
    } finally { btn.disabled = false; }
  };

  filter.onchange = draw;
  draw();
})().catch(e => App.toast(e.message, 'error'));
