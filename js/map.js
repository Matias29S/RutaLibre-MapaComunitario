/** Control de Leaflet y dibujo de los marcadores de Ruta Libre. */

import { DEFAULT_MAP_VIEW, categoryOf, markerTone, statusOf } from './data.js';
import { escapeHTML } from './utils.js';

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
const FALLBACK_TILES = 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png';
const FALLBACK_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors ' +
  '&copy; <a href="https://www.hotosm.org/" target="_blank" rel="noopener">HOT</a>';

export function createMapController({ container, onSelectReport, onMapClick, onTilesFailed }) {
  let map = null;
  let markersLayer = null;
  let draftMarker = null;
  let searchMarker = null;
  let userLayer = null;
  let pickMode = false;
  let baseLayer = null;
  let fallbackLayer = null;
  let baseTileErrors = 0;
  let fallbackTileErrors = 0;
  let tilesFailureNotified = false;

  function init() {
    if (!window.L) return null;

    map = L.map(container, {
      center: DEFAULT_MAP_VIEW.center,
      zoom: DEFAULT_MAP_VIEW.zoom,
      minZoom: 11,
      maxZoom: 19,
      zoomControl: false,
      attributionControl: true,
      worldCopyJump: true,
      dragging: true,
      touchZoom: true,
      doubleClickZoom: true,
      scrollWheelZoom: true,
      inertia: true
    });

    baseLayer = L.tileLayer(TILES, {
      attribution: ATTRIBUTION,
      maxZoom: 19
    }).addTo(map);

    baseLayer.on('tileerror', () => {
      baseTileErrors += 1;
      if (baseTileErrors >= 4 && !fallbackLayer) switchToFallbackTiles();
    });

    map.attributionControl.setPrefix(false);
    map.attributionControl.setPosition('bottomleft');

    const clusterAvailable = typeof L.markerClusterGroup === 'function';
    markersLayer = clusterAvailable
      ? L.markerClusterGroup({
          showCoverageOnHover: false,
          maxClusterRadius: 52,
          spiderfyOnMaxZoom: true,
          disableClusteringAtZoom: 18,
          iconCreateFunction(cluster) {
            const count = cluster.getChildCount();
            const size = count < 10 ? 44 : count < 100 ? 50 : 56;
            return L.divIcon({
              html: '<div><span>' + count + '</span></div>',
              className: 'marker-cluster marker-cluster-ruta',
              iconSize: L.point(size, size)
            });
          }
        })
      : L.layerGroup();
    markersLayer.addTo(map);

    map.on('click', (event) => {
      if (pickMode) onMapClick(event.latlng);
    });

    return map;
  }

  function switchToFallbackTiles() {
    if (!map || fallbackLayer) return;
    if (baseLayer) map.removeLayer(baseLayer);

    fallbackLayer = L.tileLayer(FALLBACK_TILES, {
      attribution: FALLBACK_ATTRIBUTION,
      subdomains: 'abc',
      maxZoom: 19
    }).addTo(map);

    fallbackLayer.on('tileerror', () => {
      fallbackTileErrors += 1;
      if (fallbackTileErrors >= 4 && !tilesFailureNotified) {
        tilesFailureNotified = true;
        onTilesFailed?.();
      }
    });
  }

  function renderReports(reports) {
    if (!map) return;
    markersLayer.clearLayers();

    reports.forEach((report) => {
      const category = categoryOf(report);
      const status = statusOf(report);
      const tone = markerTone(report);
      const faded = report.status === 'desactualizado' ? ' map-pin--faded' : '';

      let flag = '';
      if (report.status === 'solucionado') {
        flag = '<span class="map-pin__check" aria-hidden="true">✓</span>';
      } else if (report.status === 'pendiente') {
        flag = '<span class="map-pin__check map-pin__check--pending" aria-hidden="true">?</span>';
      }

      const icon = L.divIcon({
        className: 'rutalibre-marker',
        html: `
          <div class="map-pin map-pin--${tone}${faded}">
            <span class="map-pin__icon" aria-hidden="true">${category.icon}</span>
            ${flag}
          </div>`,
        iconSize: [48, 58],
        iconAnchor: [24, 56],
        tooltipAnchor: [0, -46]
      });

      const label = `${category.shortLabel}. ${status.label}. Abrir detalles.`;
      const marker = L.marker([report.lat, report.lng], {
        icon,
        keyboard: true,
        riseOnHover: true,
        title: `${category.shortLabel} — ${status.shortLabel}`,
        alt: label,
        bubblingMouseEvents: false
      });

      marker.bindTooltip(
        `<strong>${escapeHTML(category.shortLabel)}</strong><br><span>${escapeHTML(status.shortLabel)}</span>`,
        {
          direction: 'top',
          className: 'ruta-tooltip',
          opacity: 1,
          offset: [0, -4]
        }
      );

      marker.on('add', () => {
        const element = marker.getElement();
        if (element) {
          element.setAttribute('role', 'button');
          element.setAttribute('aria-label', label);
        }
      });

      marker.on('click', () => onSelectReport(report.id));
      marker.addTo(markersLayer);
    });
  }

  function fitReports(reports) {
    if (!map || !reports.length) return;
    const bounds = L.latLngBounds(reports.map((report) => [report.lat, report.lng]));
    map.fitBounds(bounds, {
      padding: [48, 48],
      maxZoom: 16,
      animate: !prefersReducedMotion()
    });
  }

  function panToReport(report) {
    focusCoordinates(report.lat, report.lng, 17);
  }

  function focusCoordinates(lat, lng, minimumZoom = 16) {
    if (!map || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return;
    const targetZoom = Math.max(map.getZoom(), minimumZoom);
    if (prefersReducedMotion()) {
      map.setView([Number(lat), Number(lng)], targetZoom);
    } else {
      map.flyTo([Number(lat), Number(lng)], targetZoom, { duration: 0.55 });
    }
  }

  function showSearchLocation(location) {
    if (!map || !location) return;
    clearSearchLocation();

    searchMarker = L.marker([location.lat, location.lng], {
      icon: L.divIcon({
        className: 'rutalibre-marker search-marker',
        html:
          '<div class="search-pin" aria-hidden="true">' +
          '<svg viewBox="0 0 32 40" fill="none">' +
          '<path d="M16 38s14-12.8 14-23A14 14 0 0 0 2 15c0 10.2 14 23 14 23Z" fill="currentColor" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>' +
          '<circle cx="16" cy="15" r="5" fill="#fff"/>' +
          '</svg>' +
          '</div>',
        iconSize: [32, 40],
        iconAnchor: [16, 38],
        tooltipAnchor: [0, -34]
      }),
      keyboard: true,
      zIndexOffset: 850
    });

    searchMarker.bindTooltip(escapeHTML(location.label || 'Lugar encontrado'), {
      direction: 'top',
      className: 'ruta-tooltip',
      opacity: 1
    });
    searchMarker.addTo(map);
    focusCoordinates(location.lat, location.lng, 16);
  }

  function clearSearchLocation() {
    if (searchMarker && map) {
      map.removeLayer(searchMarker);
      searchMarker = null;
    }
  }

  function setDraftLocation(location) {
    if (!map || !location) return;
    clearDraftLocation();

    draftMarker = L.marker([location.lat, location.lng], {
      icon: L.divIcon({
        className: 'rutalibre-marker',
        html: '<div class="map-pin map-pin--draft"><span class="map-pin__icon" aria-hidden="true">📍</span></div>',
        iconSize: [48, 58],
        iconAnchor: [24, 56]
      }),
      interactive: false,
      keyboard: false,
      zIndexOffset: 800
    }).addTo(map);
  }

  function clearDraftLocation() {
    if (draftMarker && map) {
      map.removeLayer(draftMarker);
      draftMarker = null;
    }
  }

  function showUserLocation(latlng, accuracy = 50, { immediate = false, recenter = true } = {}) {
    if (!map) return;
    if (userLayer) map.removeLayer(userLayer);
    userLayer = L.layerGroup().addTo(map);

    L.circle(latlng, {
      radius: Math.min(Math.max(Number(accuracy) || 50, 25), 400),
      color: '#1d6ff2',
      weight: 1,
      fillColor: '#1d6ff2',
      fillOpacity: 0.1,
      interactive: false
    }).addTo(userLayer);

    L.marker(latlng, {
      icon: L.divIcon({
        className: 'rutalibre-marker',
        html: '<div class="user-dot" aria-hidden="true"></div>',
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      }),
      interactive: false,
      keyboard: false,
      zIndexOffset: 900
    }).addTo(userLayer);

    if (!recenter) return;

    if (immediate || prefersReducedMotion()) {
      map.setView(latlng, 16);
    } else {
      map.flyTo(latlng, 16, { duration: 0.6 });
    }
  }

  function clearUserLocation() {
    if (userLayer && map) {
      map.removeLayer(userLayer);
      userLayer = null;
    }
  }

  function setPickMode(active) {
    pickMode = Boolean(active);
    container.classList.toggle('is-picking', pickMode);
  }

  function zoomIn() {
    map?.zoomIn();
  }

  function zoomOut() {
    map?.zoomOut();
  }

  function getCenter() {
    if (!map) return null;
    const center = map.getCenter();
    return { lat: center.lat, lng: center.lng };
  }

  function getBounds() {
    return map ? map.getBounds() : null;
  }

  function invalidateSize() {
    if (!map) return;
    window.setTimeout(() => map.invalidateSize(), 80);
  }

  const leafletMap = init();

  return {
    map: leafletMap,
    renderReports,
    fitReports,
    panToReport,
    focusCoordinates,
    showSearchLocation,
    clearSearchLocation,
    setDraftLocation,
    clearDraftLocation,
    showUserLocation,
    clearUserLocation,
    setPickMode,
    zoomIn,
    zoomOut,
    getCenter,
    getBounds,
    invalidateSize
  };
}

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
