/** Lógica principal de Ruta Libre. */

import { CATEGORIES, priorityCategoriesFor } from './data.js';
import { sharedModeEnabled } from './config.js';
import {
  castSharedVote,
  createSharedComment,
  createSharedReport,
  deleteSharedReport,
  fetchComments,
  fetchReports,
  fetchUserVotes,
  flagSharedComment,
  flagSharedReport
} from './api.js';
import {
  getUserId,
  deleteReport,
  loadComments,
  loadFlags,
  loadProfile,
  loadReports,
  loadVotes,
  saveComments,
  saveFlags,
  saveProfile,
  saveReports,
  saveVotes
} from './storage.js';
import {
  announce,
  createSheetController,
  setButtonBusy,
  showToast,
  trapFocus
} from './ui.js';
import { createMapController } from './map.js';
import {
  ageChoicesHTML,
  detailHTML,
  filtersHTML,
  listHTML,
  mobilityChoicesHTML,
  photoFieldHTML,
  priorityPreviewHTML,
  profileHTML,
  reportFormHTML,
  locationBoxHTML
} from './templates.js';
import { compressImage, uid } from './utils.js';

const ALL_CATEGORY_IDS = CATEGORIES.map((category) => category.id);

const els = {
  app: document.getElementById('app'),
  map: document.getElementById('map'),
  mapShell: document.querySelector('.map-shell'),
  mapLoading: document.getElementById('map-loading'),
  topbar: document.querySelector('.map-topbar'),
  bottomLeft: document.querySelector('.map-bottom-left'),
  mapSide: document.querySelector('.map-side'),
  notice: document.getElementById('map-notice'),
  noticeText: document.getElementById('map-notice-text'),
  noticeAction: document.getElementById('map-notice-action'),
  noticeCancel: document.getElementById('map-notice-cancel'),
  profileButton: document.getElementById('btn-profile'),
  themeButton: document.getElementById('btn-theme'),
  filtersButton: document.getElementById('btn-filters'),
  filtersDot: document.getElementById('filters-dot'),
  searchButton: document.getElementById('btn-search-place'),
  searchPanel: document.getElementById('search-panel'),
  searchForm: document.getElementById('search-form'),
  searchInput: document.getElementById('search-input'),
  searchClear: document.getElementById('btn-search-clear'),
  searchClose: document.getElementById('btn-search-close'),
  searchStatus: document.getElementById('search-status'),
  searchResults: document.getElementById('search-results'),
  quickPriority: document.getElementById('quick-priority'),
  quickAll: document.getElementById('quick-all'),
  quickMine: document.getElementById('quick-mine'),
  listButton: document.getElementById('btn-list'),
  visibleCount: document.getElementById('visible-count'),
  fab: document.getElementById('btn-report'),
  zoomIn: document.getElementById('btn-zoom-in'),
  zoomOut: document.getElementById('btn-zoom-out'),
  locate: document.getElementById('btn-locate'),
  onboarding: document.getElementById('onboarding'),
  onboardingForm: document.getElementById('onboarding-form'),
  onboardingAge: document.getElementById('onboarding-age-options'),
  onboardingMobility: document.getElementById('onboarding-mobility-options'),
  skipOnboarding: document.getElementById('skip-onboarding'),
  sheet: document.getElementById('sheet'),
  sheetBackdrop: document.getElementById('sheet-backdrop'),
  sheetTitle: document.getElementById('sheet-title'),
  sheetBody: document.getElementById('sheet-body'),
  sheetClose: document.getElementById('sheet-close'),
  syncStatus: document.getElementById('sync-status'),
  syncStatusText: document.getElementById('sync-status-text')
};

const SHARED = sharedModeEnabled();

const state = {
  profile: loadProfile(),
  reports: SHARED ? [] : loadReports(),
  votes: SHARED ? {} : loadVotes(),
  comments: SHARED ? {} : loadComments(),
  commentFlags: SHARED ? {} : loadFlags('comment'),
  reportFlags: SHARED ? {} : loadFlags('report'),
  userId: getUserId(),
  shared: SHARED,
  sharedOnline: false,
  loadingRemote: SHARED,
  refreshing: false,
  search: {
    open: false,
    query: '',
    results: [],
    loading: false,
    error: '',
    controller: null,
    timer: null,
    lastRequestAt: 0
  },
  lastCommentAt: 0,
  lastReportAt: 0,
  locationWatchId: null,
  locationWatchActive: false,
  followLocation: false,
  lastUserPosition: null,
  filters: {
    categories: new Set(ALL_CATEGORY_IDS),
    status: 'todos',
    mode: 'all',
    mine: false
  },
  draft: null,
  picking: false,
  selectedId: null,
  visibleReports: []
};

const sheet = createSheetController({
  sheet: els.sheet,
  backdrop: els.sheetBackdrop,
  title: els.sheetTitle,
  body: els.sheetBody,
  closeButton: els.sheetClose
});

let mapController = null;
let firstRender = true;
let initialLocationRequested = false;

const LOCATION_HINT_KEY = 'rutalibre.v1.locationHint';
const THEME_KEY = 'rutalibre.v1.theme';
const MAX_REPORT_DISTANCE_M = 1500;

/* ---------- Reportes compartidos ---------- */

let sharedPollTimer = null;

function updateSyncStatus() {
  if (!els.syncStatus || !els.syncStatusText) return;
  els.syncStatus.hidden = false;

  if (!state.shared) {
    els.syncStatus.className = 'map-status map-status--local';
    els.syncStatusText.textContent = 'Modo local';
    return;
  }

  if (state.loadingRemote) {
    els.syncStatus.className = 'map-status map-status--loading';
    els.syncStatusText.textContent = 'Conectando…';
    return;
  }

  if (state.sharedOnline) {
    els.syncStatus.className = 'map-status map-status--online';
    els.syncStatusText.textContent = 'Comunidad en línea';
  } else {
    els.syncStatus.className = 'map-status map-status--offline';
    els.syncStatusText.textContent = 'Sin conexión';
  }
}

async function startSharedMode() {
  window.addEventListener('online', handleBrowserOnline);
  window.addEventListener('offline', handleBrowserOffline);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshSharedReports();
  });

  await loadSharedReports({ initial: true });
  startSharedPolling();
}

async function loadSharedReports({ initial = false } = {}) {
  state.loadingRemote = true;
  state.sharedOnline = false;
  if (initial) state.reports = [];
  updateSyncStatus();
  render();

  try {
    const [reports, votes, comments] = await Promise.all([
      fetchReports(),
      fetchUserVotes(state.userId).catch(() => ({})),
      fetchComments().catch(() => ({}))
    ]);

    state.reports = reports;
    state.votes = votes;
    state.comments = comments;
    state.sharedOnline = true;
    state.loadingRemote = false;
    updateSyncStatus();
    render();

    if (!reports.length) showEmptySharedNotice();
  } catch (error) {
    state.loadingRemote = false;
    state.sharedOnline = false;
    updateSyncStatus();

    if (initial) {
      state.reports = loadReports();
      state.votes = loadVotes();
      state.comments = loadComments();
      render();
      showSharedErrorNotice();
    } else {
      showToast(
        'No pudimos actualizar los reportes.',
        'error'
      );
    }
  }
}

async function retrySharedMode() {
  hideMapNotice();
  await loadSharedReports({ initial: true });
}

function startSharedPolling() {
  if (sharedPollTimer) return;
  sharedPollTimer = window.setInterval(refreshSharedReports, 15000);
}

async function refreshSharedReports() {
  if (!state.shared || state.refreshing || state.loadingRemote || document.hidden) return;

  state.refreshing = true;
  try {
    const wasOnline = state.sharedOnline;
    const [reports, votes, comments] = await Promise.all([
      fetchReports(),
      wasOnline
        ? Promise.resolve(state.votes)
        : fetchUserVotes(state.userId).catch(() => ({})),
      fetchComments().catch(() => state.comments)
    ]);
    const changed =
      reportsSignature(reports) !== reportsSignature(state.reports) ||
      commentsSignature(comments) !== commentsSignature(state.comments);

    state.reports = reports;
    state.comments = comments;
    if (!wasOnline) {
      state.votes = votes;
      state.sharedOnline = true;
      updateSyncStatus();
      if (els.noticeText.textContent.startsWith('No pudimos conectar')) {
        hideMapNotice();
      }
      showToast('Volvimos a conectar con la comunidad.', 'info');
    }
    if (changed) render({ manageNotice: false });
  } catch {
    if (state.sharedOnline) {
      state.sharedOnline = false;
      updateSyncStatus();
      showToast('Se perdió la conexión con los reportes compartidos.', 'error');
    }
  } finally {
    state.refreshing = false;
  }
}

function reportsSignature(reports) {
  return reports
    .map((report) => `${report.id}:${report.status}:${report.confirms}:${report.lastActivityAt}`)
    .join('|');
}

function commentsSignature(comments) {
  return Object.entries(comments || {})
    .map(([reportId, list]) => {
      const visible = (Array.isArray(list) ? list : []).filter((comment) => !comment.hidden);
      return `${reportId}:${visible.length}:${visible[visible.length - 1]?.id || ''}`;
    })
    .join('|');
}

function commentsFor(reportId) {
  const list = Array.isArray(state.comments[reportId]) ? state.comments[reportId] : [];
  return list.filter((comment) => !comment.hidden);
}

function visibleCommentsByReport() {
  const grouped = {};
  Object.keys(state.comments || {}).forEach((reportId) => {
    const visible = commentsFor(reportId);
    if (visible.length) grouped[reportId] = visible;
  });
  return grouped;
}

function isMyReport(report) {
  return Boolean(report?.createdBy && report.createdBy === state.userId);
}

function handleBrowserOnline() {
  if (state.shared) refreshSharedReports();
}

function handleBrowserOffline() {
  if (!state.shared || !state.sharedOnline) return;
  state.sharedOnline = false;
  updateSyncStatus();
  showToast(
    'Sin conexión. Los reportes no se van a actualizar.',
    'error'
  );
}

function showSharedErrorNotice() {
  showMapNotice({
    text: 'No pudimos conectar. Estás en modo local.',
    primaryLabel: 'Reintentar',
    onPrimary: retrySharedMode,
    variant: 'info'
  });
}

function showEmptySharedNotice() {
  showMapNotice({
    text: 'Todavía no hay reportes. Podés crear el primero.',
    primaryLabel: 'Reportar',
    onPrimary: () => {
      hideMapNotice();
      openReportSheet();
    },
    variant: 'info'
  });
}

/* ---------- Inicio ---------- */

function init() {
  applySavedTheme();
  renderOnboardingOptions();
  setupOnboarding();
  setupStaticEvents();
  updateLocationButton();
  setupMap();
  setInitialFilters(state.profile);
  render();
  updateSyncStatus();

  if (state.shared) startSharedMode();

  if (!state.profile) {
    showOnboarding();
  } else {
    hideOnboarding({ focus: false });
    requestInitialLocation();
  }
  window.__rutalibreReady = true;
}

function setupStaticEvents() {
  els.themeButton?.addEventListener('click', toggleTheme);
  els.profileButton.addEventListener('click', () => {
    if (!state.profile) {
      showOnboarding();
      return;
    }
    openProfileSheet();
  });

  els.filtersButton.addEventListener('click', openFiltersSheet);
  els.listButton.addEventListener('click', openListSheet);
  els.fab.addEventListener('click', () => openReportSheet());

  els.searchButton?.addEventListener('click', toggleSearchPanel);
  els.searchClose?.addEventListener('click', () => setSearchPanel(false));
  els.searchClear?.addEventListener('click', clearSearchInput);
  els.searchForm?.addEventListener('submit', handleSearchSubmit);
  els.searchInput?.addEventListener('input', handleSearchInput);
  document.addEventListener('keydown', (event) => {
    const inSearch =
      els.searchPanel?.contains(event.target) || els.searchButton?.contains(event.target);
    if (event.key === 'Escape' && state.search.open && inSearch) setSearchPanel(false);
  });

  els.quickPriority?.addEventListener('click', () => {
    applyQuickCategories('priority');
  });
  els.quickAll?.addEventListener('click', () => {
    applyQuickCategories('all');
  });
  els.quickMine?.addEventListener('click', () => {
    applyQuickCategories('mine');
  });

  els.zoomIn.addEventListener('click', () => mapController?.zoomIn());
  els.zoomOut.addEventListener('click', () => mapController?.zoomOut());
  els.locate.addEventListener('click', locateUser);
}

/* ---------- Búsqueda de lugares ---------- */

function toggleSearchPanel() {
  setSearchPanel(!state.search.open);
}

function setSearchPanel(open) {
  if (!els.searchPanel) return;

  state.search.open = Boolean(open);
  if (state.search.open) {
    updateSearchClearButton();
    return;
  }

  clearSearchDebounce();
  clearSearchInput({ focus: false });
}

function updateSearchClearButton() {
  if (!els.searchClear) return;
  els.searchClear.hidden = !(els.searchInput?.value || '');
}

function clearSearchInput({ focus = true } = {}) {
  if (els.searchInput) els.searchInput.value = '';
  updateSearchClearButton();
  state.search.controller?.abort();
  state.search = { ...state.search, results: [], loading: false, controller: null, error: '' };
  renderSearchResults();
  setSearchStatus('');
  if (focus) els.searchInput?.focus();
}

function clearSearchDebounce() {
  if (state.search.timer !== null) {
    window.clearTimeout(state.search.timer);
    state.search.timer = null;
  }
}

function setSearchStatus(message) {
  if (els.searchStatus) els.searchStatus.textContent = message || '';
}

function renderSearchResults() {
  const list = els.searchResults;
  if (!list) return;

  list.textContent = '';
  els.mapShell?.classList.toggle('is-search-open', state.search.results.length > 0);
  state.search.results.forEach((place, index) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'search-result';

    const icon = document.createElement('span');
    icon.className = 'search-result__icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M12 21s-6.5-5.4-6.5-10.2A6.5 6.5 0 0 1 12 4.3a6.5 6.5 0 0 1 6.5 6.5C18.5 15.6 12 21 12 21Z"></path>' +
      '<circle cx="12" cy="10.8" r="2.5"></circle>' +
      '</svg>';

    const label = document.createElement('span');
    label.className = 'search-result__label';
    label.textContent = place.label;

    const detail = document.createElement('small');
    detail.textContent = place.detail;
    button.append(icon, label, detail);
    button.addEventListener('click', () => selectSearchPlace(index));

    item.append(button);
    list.append(item);
  });
}

function normalizeSearchPlace(row) {
  if (!row) return null;
  const lat = Number(row.lat);
  // Nominatim devuelve "lon"; "lng" se acepta para otros proveedores.
  const lng = Number(row.lon ?? row.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const label =
    typeof row.display_name === 'string' && row.display_name.trim()
      ? row.display_name.trim()
      : typeof row.name === 'string' && row.name.trim()
        ? row.name.trim()
        : 'Lugar encontrado';

  return {
    lat,
    lng,
    label,
    detail: `${lat.toFixed(5)}, ${lng.toFixed(5)}`
  };
}

function handleSearchSubmit(event) {
  event.preventDefault();
  clearSearchDebounce();

  const query = els.searchInput?.value.trim() || '';
  if (!query) {
    setSearchStatus('Escribí una calle, un número o un lugar para buscar.');
    els.searchInput?.focus();
    return;
  }

  performPlaceSearch(query, { automatic: false });
}

function handleSearchInput() {
  clearSearchDebounce();
  updateSearchClearButton();
  const query = els.searchInput?.value.trim() || '';

  if (query.length < 3) {
    state.search.controller?.abort();
    state.search = { ...state.search, results: [], loading: false, controller: null };
    renderSearchResults();
    setSearchStatus(query ? 'Escribí al menos 3 letras para ver sugerencias.' : '');
    return;
  }

  state.search.timer = window.setTimeout(() => {
    performPlaceSearch(query, { automatic: true });
  }, 700);
}

async function performPlaceSearch(query, { automatic = false } = {}) {
  state.search.timer = null;
  state.search.controller?.abort();

  // Nominatim pide no superar una consulta por segundo.
  const wait = Math.max(0, 1100 - (Date.now() - state.search.lastRequestAt));
  if (wait > 0) {
    state.search.timer = window.setTimeout(() => {
      performPlaceSearch(query, { automatic });
    }, wait);
    return;
  }

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  state.search = {
    ...state.search,
    query,
    results: [],
    loading: true,
    error: '',
    controller,
    lastRequestAt: Date.now()
  };
  renderSearchResults();
  if (!automatic) setSearchStatus('Buscando lugares…');

  try {
    const params = new URLSearchParams({
      q: query,
      format: 'jsonv2',
      addressdetails: '1',
      limit: '5'
    });
    const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
      headers: { 'Accept-Language': 'es-AR,es;q=0.9' },
      signal: controller?.signal
    });
    if (!response.ok) throw new Error('La búsqueda no respondió correctamente.');

    const rows = await response.json();
    if (controller?.signal.aborted) return;

    const results = Array.isArray(rows)
      ? rows.map(normalizeSearchPlace).filter(Boolean)
      : [];
    state.search = { ...state.search, results, loading: false, controller: null };
    renderSearchResults();

    if (results.length) {
      setSearchStatus(
        automatic
          ? `Sugerencias de OpenStreetMap. Eleg? un lugar de la lista.`
          : `Elegí un lugar de la lista.`
      );
      if (!automatic) els.searchResults?.querySelector('button')?.focus();
    } else if (!automatic) {
      setSearchStatus('No encontramos ese lugar. Probá con una dirección más completa.');
      announce('No encontramos ese lugar.');
    }
  } catch (error) {
    if (error?.name === 'AbortError') return;
    state.search = {
      ...state.search,
      results: [],
      loading: false,
      controller: null,
      error: error?.message || 'Error de búsqueda.'
    };
    renderSearchResults();
    if (!automatic) {
      setSearchStatus('No pudimos buscar el lugar. Revisá tu conexión y probá de nuevo.');
      announce('No pudimos buscar el lugar.');
    }
  }
}

function selectSearchPlace(index) {
  const place = state.search.results[index];
  if (!place) return;

  mapController?.showSearchLocation(place);
  setSearchPanel(false);
  announce(`Mapa centrado en ${place.label}.`);
}

/* ---------- Mapa ---------- */

function setupMap() {
  try {
    if (!window.L) throw new Error('Leaflet no está disponible');
    mapController = createMapController({
      container: els.map,
      onSelectReport: (id) => openDetail(id),
      onMapClick: (latlng) => {
        if (state.picking) chooseLocation(latlng);
      },
      onTilesFailed: () => {
        showMapNotice({
          text: 'No pudimos cargar las imágenes del mapa. Los reportes siguen disponibles en la lista.',
          primaryLabel: 'Ver lista',
          onPrimary: openListSheet,
          secondaryLabel: 'Cerrar',
          onSecondary: hideMapNotice,
          variant: 'info'
        });
      }
    });
    if (!mapController?.map) throw new Error('El mapa no pudo inicializarse');
    els.mapLoading.hidden = true;
  } catch {
    els.mapLoading.hidden = true;
    showMapError();
  }
}

function showMapError() {
  els.map.innerHTML = `
    <div class="map-error" role="alert">
      <h2>No pudimos cargar el mapa</h2>
      <p>Revisá tu conexión a internet y volvé a intentarlo. Los reportes guardados siguen disponibles en la lista.</p>
      <button type="button" class="btn btn-primary" id="btn-reload-map" style="margin-top:16px">Recargar</button>
    </div>`;
  document.getElementById('btn-reload-map')?.addEventListener('click', () => window.location.reload());
  els.mapSide.hidden = true;
}

/* ---------- Filtros y render ---------- */

function setInitialFilters(profile) {
  const priority = priorityCategoriesFor(profile?.mobility);
  if (priority.length) {
    state.filters.categories = new Set(priority);
    state.filters.mode = 'priority';
  } else {
    state.filters.categories = new Set(ALL_CATEGORY_IDS);
    state.filters.mode = 'all';
  }
  state.filters.status = 'todos';
  state.filters.mine = false;
}

function activeReports() {
  return state.reports.filter((report) => !report.hidden);
}

function getVisibleReports() {
  const priority = new Set(priorityCategoriesFor(state.profile?.mobility));
  return activeReports()
    .filter((report) => !state.filters.mine || isMyReport(report))
    .filter((report) => state.filters.categories.has(report.categoryId))
    .filter((report) => state.filters.status === 'todos' || report.status === state.filters.status)
    .sort((a, b) => {
      const aPriority = priority.has(a.categoryId) ? 1 : 0;
      const bPriority = priority.has(b.categoryId) ? 1 : 0;
      if (aPriority !== bPriority) return bPriority - aPriority;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
}

let pendingSharedReportId = new URLSearchParams(window.location.search).get('reporte');

function openSharedReportFromUrl() {
  if (!pendingSharedReportId) return;
  const report = state.reports.find((item) => item.id === pendingSharedReportId);
  if (!report) {
    // Si todav?a est? cargando, esperamos; si ya carg? y no existe, soltamos.
    if (!state.loadingRemote) pendingSharedReportId = null;
    return;
  }
  pendingSharedReportId = null;
  // Mostrar todos para asegurar que el pin sea visible.
  state.filters.mine = false;
  state.filters.status = 'todos';
  state.filters.categories = new Set(ALL_CATEGORY_IDS);
  state.filters.mode = 'all';
  render({ manageNotice: false });
  mapController?.panToReport(report);
  openDetail(report.id);
}

function render({ manageNotice = true } = {}) {
  const visible = getVisibleReports();
  state.visibleReports = visible;
  mapController?.renderReports(visible);

  const countLabel = `${visible.length} ${visible.length === 1 ? 'reporte' : 'reportes'}`;
  if (els.visibleCount) els.visibleCount.textContent = String(visible.length);
  els.listButton.setAttribute('aria-label', `Ver reportes. ${countLabel} visibles.`);

  updateQuickButtons();
  updateFilterDot();

  if (firstRender && visible.length) {
    mapController?.fitReports(visible);
    firstRender = false;
  }

  if (state.picking || !manageNotice) return;

  if (state.loadingRemote) {
    showMapNotice({
      text: 'Cargando los reportes de la comunidad…',
      variant: 'info'
    });
  } else if (!visible.length) {
    if (state.filters.mine && !activeReports().some(isMyReport)) {
      showMapNotice({
        text: 'Todavía no creaste reportes.',
        primaryLabel: 'Crear reporte',
        onPrimary: () => {
          hideMapNotice();
          openReportSheet();
        },
        variant: 'info'
      });
    } else {
      showMapNotice({
        text: 'No hay reportes con estos filtros.',
        primaryLabel: 'Ver todos',
        onPrimary: resetFilters,
        variant: 'info'
      });
    }
  } else {
    hideMapNotice();
  }

  openSharedReportFromUrl();
}

function updateQuickButtons() {
  const priority = priorityCategoriesFor(state.profile?.mobility);
  const selected = state.filters.categories;
  const isAll =
    selected.size === ALL_CATEGORY_IDS.length && ALL_CATEGORY_IDS.every((id) => selected.has(id));
  const isPriority =
    priority.length > 0 && selected.size === priority.length && priority.every((id) => selected.has(id));

  if (els.quickPriority) {
    els.quickPriority.hidden = priority.length === 0;
    els.quickPriority.setAttribute('aria-pressed', String(!state.filters.mine && isPriority));
  }
  els.quickAll?.setAttribute('aria-pressed', String(!state.filters.mine && isAll));
  els.quickMine?.setAttribute('aria-pressed', String(state.filters.mine));

  if (state.filters.mine) state.filters.mode = 'mine';
  else if (selected.size === ALL_CATEGORY_IDS.length) state.filters.mode = 'all';
  else if (isPriority) state.filters.mode = 'priority';
  else state.filters.mode = 'custom';
}

function updateFilterDot() {
  els.filtersDot.hidden = !(
    state.filters.mine ||
    state.filters.status !== 'todos' ||
    state.filters.mode === 'custom'
  );
}

function applyQuickCategories(mode) {
  const priority = priorityCategoriesFor(state.profile?.mobility);
  state.filters.status = 'todos';

  if (mode === 'mine') {
    state.filters.mine = true;
    state.filters.categories = new Set(ALL_CATEGORY_IDS);
    state.filters.mode = 'mine';
    render();
    announce('Mostrando los reportes que creaste.');
    return;
  }

  state.filters.mine = false;
  if (mode === 'priority' && priority.length) {
    state.filters.categories = new Set(priority);
    state.filters.mode = 'priority';
    announce('Mostrando los reportes recomendados para tu perfil.');
  } else {
    state.filters.categories = new Set(ALL_CATEGORY_IDS);
    state.filters.mode = 'all';
    announce('Mostrando todos los reportes.');
  }
  render();
}

function resetFilters() {
  state.filters.mine = false;
  state.filters.categories = new Set(ALL_CATEGORY_IDS);
  state.filters.status = 'todos';
  state.filters.mode = 'all';
  render();
  announce('Mostrando todos los reportes.');
}

function showMapNotice({
  text,
  primaryLabel = '',
  onPrimary = null,
  secondaryLabel = '',
  onSecondary = null,
  variant = 'dark'
}) {
  els.notice.hidden = false;
  els.notice.className = `map-notice${variant === 'info' ? ' map-notice--info' : ''}`;
  els.noticeText.textContent = text;

  els.noticeAction.hidden = !primaryLabel;
  els.noticeAction.textContent = primaryLabel;
  els.noticeAction.onclick = onPrimary;

  els.noticeCancel.hidden = !secondaryLabel;
  els.noticeCancel.textContent = secondaryLabel || 'Cancelar';
  els.noticeCancel.onclick = onSecondary;
}

function hideMapNotice() {
  els.notice.hidden = true;
  els.noticeAction.onclick = null;
  els.noticeCancel.onclick = null;
}

/* ---------- Marcar ubicación en el mapa ---------- */

function startPicking() {
  if (!mapController) {
    setLocationFeedback('El mapa no está disponible. Podés usar tu ubicación actual.');
    return;
  }
  if (!state.draft) state.draft = newReportDraft();
  state.picking = true;
  sheet.close();
  setPickMode(true);
}

function setPickMode(active) {
  state.picking = active;
  mapController?.setPickMode(active);
  els.mapShell.classList.toggle('is-picking', active);

  [els.topbar, els.fab, els.bottomLeft].forEach((element) => {
    element.inert = active;
    if (active) element.setAttribute('aria-hidden', 'true');
    else element.removeAttribute('aria-hidden');
  });

  if (active) {
    showMapNotice({
      text: 'Tocá el mapa en el lugar del problema. También podés usar el centro del mapa.',
      primaryLabel: 'Usar el centro',
      onPrimary: () => {
        const center = mapController?.getCenter();
        if (center) chooseLocation(center);
      },
      secondaryLabel: 'Cancelar',
      onSecondary: cancelPicking
    });
    requestAnimationFrame(() => els.map.focus({ preventScroll: true }));
  } else {
    hideMapNotice();
  }
}

function cancelPicking() {
  setPickMode(false);
  openReportSheet();
}

function chooseLocation(latlng) {
  if (!state.draft || !latlng) return;
  const distanceError = validateReportDistance(latlng);
  if (distanceError) {
    showToast(distanceError, 'error', 7000);
    announce('No se pudo marcar ese lugar.');
    return;
  }
  state.draft.location = { lat: latlng.lat, lng: latlng.lng };
  mapController?.setDraftLocation(state.draft.location);
  setPickMode(false);
  openReportSheet('input[name="report-category"]');
  announce('Ubicaci?n marcada.');
}

/* ---------- Ubicación del usuario ---------- */

function locateUser() {
  if (!mapController) {
    showToast('El mapa no est? disponible en este momento.', 'error');
    return;
  }

  // Cada toque pide una posici?n nueva al dispositivo: si el punto estaba
  // desubicado o era viejo, se corrige y el mapa vuelve a centrarse.
  requestUserLocation({
    button: els.locate,
    maximumAge: 0,
    onSuccess: (position) => {
      rememberUserPosition(position);
      mapController.showUserLocation(
        state.lastUserPosition.latlng,
        state.lastUserPosition.accuracy,
        { immediate: true, recenter: true }
      );
      if (!state.locationWatchActive) startLocationWatch();
      announce('Ubicaci?n actualizada y mapa centrado en tu posici?n.');
    },
    onError: (message) => showToast(message, 'error')
  });
}

function rememberUserPosition(position) {
  state.lastUserPosition = {
    latlng: [position.coords.latitude, position.coords.longitude],
    accuracy: position.coords.accuracy
  };
}

function startLocationWatch() {
  if (!navigator.geolocation?.watchPosition || state.locationWatchActive) return;

  state.locationWatchId = navigator.geolocation.watchPosition(
    (position) => {
      rememberUserPosition(position);
      // Solo actualiza el punto azul; no mueve la c?mara para no molestar.
      mapController?.showUserLocation(
        state.lastUserPosition.latlng,
        state.lastUserPosition.accuracy,
        { recenter: false }
      );
    },
    (error) => {
      if (error?.code === 1) {
        stopLocationWatch();
        showLocationDeniedHint();
      }
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
  );
  state.locationWatchActive = true;
  updateLocationButton();
}

function stopLocationWatch() {
  if (state.locationWatchId !== null && navigator.geolocation?.clearWatch) {
    navigator.geolocation.clearWatch(state.locationWatchId);
  }
  state.locationWatchId = null;
  state.locationWatchActive = false;
  state.followLocation = false;
  updateLocationButton();
}

function updateLocationButton() {
  if (!els.locate) return;
  els.locate.setAttribute('aria-pressed', String(state.locationWatchActive));
  els.locate.setAttribute(
    'aria-label',
    'Actualizar mi ubicaci?n y centrar el mapa'
  );
  els.locate.title = 'Toc? para obtener tu posici?n actual y centrar el mapa.';
  els.locate.classList.toggle('is-live', state.locationWatchActive);
}

/**
 * Al abrir la app, centra una vez y luego solo actualiza el punto azul.
 */
async function requestInitialLocation() {
  if (initialLocationRequested || !mapController || !navigator.geolocation) return;
  initialLocationRequested = true;

  try {
    if (navigator.permissions?.query) {
      const permission = await navigator.permissions.query({ name: 'geolocation' });
      if (permission.state === 'denied') {
        showLocationDeniedHint();
        return;
      }
    }
  } catch {
    // Algunos navegadores no permiten consultar el permiso: se intenta igual.
  }

  navigator.geolocation.getCurrentPosition(
    (position) => {
      rememberUserPosition(position);
      mapController?.showUserLocation(
        state.lastUserPosition.latlng,
        state.lastUserPosition.accuracy,
        { immediate: true, recenter: true }
      );
      startLocationWatch();
      announce('Mapa centrado en tu ubicaci?n.');
    },
    (error) => {
      if (error?.code === error?.PERMISSION_DENIED) showLocationDeniedHint();
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
  );
}

function showLocationDeniedHint() {
  try {
    if (localStorage.getItem(LOCATION_HINT_KEY) === '1') return;
    localStorage.setItem(LOCATION_HINT_KEY, '1');
  } catch {
    // Si el almacenamiento no est? disponible, se muestra igual.
  }

  showToast(
    'Tu ubicaci?n est? bloqueada en el navegador. Habilitala en los permisos del sitio o marc? el lugar en el mapa.',
    'info',
    8000
  );
}

function distanceMeters(a, b) {
  const toRad = (value) => (value * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

function validateReportDistance(latlng) {
  if (!state.lastUserPosition) {
    return 'Activ? tu ubicaci?n para confirmar que est?s cerca del lugar. Si no pod?s, acerc? el mapa a donde est?s y volv? a intentarlo.';
  }
  const here = { lat: state.lastUserPosition.latlng[0], lng: state.lastUserPosition.latlng[1] };
  const there = { lat: Number(latlng.lat), lng: Number(latlng.lng) };
  const distance = distanceMeters(here, there);
  if (distance > MAX_REPORT_DISTANCE_M) {
    const km = (distance / 1000).toFixed(1).replace('.', ',');
    const maxKm = (MAX_REPORT_DISTANCE_M / 1000).toFixed(1).replace('.', ',');
    return `El punto elegido est? a ${km} km de tu ubicaci?n. Para evitar reportes falsos, solo pod?s reportar lugares cercanos (hasta ${maxKm} km).`;
  }
  return '';
}

function requestUserLocation({ button, onSuccess, onError, maximumAge = 60000 }) {
  if (!navigator.geolocation) {
    onError('Este navegador no permite obtener tu ubicación. Podés marcar el lugar en el mapa.');
    return;
  }

  setButtonBusy(button, true, 'Buscando tu ubicación…', { spinner: true });
  navigator.geolocation.getCurrentPosition(
    (position) => {
      setButtonBusy(button, false);
      onSuccess(position);
    },
    (error) => {
      setButtonBusy(button, false);
      onError(geolocationMessage(error));
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge }
  );
}

function geolocationMessage(error) {
  if (error?.code === 1) {
    return 'No diste permiso para usar tu ubicación. Podés marcar el lugar en el mapa.';
  }
  if (error?.code === 3) {
    return 'La ubicación tardó demasiado. Probá de nuevo o marcá el lugar en el mapa.';
  }
  return 'No pudimos obtener tu ubicación. Probá de nuevo o marcá el lugar en el mapa.';
}

/* ---------- Bienvenida ---------- */

function renderOnboardingOptions() {
  els.onboardingAge.innerHTML = ageChoicesHTML(null, 'onboarding-age');
  els.onboardingMobility.innerHTML = mobilityChoicesHTML(null, 'onboarding-mobility');
}

function setupOnboarding() {
  els.onboardingForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const ageRange =
      els.onboardingForm.querySelector('input[name="onboarding-age"]:checked')?.value || 'prefiero-no';
    const mobility =
      els.onboardingForm.querySelector('input[name="onboarding-mobility"]:checked')?.value || 'prefiero-no';

    completeOnboarding(
      {
        ageRange,
        mobility,
        skipped: false,
        completedAt: new Date().toISOString()
      },
      'Preferencias guardadas. El mapa está listo.'
    );
  });

  els.skipOnboarding.addEventListener('click', () => {
    completeOnboarding(
      {
        ageRange: 'prefiero-no',
        mobility: 'prefiero-no',
        skipped: true,
        completedAt: new Date().toISOString()
      },
      'Podés configurar tu perfil cuando quieras desde “Mi perfil”.'
    );
  });

  els.onboarding.addEventListener('keydown', (event) => {
    if (!els.onboarding.hidden) trapFocus(event, els.onboarding);
  });
}

function completeOnboarding(profile, message) {
  if (!saveProfile(profile)) {
    showToast('No pudimos guardar tus preferencias en este dispositivo.', 'error');
  }
  state.profile = profile;
  setInitialFilters(profile);
  hideOnboarding({ focus: true });
  render();
  requestInitialLocation();
  announce('Mapa listo. Podés consultar los reportes y agregar uno nuevo.');
}

function showOnboarding() {
  els.onboarding.hidden = false;
  els.app.inert = true;
  els.app.setAttribute('aria-hidden', 'true');
  document.body.classList.add('overlay-open');
  requestAnimationFrame(() => {
    els.onboarding.querySelector('input[name="onboarding-age"]')?.focus();
  });
}

function hideOnboarding({ focus }) {
  els.onboarding.hidden = true;
  els.app.inert = false;
  els.app.removeAttribute('aria-hidden');
  document.body.classList.remove('overlay-open');
  mapController?.invalidateSize();
  if (focus) {
    requestAnimationFrame(() => els.map.focus({ preventScroll: true }));
  }
}

/* ---------- Perfil ---------- */

function openProfileSheet() {
  if (!state.profile) {
    showOnboarding();
    return;
  }
  sheet.open({
    title: 'Mi perfil',
    content: profileHTML(state.profile),
    className: 'sheet--profile',
    onClose: () => {}
  });
  bindProfileForm();
}

function bindProfileForm() {
  const form = document.getElementById('profile-form');
  if (!form) return;

  form.querySelectorAll('input[name="profile-mobility"]').forEach((input) => {
    input.addEventListener('change', () => {
      const preview = document.getElementById('profile-priority-preview');
      if (preview) preview.innerHTML = priorityPreviewHTML(input.value);
    });
  });

  const locationToggle = form.querySelector('#btn-location-toggle');
  if (locationToggle) {
    const updateLabel = () => {
      locationToggle.textContent = state.locationWatchActive
        ? 'Pausar el seguimiento de ubicación'
        : 'Activar el seguimiento de ubicación';
    };
    updateLabel();
    locationToggle.addEventListener('click', () => {
      if (state.locationWatchActive) {
        stopLocationWatch();
        announce('Seguimiento de ubicación pausado.');
      } else {
        startLocationWatch({ follow: true });
        if (!state.locationWatchActive) {
          showToast('No pudimos activar el seguimiento. Revisá los permisos.', 'error');
        }
        announce(
          state.locationWatchActive
            ? 'Seguimiento de ubicación activado.'
            : 'No pudimos activar el seguimiento.'
        );
      }
      updateLabel();
    });
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const ageRange =
      form.querySelector('input[name="profile-age"]:checked')?.value || 'prefiero-no';
    const mobility =
      form.querySelector('input[name="profile-mobility"]:checked')?.value || 'prefiero-no';
    const wasPriorityMode = state.filters.mode === 'priority';

    const nextProfile = {
      ...state.profile,
      ageRange,
      mobility,
      skipped: false,
      completedAt: state.profile.completedAt || new Date().toISOString()
    };

    if (!saveProfile(nextProfile)) {
      showToast('No pudimos guardar los cambios en este dispositivo.', 'error');
    }
    state.profile = nextProfile;

    if (wasPriorityMode) {
      const priority = priorityCategoriesFor(mobility);
      if (priority.length) {
        state.filters.categories = new Set(priority);
        state.filters.mode = 'priority';
      } else {
        state.filters.categories = new Set(ALL_CATEGORY_IDS);
        state.filters.mode = 'all';
      }
    }

    sheet.close();
    render();
    announce('Preferencias guardadas. El mapa se actualizó.');
  });

  form.querySelector('[data-close-profile]')?.addEventListener('click', () => sheet.close());
}

/* ---------- Filtros (ventana) ---------- */

function openFiltersSheet() {
  const visible = getVisibleReports();
  sheet.open({
    title: 'Filtrar reportes',
    content: filtersHTML({
      filters: state.filters,
      totalReports: activeReports().length,
      visibleCount: visible.length,
      mobility: state.profile?.mobility
    }),
    className: 'sheet--filters'
  });
  bindFiltersSheet();
}

function bindFiltersSheet() {
  const body = els.sheetBody;
  const priority = priorityCategoriesFor(state.profile?.mobility);

  body.querySelectorAll('input[name="filter-category"]').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      const selected = new Set(
        Array.from(body.querySelectorAll('input[name="filter-category"]:checked')).map(
          (input) => input.value
        )
      );
      if (!selected.size) {
        checkbox.checked = true;
        showToast('Dejá al menos un tipo de problema seleccionado.', 'error');
        return;
      }
      state.filters.categories = selected;
      updateQuickButtons();
      updateFilterDot();
      render();
      updateFilterSummary();
    });
  });

  body.querySelectorAll('input[name="filter-status"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      state.filters.status = radio.value;
      updateFilterDot();
      render();
      updateFilterSummary();
    });
  });

  body.querySelector('[data-filter-preset="all"]')?.addEventListener('click', () => {
    setCategoryCheckboxes(ALL_CATEGORY_IDS);
    state.filters.categories = new Set(ALL_CATEGORY_IDS);
    state.filters.mode = 'all';
    updateQuickButtons();
    updateFilterDot();
    render();
    updateFilterSummary();
  });

  body.querySelector('[data-filter-preset="priority"]')?.addEventListener('click', () => {
    if (!priority.length) return;
    setCategoryCheckboxes(priority);
    state.filters.categories = new Set(priority);
    state.filters.mode = 'priority';
    updateQuickButtons();
    updateFilterDot();
    render();
    updateFilterSummary();
  });

  body.querySelector('[data-reset-filters]')?.addEventListener('click', () => {
    setCategoryCheckboxes(ALL_CATEGORY_IDS);
    body
      .querySelectorAll('input[name="filter-status"]')
      .forEach((input) => (input.checked = input.value === 'todos'));
    resetFilters();
    updateFilterSummary();
  });

  body.querySelector('[data-close-filters]')?.addEventListener('click', () => sheet.close());
}

function setCategoryCheckboxes(ids) {
  const selected = new Set(ids);
  els.sheetBody.querySelectorAll('input[name="filter-category"]').forEach((input) => {
    input.checked = selected.has(input.value);
  });
}

function updateFilterSummary() {
  const target = document.getElementById('filter-summary-text');
  if (!target) return;
  const visible = getVisibleReports();
  target.textContent = `Mostrando ${visible.length} de ${activeReports().length} reportes.`;
}

/* ---------- Lista de reportes ---------- */

function openListSheet() {
  const mine = Boolean(state.filters.mine);
  const reports = reportsForList(mine);
  sheet.open({
    title: 'Reportes',
    content: listHTML({
      reports,
      mobility: state.profile?.mobility,
      comments: visibleCommentsByReport(),
      mine
    }),
    className: 'sheet--list'
  });
  bindListSheet();
}

function reportsForList(mine) {
  const reports = mine ? activeReports().filter(isMyReport) : activeReports();
  return [...reports].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function bindListSheet() {
  const body = els.sheetBody;

  body.querySelectorAll('[data-list-mode]').forEach((button) => {
    button.addEventListener('click', () => {
      const mine = button.dataset.listMode === 'mine';
      state.filters.mine = mine;
      if (!mine) {
        state.filters.categories = new Set(ALL_CATEGORY_IDS);
        state.filters.status = 'todos';
      }
      render({ manageNotice: false });
      sheet.close();
      openListSheet();
      announce(mine ? 'Mostrando los reportes que creaste.' : 'Mostrando todos los reportes.');
    });
  });

  body.querySelectorAll('[data-report-id]').forEach((button) => {
    button.addEventListener('click', () => {
      const report = state.reports.find((item) => item.id === button.dataset.reportId);
      if (!report) return;
      sheet.close();
      mapController?.panToReport(report);
      openDetail(report.id);
    });
  });

  body.querySelector('[data-reset-filters]')?.addEventListener('click', () => {
    resetFilters();
    sheet.close();
    openListSheet();
  });

  body.querySelector('[data-close-list]')?.addEventListener('click', () => sheet.close());
}

/* ---------- Nuevo reporte ---------- */

function newReportDraft() {
  return {
    location: null,
    categoryId: null,
    comment: '',
    photo: null
  };
}

function openReportSheet(initialFocus = null) {
  if (!state.profile) {
    showOnboarding();
    return;
  }
  if (!state.draft) state.draft = newReportDraft();
  if (state.draft.location) mapController?.setDraftLocation(state.draft.location);

  const focusTarget =
    initialFocus ||
    (state.draft.location ? 'input[name="report-category"]' : '#btn-use-location');

  sheet.open({
    title: 'Reportar un problema',
    content: reportFormHTML(state.draft),
    className: 'sheet--report',
    dismissible: false,
    initialFocus: focusTarget,
    onClose: () => {
      if (!state.picking) resetReportDraft();
    }
  });
  bindReportForm();
}

function resetReportDraft() {
  state.draft = null;
  mapController?.clearDraftLocation();
}

function bindReportForm() {
  const form = document.getElementById('report-form');
  if (!form || !state.draft) return;

  bindLocationControls();
  bindPhotoControls();

  form.querySelectorAll('input[name="report-category"]').forEach((input) => {
    input.addEventListener('change', () => {
      state.draft.categoryId = input.value;
      document.getElementById('category-grid')?.classList.remove('is-invalid');
      hideFormError();
    });
  });

  const comment = form.querySelector('#report-comment');
  comment?.addEventListener('input', () => {
    state.draft.comment = comment.value;
    hideFormError();
  });

  form.addEventListener('submit', submitReport);

  form.querySelector('#btn-cancel-report')?.addEventListener('click', () => {
    resetReportDraft();
    sheet.close();
  });
}

function bindLocationControls() {
  const useLocation = document.getElementById('btn-use-location');
  const pickMap = document.getElementById('btn-pick-map');

  useLocation?.addEventListener('click', () => {
    requestUserLocation({
      button: useLocation,
      onSuccess: (position) => {
        if (!state.draft || !sheet.isOpen) return;
        rememberUserPosition(position);
        const location = { lat: position.coords.latitude, lng: position.coords.longitude };
        state.draft.location = location;
        mapController?.showUserLocation([location.lat, location.lng], position.coords.accuracy, { recenter: false });
        mapController?.setDraftLocation(location);
        updateLocationBox();
        if (!state.locationWatchActive) startLocationWatch();
        announce('Ubicaci?n marcada.');
        requestAnimationFrame(() => {
          document.querySelector('input[name="report-category"]')?.focus();
        });
      },
      onError: (message) => setLocationFeedback(message)
    });
  });

  pickMap?.addEventListener('click', startPicking);
}

function updateLocationBox() {
  const box = document.getElementById('location-box');
  if (!box || !state.draft) return;
  box.classList.toggle('is-set', Boolean(state.draft.location));
  box.classList.remove('is-invalid');
  box.innerHTML = locationBoxHTML(state.draft.location);
  bindLocationControls();
  hideFormError();
}

function setLocationFeedback(message) {
  const feedback = document.getElementById('location-feedback');
  if (!feedback) return;
  feedback.textContent = message;
  feedback.hidden = false;
  announce(message);
}

function bindPhotoControls() {
  const form = document.getElementById('report-form');
  if (!form) return;

  const input = form.querySelector('#report-photo');
  const addButton = form.querySelector('#btn-add-photo');
  const changeButton = form.querySelector('#btn-change-photo');
  const removeButton = form.querySelector('#btn-remove-photo');

  const openPicker = () => input?.click();
  addButton?.addEventListener('click', openPicker);
  changeButton?.addEventListener('click', openPicker);

  removeButton?.addEventListener('click', () => {
    if (!state.draft) return;
    state.draft.photo = null;
    refreshPhotoField();
    announce('Foto quitada.');
  });

  input?.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file || !state.draft) return;
    clearPhotoError();
    const trigger = document.getElementById('btn-add-photo') || document.getElementById('btn-change-photo');
    setButtonBusy(trigger, true, 'Preparando foto…');

    try {
      const dataUrl = await compressImage(file);
      if (!state.draft || !sheet.isOpen) return;
      state.draft.photo = dataUrl;
      refreshPhotoField();
      announce('Foto agregada al reporte.');
    } catch (error) {
      showPhotoError(error?.message || 'No pudimos procesar la imagen.');
    } finally {
      setButtonBusy(trigger, false);
      input.value = '';
    }
  });
}

function refreshPhotoField() {
  const container = document.getElementById('photo-field-content');
  if (!container || !state.draft) return;
  container.innerHTML = photoFieldHTML(state.draft.photo);
  bindPhotoControls();
}

function showPhotoError(message) {
  const error = document.getElementById('photo-error');
  if (!error) return;
  error.textContent = message;
  error.hidden = false;
  announce(message);
}

function clearPhotoError() {
  const error = document.getElementById('photo-error');
  if (error) {
    error.textContent = '';
    error.hidden = true;
  }
}

async function submitReport(event) {
  event.preventDefault();
  if (!state.draft) return;

  const comment = document.getElementById('report-comment');
  state.draft.comment = comment?.value.trim() || '';

  const missing = [];
  if (!state.draft.location) missing.push('la ubicación');
  if (!state.draft.categoryId) missing.push('el tipo de problema');

  if (missing.length) {
    const locationBox = document.getElementById('location-box');
    const categoryGrid = document.getElementById('category-grid');
    if (!state.draft.location) locationBox?.classList.add('is-invalid');
    if (!state.draft.categoryId) categoryGrid?.classList.add('is-invalid');
    setFormError(`Falta elegir ${missing.join(' y ')}.`);
    return;
  }

  const distanceError = validateReportDistance(state.draft.location);
  if (distanceError) {
    document.getElementById('location-box')?.classList.add('is-invalid');
    setFormError(distanceError);
    return;
  }

  if (Date.now() - state.lastReportAt < 90000) {
    setFormError('Esperá un momento antes de publicar otro reporte.');
    return;
  }

  const now = new Date().toISOString();
  const report = {
    id: uid('rep'),
    categoryId: state.draft.categoryId,
    lat: state.draft.location.lat,
    lng: state.draft.location.lng,
    status: 'pendiente',
    confirms: 0,
    comment: state.draft.comment,
    photo: state.draft.photo,
    createdAt: now,
    lastActivityAt: now,
    createdBy: state.userId,
    source: 'user'
  };

  if (state.shared) {
    const submitButton = document.getElementById('btn-submit-report');
    setButtonBusy(submitButton, true, 'Publicando…');

    try {
      const saved = await createSharedReport(report);
      state.sharedOnline = true;
      state.lastReportAt = Date.now();
      updateSyncStatus();
      finishPublishedReport(saved);
    } catch (error) {
      setButtonBusy(submitButton, false);
      setFormError(
        error?.message ||
          'No pudimos publicar el reporte. Revisá tu conexión a internet y probá de nuevo.'
      );
    }
    return;
  }

  const nextReports = [report, ...state.reports];
  const result = saveReports(nextReports);
  if (!result.ok) {
    setFormError(result.error || 'No pudimos guardar el reporte. Probá de nuevo.');
    return;
  }

  state.reports = nextReports;
  finishPublishedReport(report);
}

function finishPublishedReport(report) {
  state.reports = [report, ...state.reports.filter((item) => item.id !== report.id)];
  state.lastReportAt = Date.now();
  state.draft = null;
  mapController?.clearDraftLocation();
  sheet.close();
  mapController?.panToReport(report);
  render();
  showToast('¡Gracias! Tu reporte ya está en el mapa.');
  announce('Reporte publicado. Queda pendiente de verificación comunitaria.');
}

function setFormError(message) {
  const error = document.getElementById('form-error');
  if (!error) return;
  error.textContent = message;
  error.hidden = false;
  error.focus();
  announce(message);
}

function hideFormError() {
  const error = document.getElementById('form-error');
  if (!error) return;
  error.hidden = true;
  error.textContent = '';
}

/* ---------- Tema y compartir ---------- */

function applySavedTheme() {
  let theme = 'light';
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') theme = saved;
  } catch {}
  setTheme(theme, false);
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(next, true);
}

function setTheme(theme, persist) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#111111' : '#0B6B5B');
  if (els.themeButton) {
    const dark = theme === 'dark';
    els.themeButton.setAttribute('aria-pressed', String(dark));
    els.themeButton.setAttribute('aria-label', dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
    els.themeButton.title = dark ? 'Modo claro' : 'Modo oscuro';
    const label = els.themeButton.querySelector('.btn-profile__label');
    if (label) label.textContent = dark ? 'Claro' : 'Tema';
  }
  if (persist) {
    try { localStorage.setItem(THEME_KEY, theme); } catch {}
  }
}

async function shareReport(reportId) {
  const report = state.reports.find((item) => item.id === reportId);
  if (!report) return;
  const url = new URL(window.location.href);
  url.searchParams.set('reporte', reportId);
  const shareUrl = url.toString();
  const title = 'Reporte en Ruta Libre';
  const text = 'Mir? este reporte de accesibilidad en Ruta Libre.';

  try {
    if (navigator.share) {
      await navigator.share({ title, text, url: shareUrl });
      showToast('Enlace listo para compartir.');
      return;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
  }

  try {
    await navigator.clipboard.writeText(shareUrl);
    showToast('Enlace copiado.');
  } catch {
    window.prompt('Copi? este enlace:', shareUrl);
  }
}

/* ---------- Detalle y verificación ---------- */

function detailContent(report) {
  return detailHTML({
    report,
    vote: state.votes[report.id],
    comments: commentsFor(report.id),
    userId: state.userId,
    commentFlags: state.commentFlags,
    reportFlagged: Boolean(state.reportFlags[report.id])
  });
}

function openDetail(reportId) {
  const report = state.reports.find((item) => item.id === reportId);
  if (!report) return;

  state.selectedId = report.id;
  sheet.open({
    title: 'Detalle del reporte',
    content: detailContent(report),
    className: 'sheet--detail',
    onClose: () => {
      state.selectedId = null;
    }
  });
  bindDetail(report);
}

function refreshDetail(report) {
  if (!report || !sheet.isOpen) return;
  sheet.update({ content: detailContent(report) });
  bindDetail(report);
}

function bindDetail(report) {
  const body = els.sheetBody;

  body.querySelectorAll('[data-vote]').forEach((button) => {
    button.addEventListener('click', () => handleVote(report.id, button.dataset.vote));
  });

  body
    .querySelector('#comment-form')
    ?.addEventListener('submit', (event) => submitComment(event, report.id));

  body.querySelector('#btn-delete-report')?.addEventListener('click', () => {
    const box = body.querySelector('#delete-report-box');
    if (!box) return;
    box.hidden = !box.hidden;
    if (!box.hidden) box.querySelector('#btn-confirm-delete')?.focus();
  });
  body.querySelector('#btn-cancel-delete')?.addEventListener('click', () => {
    const box = body.querySelector('#delete-report-box');
    if (box) box.hidden = true;
  });
  body.querySelector('#btn-confirm-delete')?.addEventListener('click', () => deleteOwnReport(report.id));

  body.querySelector('#btn-flag-report')?.addEventListener('click', () => {
    const box = body.querySelector('#report-flag-box');
    if (!box) return;
    box.hidden = !box.hidden;
    if (!box.hidden) box.querySelector('input')?.focus();
  });
  body.querySelector('#btn-cancel-report-flag')?.addEventListener('click', () => {
    const box = body.querySelector('#report-flag-box');
    if (box) box.hidden = true;
  });
  body.querySelector('#btn-submit-report-flag')?.addEventListener('click', () => submitReportFlag(report.id));

  body.querySelectorAll('[data-flag-comment]').forEach((button) => {
    button.addEventListener('click', () => openCommentFlagPicker(button, report.id, button.dataset.flagComment));
  });

  body.querySelector('#btn-share-report')?.addEventListener('click', () => shareReport(report.id));
  body.querySelector('[data-close-detail]')?.addEventListener('click', () => sheet.close());
}

async function submitComment(event, reportId) {
  event.preventDefault();

  const textarea = document.getElementById('comment-body');
  const button = document.getElementById('btn-submit-comment');
  const body = textarea?.value.trim() || '';
  const report = state.reports.find((item) => item.id === reportId);
  if (!report) return;

  if (!body) {
    showCommentError('Escribí un comentario antes de publicarlo.');
    textarea?.focus();
    return;
  }

  const now = Date.now();
  if (now - state.lastCommentAt < 20000) {
    showCommentError('Esperá unos segundos antes de publicar otro comentario.');
    return;
  }

  if (state.shared) {
    setButtonBusy(button, true, 'Publicando…');
    try {
      const saved = await createSharedComment({
        id: uid('com'),
        reportId,
        authorId: state.userId,
        body
      });
      state.comments = { ...state.comments, [reportId]: [...commentsFor(reportId), saved] };
      state.sharedOnline = true;
      state.lastCommentAt = Date.now();
      updateSyncStatus();
      finishComment(report);
    } catch (error) {
      setButtonBusy(button, false);
      showCommentError(
        error?.message || 'No pudimos publicar tu comentario. Revisá tu conexión a internet.'
      );
    }
    return;
  }

  const saved = {
    id: uid('com'),
    reportId,
    authorId: state.userId,
    body,
    createdAt: new Date().toISOString()
  };
  const nextComments = { ...state.comments, [reportId]: [...commentsFor(reportId), saved] };
  const result = saveComments(nextComments);
  if (!result.ok) {
    showCommentError(result.error || 'No pudimos guardar tu comentario.');
    return;
  }

  state.comments = nextComments;
  state.lastCommentAt = Date.now();
  finishComment(report);
}

function finishComment(report) {
  refreshDetail(report);
  if (sheet.isOpen) document.getElementById('comments-title')?.focus();
  showToast('Comentario publicado. Gracias por ayudar.');
  announce('Comentario publicado.');
}

function showCommentError(message) {
  const error = document.getElementById('comment-error');
  if (!error) return;
  error.textContent = message;
  error.hidden = false;
  announce(message);
}

function openCommentFlagPicker(button, reportId, commentId) {
  const footer = button.closest('.comment__footer');
  if (!footer || footer.querySelector('.flag-box')) return;
  const box = document.createElement('div');
  box.className = 'flag-box';
  box.innerHTML = `
    <h4>¿Por qué querés reportar este comentario?</h4>
    <div class="flag-options">
      <label class="flag-option"><input type="radio" name="comment-flag-reason" value="spam"> Spam o publicidad</label>
      <label class="flag-option"><input type="radio" name="comment-flag-reason" value="ofensivo"> Ofensivo o inapropiado</label>
      <label class="flag-option"><input type="radio" name="comment-flag-reason" value="falso"> Información falsa</label>
      <label class="flag-option"><input type="radio" name="comment-flag-reason" value="otro"> Otro motivo</label>
    </div>
    <p class="hint">Si más de 3 personas lo avisan, el comentario se oculta.</p>
    <p class="field-error" role="alert" hidden></p>
    <div class="form-actions">
      <button type="button" class="btn btn-secondary btn-sm" data-send-comment-flag>Enviar aviso</button>
      <button type="button" class="btn btn-link btn-sm" data-cancel-comment-flag>Cancelar</button>
    </div>`;
  footer.append(box);
  box.querySelector('input')?.focus();
  box.querySelector('[data-cancel-comment-flag]')?.addEventListener('click', () => box.remove());
  box.querySelector('[data-send-comment-flag]')?.addEventListener('click', () => {
    const reason = box.querySelector('input:checked')?.value;
    const error = box.querySelector('.field-error');
    if (!reason) {
      if (error) { error.textContent = 'Elegí un motivo.'; error.hidden = false; }
      return;
    }
    submitCommentFlag(reportId, commentId, reason, box);
  });
}

async function submitCommentFlag(reportId, commentId, reason, box) {
  const submit = box.querySelector('[data-send-comment-flag]');
  if (state.commentFlags[commentId]) {
    showToast('Ya avisaste sobre este comentario.');
    box.remove();
    return;
  }

  if (state.shared) {
    setButtonBusy(submit, true, 'Enviando…');
    try {
      const result = await flagSharedComment(commentId, state.userId, reason);
      state.commentFlags = { ...state.commentFlags, [commentId]: { reason, at: new Date().toISOString() } };
      saveFlags('comment', state.commentFlags);
      if (result?.removed || result?.hidden) {
        state.comments = {
          ...state.comments,
          [reportId]: commentsFor(reportId).filter((comment) => comment.id !== commentId)
        };
        showToast('Gracias. El comentario recibió más de 3 avisos y se ocultó.');
      } else {
        showToast('Gracias. Tu aviso quedó registrado.');
      }
      const report = state.reports.find((item) => item.id === reportId);
      if (report) refreshDetail(report);
    } catch (error) {
      setButtonBusy(submit, false);
      const err = box.querySelector('.field-error');
      if (err) { err.textContent = error?.message || 'No pudimos enviar el aviso.'; err.hidden = false; }
    }
    return;
  }

  // Demo local: no hay otras personas para sumar avisos; se oculta para este usuario.
  const flags = { ...state.commentFlags, [commentId]: { reason, at: new Date().toISOString() } };
  state.commentFlags = flags;
  saveFlags('comment', flags);
  state.comments = {
    ...state.comments,
    [reportId]: commentsFor(reportId).filter((comment) => comment.id !== commentId)
  };
  saveComments(state.comments);
  const report = state.reports.find((item) => item.id === reportId);
  if (report) refreshDetail(report);
  showToast('Gracias. El comentario se ocultó en este dispositivo.');
}

async function deleteOwnReport(reportId) {
  const report = state.reports.find((item) => item.id === reportId);
  if (!report || !isMyReport(report)) return;

  const button = document.getElementById('btn-confirm-delete');
  const error = document.getElementById('delete-report-error');
  setButtonBusy(button, true, 'Borrando?');
  if (error) { error.hidden = true; error.textContent = ''; }

  try {
    if (SHARED) {
      await deleteSharedReport(reportId, state.userId);
    } else {
      deleteReport(reportId);
    }

    state.reports = state.reports.filter((item) => item.id !== reportId);
    delete state.votes[reportId];
    delete state.comments[reportId];
    delete state.reportFlags[reportId];
    if (!SHARED) saveVotes(state.votes);
    if (!SHARED) saveComments(state.comments);
    mapController?.clearSearchLocation();
    render();
    sheet.close();
    showMapNotice({
      text: 'Tu reporte fue borrado.',
      primaryLabel: 'Entendido',
      onPrimary: hideMapNotice,
      variant: 'info'
    });
    announce('Tu reporte fue borrado.');
  } catch (err) {
    if (error) {
      error.textContent =
        SHARED && String(err?.message || '').includes('configuraci?n')
          ? 'No se pudo borrar. Revis? tu conexi?n e intent? de nuevo.'
          : 'No se pudo borrar el reporte. Intent? de nuevo.';
      error.hidden = false;
      error.focus();
    }
    setButtonBusy(button, false);
  }
}

async function submitReportFlag(reportId) {
  const box = els.sheetBody.querySelector('#report-flag-box');
  const submit = box?.querySelector('#btn-submit-report-flag');
  const reason = box?.querySelector('input[name="report-flag-reason"]:checked')?.value;
  const error = box?.querySelector('#report-flag-error');
  if (!reason) {
    if (error) { error.textContent = 'Elegí un motivo.'; error.hidden = false; }
    return;
  }
  if (state.reportFlags[reportId]) {
    showToast('Ya avisaste sobre este reporte.');
    return;
  }

  if (state.shared) {
    setButtonBusy(submit, true, 'Enviando…');
    try {
      const result = await flagSharedReport(reportId, state.userId, reason);
      state.reportFlags = { ...state.reportFlags, [reportId]: { reason, at: new Date().toISOString() } };
      saveFlags('report', state.reportFlags);
      if (result?.hidden) {
        state.reports = state.reports.filter((item) => item.id !== reportId);
        render();
        sheet.close();
        showToast('Gracias. El reporte recibió más de 3 avisos y se ocultó del mapa.');
        announce('Reporte ocultado por avisos de la comunidad.');
        return;
      }
      showToast('Gracias. Tu aviso quedó registrado.');
      const report = state.reports.find((item) => item.id === reportId);
      if (report) refreshDetail(report);
    } catch (err) {
      setButtonBusy(submit, false);
      if (error) { error.textContent = err?.message || 'No pudimos enviar el aviso.'; error.hidden = false; }
    }
    return;
  }

  const flags = { ...state.reportFlags, [reportId]: { reason, at: new Date().toISOString() } };
  state.reportFlags = flags;
  saveFlags('report', flags);
  state.reports = state.reports.filter((item) => item.id !== reportId);
  saveReports(state.reports);
  render();
  sheet.close();
  showToast('Gracias. El reporte se ocultó en este dispositivo.');
}

function handleVote(reportId, type) {
  const report = state.reports.find((item) => item.id === reportId);
  if (!report) return;

  if (isMyReport(report)) {
    showToast(
      'Este reporte lo creaste vos. Las confirmaciones las hacen otras personas de la comunidad.',
      'info'
    );
    return;
  }

  if (state.votes[reportId]) {
    showToast('Ya colaboraste con este reporte. Gracias.');
    return;
  }

  if (state.shared) {
    sendSharedVote(reportId, type, report);
    return;
  }

  const now = new Date().toISOString();
  const updated = { ...report, lastActivityAt: now };
  let message = '';

  if (type === 'confirmar') {
    updated.confirms = (Number(updated.confirms) || 0) + 1;
    if (
      ['pendiente', 'desactualizado', 'actualizado'].includes(updated.status) &&
      updated.confirms >= 2
    ) {
      updated.status = 'confirmado';
      message = 'Gracias. El reporte ahora figura como confirmado por la comunidad.';
    } else {
      message = 'Gracias. Tu confirmación quedó registrada.';
    }
  } else if (type === 'solucionado') {
    updated.status = 'solucionado';
    message = 'Marcamos el reporte como solucionado.';
  } else if (type === 'actualizado') {
    updated.status = 'actualizado';
    message = 'Gracias. Marcamos la información como actualizada.';
  } else {
    return;
  }

  const nextReports = state.reports.map((item) => (item.id === reportId ? updated : item));
  const result = saveReports(nextReports);
  if (!result.ok) {
    showToast(result.error || 'No pudimos guardar tu respuesta.', 'error');
    return;
  }

  const nextVotes = {
    ...state.votes,
    [reportId]: { type, at: now, userId: state.userId }
  };
  saveVotes(nextVotes);
  state.votes = nextVotes;
  state.reports = nextReports;

  refreshDetail(updated);
  sheet.focus();
  render();
  showToast(message);
  announce(message);
}

async function sendSharedVote(reportId, type, previousReport) {
  const button = els.sheetBody.querySelector(`[data-vote="${type}"]`);
  setButtonBusy(button, true, 'Enviando…');

  try {
    const saved = await castSharedVote(reportId, state.userId, type);
    const now = new Date().toISOString();
    const nextVotes = {
      ...state.votes,
      [reportId]: { type, at: now, userId: state.userId }
    };

    state.sharedOnline = true;
    state.votes = nextVotes;
    state.reports = state.reports.map((item) => (item.id === reportId ? saved : item));

    const message = sharedVoteMessage(saved, previousReport, type);
    updateSyncStatus();
    refreshDetail(saved);
    sheet.focus();
    render();
    showToast(message);
    announce(message);
  } catch (error) {
    setButtonBusy(button, false);
    showToast(
      error?.message || 'No pudimos enviar tu respuesta. Revisá tu conexión a internet.',
      'error'
    );
  }
}

function sharedVoteMessage(saved, previousReport, type) {
  if (type === 'confirmar') {
    if (saved.status === 'confirmado' && previousReport.status !== 'confirmado') {
      return 'Gracias. El reporte ahora figura como confirmado por la comunidad.';
    }
    return 'Gracias. Tu confirmación quedó registrada.';
  }
  if (type === 'solucionado') return 'Marcamos el reporte como solucionado.';
  return 'Gracias. Marcamos la información como actualizada.';
}

init();
