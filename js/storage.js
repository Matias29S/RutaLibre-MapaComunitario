/** Persistencia local. La app funciona sin cuenta y sin servidor. */

import { CATEGORY_BY_ID, STATUSES } from './data.js';
import { uid } from './utils.js';

const PREFIX = 'rutalibre.v1';
const KEYS = {
  profile: `${PREFIX}.profile`,
  reports: `${PREFIX}.reports`,
  user: `${PREFIX}.user`,
  votes: `${PREFIX}.votes`,
  comments: `${PREFIX}.comments`,
  commentFlags: `${PREFIX}.commentFlags`,
  reportFlags: `${PREFIX}.reportFlags`
};

export function getUserId() {
  try {
    const existing = localStorage.getItem(KEYS.user);
    if (existing) return existing;
    const id = uid('user');
    localStorage.setItem(KEYS.user, id);
    return id;
  } catch {
    return 'local-user';
  }
}

export function loadProfile() {
  try {
    const raw = localStorage.getItem(KEYS.profile);
    if (!raw) return null;
    const profile = JSON.parse(raw);
    if (!profile || typeof profile !== 'object') return null;
    return {
      ageRange: typeof profile.ageRange === 'string' ? profile.ageRange : 'prefiero-no',
      mobility: typeof profile.mobility === 'string' ? profile.mobility : 'prefiero-no',
      skipped: Boolean(profile.skipped),
      completedAt: profile.completedAt || null
    };
  } catch {
    return null;
  }
}

export function saveProfile(profile) {
  try {
    localStorage.setItem(KEYS.profile, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}

export function loadReports() {
  try {
    const raw = localStorage.getItem(KEYS.reports);
    if (raw) {
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : parsed?.reports;
      if (Array.isArray(list)) {
        return list.map(normalizeReport).filter((report) => report && !report.hidden);
      }
    }
  } catch {
    // Si el contenido est? da?ado, empezamos vac?o.
  }

  return [];
}

/**
 * Guarda todos los reportes. Devuelve un resultado para poder avisar
 * si el navegador se quedó sin espacio (por ejemplo, por muchas fotos).
 */
export function deleteReport(reportId) {
  try {
    const raw = localStorage.getItem(KEYS.reports);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : parsed?.reports;
    if (!Array.isArray(list)) return;
    const next = list.filter((item) => item && item.id !== reportId);
    saveReports(next);
  } catch {
    // Si el contenido est? da?ado, no hay nada que borrar.
  }
}

export function saveReports(reports) {
  try {
    localStorage.setItem(KEYS.reports, JSON.stringify({ version: 1, reports }));
    return { ok: true };
  } catch (error) {
    const quotaExceeded = error?.name === 'QuotaExceededError' || error?.code === 22;
    return {
      ok: false,
      error: quotaExceeded
        ? 'No hay espacio suficiente para guardar la foto. Probá con una imagen más pequeña o quitá la foto.'
        : 'No pudimos guardar el reporte en este dispositivo.'
    };
  }
}

export function loadVotes() {
  try {
    const raw = localStorage.getItem(KEYS.votes);
    if (!raw) return {};
    const votes = JSON.parse(raw);
    return votes && typeof votes === 'object' && !Array.isArray(votes) ? votes : {};
  } catch {
    return {};
  }
}

export function saveVotes(votes) {
  try {
    localStorage.setItem(KEYS.votes, JSON.stringify(votes));
    return true;
  } catch {
    return false;
  }
}

export function loadComments() {
  try {
    const raw = localStorage.getItem(KEYS.comments);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    const result = {};
    Object.entries(parsed).forEach(([reportId, list]) => {
      if (!Array.isArray(list)) return;
      const clean = list
        .map(normalizeComment)
        .filter((comment) => comment && !comment.hidden);
      if (clean.length) result[reportId] = clean;
    });
    return result;
  } catch {
    return {};
  }
}

export function saveComments(comments) {
  try {
    localStorage.setItem(KEYS.comments, JSON.stringify(comments));
    return { ok: true };
  } catch (error) {
    const quotaExceeded = error?.name === 'QuotaExceededError' || error?.code === 22;
    return {
      ok: false,
      error: quotaExceeded
        ? 'No hay espacio suficiente en este dispositivo. Probá cerrando algunos reportes con foto.'
        : 'No pudimos guardar tu comentario en este dispositivo.'
    };
  }
}

export function loadFlags(key) {
  const storageKey = key === 'report' ? KEYS.reportFlags : KEYS.commentFlags;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveFlags(key, flags) {
  const storageKey = key === 'report' ? KEYS.reportFlags : KEYS.commentFlags;
  try {
    localStorage.setItem(storageKey, JSON.stringify(flags));
    return true;
  } catch {
    return false;
  }
}

export function resetLocalData() {
  Object.values(KEYS).forEach((key) => {
    try {
      localStorage.removeItem(key);
    } catch {
      // Sin acceso al almacenamiento no hay nada para borrar.
    }
  });
}

function normalizeReport(report) {
  if (!report || typeof report !== 'object') return null;
  const lat = Number(report.lat);
  const lng = Number(report.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const categoryId = CATEGORY_BY_ID[report.categoryId] ? report.categoryId : 'otro';
  const status = STATUSES[report.status] ? report.status : 'pendiente';
  const createdAt = isValidDate(report.createdAt) ? report.createdAt : new Date().toISOString();
  const lastActivityAt = isValidDate(report.lastActivityAt) ? report.lastActivityAt : createdAt;

  return {
    id: typeof report.id === 'string' && report.id ? report.id : uid('rep'),
    categoryId,
    lat,
    lng,
    status,
    confirms: Math.max(0, Number(report.confirms) || 0),
    comment: typeof report.comment === 'string' ? report.comment.slice(0, 280) : '',
    photo: typeof report.photo === 'string' && report.photo.startsWith('data:image/') ? report.photo : null,
    createdAt,
    lastActivityAt,
    createdBy: typeof report.createdBy === 'string' ? report.createdBy : '',
    source: report.source === 'demo' ? 'demo' : 'user',
    hidden: Boolean(report.hidden)
  };
}

function normalizeComment(comment) {
  if (!comment || typeof comment !== 'object') return null;
  const body = typeof comment.body === 'string' ? comment.body.trim() : '';
  if (!body) return null;
  const createdAt = isValidDate(comment.createdAt) ? comment.createdAt : new Date().toISOString();

  return {
    id: typeof comment.id === 'string' && comment.id ? comment.id : uid('c'),
    reportId: typeof comment.reportId === 'string' ? comment.reportId : '',
    authorId: typeof comment.authorId === 'string' ? comment.authorId : '',
    body: body.slice(0, 280),
    createdAt,
    hidden: Boolean(comment.hidden)
  };
}

function isValidDate(value) {
  return typeof value === 'string' && !Number.isNaN(new Date(value).getTime());
}
