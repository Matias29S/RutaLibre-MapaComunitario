/**
 * Acceso a la base de datos compartida de Supabase mediante su API REST.
 * No usa SDK: solo fetch, para mantener el proyecto liviano.
 */

import { CATEGORY_BY_ID, STATUSES } from './data.js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config.js';

// Acepta tanto la URL base (https://xxx.supabase.co) como la que muestra
// Supabase con /rest/v1 al final, para que nadie se equivoque al copiarla.
const API = SUPABASE_URL.trim()
  .replace(/\/+$/, '')
  .replace(/\/rest\/v1$/i, '');
const REPORTS_URL = `${API}/rest/v1/reports`;
const VOTES_URL = `${API}/rest/v1/votes`;
const COMMENTS_URL = `${API}/rest/v1/comments`;
const VOTE_RPC_URL = `${API}/rest/v1/rpc/cast_vote`;
const FLAG_COMMENT_RPC_URL = `${API}/rest/v1/rpc/flag_comment`;
const FLAG_REPORT_RPC_URL = `${API}/rest/v1/rpc/flag_report`;
const DELETE_REPORT_RPC_URL = `${API}/rest/v1/rpc/delete_own_report`;

const MAX_PHOTO_LENGTH = 700000;
const LEGACY_JWT_KEY = SUPABASE_ANON_KEY.startsWith('eyJ');

function requestHeaders(extra = {}) {
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    'Content-Type': 'application/json',
    ...extra
  };

  // Las claves nuevas (sb_publishable_...) no son JWT y deben ir solo en
  // "apikey". Las claves antiguas "anon" (eyJ...) también usan Authorization.
  if (LEGACY_JWT_KEY) {
    headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  }

  return headers;
}

async function request(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers: requestHeaders(options.headers)
    });
  } catch {
    throw new Error('No pudimos conectar con los reportes compartidos. Revisá tu conexión a internet.');
  }

  if (!response.ok) {
    let detail = '';
    try {
      const body = await response.json();
      detail = body?.message || body?.hint || body?.details || '';
    } catch {
      // La respuesta de error no era JSON.
    }

    if (response.status === 401 || response.status === 403) {
      throw new Error('La base de datos no permite esta acción. Revisá la configuración de Supabase.');
    }
    throw new Error(detail || `El servidor respondió con un error (${response.status}).`);
  }

  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

export async function fetchReports() {
  const rows = await request(`${REPORTS_URL}?select=*&hidden=eq.false&order=created_at.desc&limit=500`);
  if (!Array.isArray(rows)) return [];
  return rows.map(rowToReport).filter(Boolean);
}

export async function fetchUserVotes(userId) {
  const rows = await request(
    `${VOTES_URL}?select=report_id,type,created_at&user_id=eq.${encodeURIComponent(userId)}`
  );
  const votes = {};
  if (Array.isArray(rows)) {
    rows.forEach((row) => {
      if (!row?.report_id) return;
      votes[row.report_id] = {
        type: row.type,
        at: row.created_at,
        userId
      };
    });
  }
  return votes;
}

export async function createSharedReport(report) {
  const rows = await request(`${REPORTS_URL}?select=*`, {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(reportToRow(report))
  });
  const row = Array.isArray(rows) ? rows[0] : rows;
  const saved = rowToReport(row);
  if (!saved) throw new Error('El servidor no devolvió el reporte guardado.');
  return saved;
}

export async function fetchComments() {
  const rows = await request(
    `${COMMENTS_URL}?select=id,report_id,author_id,body,created_at&hidden=eq.false&order=created_at.asc&limit=1000`
  );
  const grouped = {};
  if (Array.isArray(rows)) {
    rows.forEach((row) => {
      const comment = rowToComment(row);
      if (!comment) return;
      (grouped[comment.reportId] ||= []).push(comment);
    });
  }
  return grouped;
}

export async function createSharedComment({ id, reportId, authorId, body }) {
  const rows = await request(`${COMMENTS_URL}?select=*`, {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      id,
      report_id: reportId,
      author_id: authorId,
      body: String(body || '').slice(0, 280)
    })
  });
  const row = Array.isArray(rows) ? rows[0] : rows;
  const saved = rowToComment(row);
  if (!saved) throw new Error('El servidor no devolvió el comentario guardado.');
  return saved;
}

export async function castSharedVote(reportId, userId, type) {
  const data = await request(VOTE_RPC_URL, {
    method: 'POST',
    body: JSON.stringify({
      p_report_id: reportId,
      p_user_id: userId,
      p_type: type
    })
  });
  const row = Array.isArray(data) ? data[0] : data;
  const saved = rowToReport(row);
  if (!saved) throw new Error('El servidor no devolvió el reporte actualizado.');
  return saved;
}

export async function flagSharedComment(commentId, userId, reason) {
  return request(FLAG_COMMENT_RPC_URL, {
    method: 'POST',
    body: JSON.stringify({
      p_comment_id: commentId,
      p_user_id: userId,
      p_reason: reason
    })
  });
}

export async function flagSharedReport(reportId, userId, reason) {
  return request(FLAG_REPORT_RPC_URL, {
    method: 'POST',
    body: JSON.stringify({
      p_report_id: reportId,
      p_user_id: userId,
      p_reason: reason
    })
  });
}

export async function deleteSharedReport(reportId, userId) {
  return request(DELETE_REPORT_RPC_URL, {
    method: 'POST',
    body: JSON.stringify({ p_report_id: reportId, p_user_id: userId })
  });
}

function rowToReport(row) {
  if (!row || typeof row !== 'object') return null;

  const lat = Number(row.lat);
  const lng = Number(row.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (typeof row.id !== 'string' || !row.id) return null;

  const createdAt = normalizeDate(row.created_at);
  if (!createdAt) return null;

  return {
    id: row.id,
    categoryId: CATEGORY_BY_ID[row.category_id] ? row.category_id : 'otro',
    lat,
    lng,
    status: STATUSES[row.status] ? row.status : 'pendiente',
    confirms: Math.max(0, Number(row.confirms) || 0),
    comment: typeof row.comment === 'string' ? row.comment.slice(0, 280) : '',
    photo:
      typeof row.photo === 'string' && row.photo.startsWith('data:image/') ? row.photo : null,
    createdAt,
    lastActivityAt: normalizeDate(row.last_activity_at) || createdAt,
    createdBy: typeof row.created_by === 'string' ? row.created_by : '',
    source: row.source === 'demo' ? 'demo' : 'user',
    hidden: Boolean(row.hidden)
  };
}

function rowToComment(row) {
  if (!row || typeof row !== 'object') return null;
  if (typeof row.id !== 'string' || !row.id) return null;
  if (typeof row.report_id !== 'string' || !row.report_id) return null;

  const body = typeof row.body === 'string' ? row.body.trim() : '';
  if (!body) return null;

  const createdAt = normalizeDate(row.created_at);
  if (!createdAt) return null;

  return {
    id: row.id,
    reportId: row.report_id,
    authorId: typeof row.author_id === 'string' ? row.author_id : '',
    body: body.slice(0, 280),
    createdAt,
    hidden: Boolean(row.hidden)
  };
}

function reportToRow(report) {
  if (report.photo && report.photo.length > MAX_PHOTO_LENGTH) {
    throw new Error('La foto es demasiado grande para compartirla. Probá con otra imagen.');
  }

  // El estado, las confirmaciones, las fechas y el origen los define el
  // servidor. Así nadie puede publicar un reporte ya "confirmado".
  return {
    id: report.id,
    category_id: report.categoryId,
    lat: report.lat,
    lng: report.lng,
    comment: String(report.comment || '').slice(0, 280),
    photo: report.photo || null,
    created_by: String(report.createdBy || '').slice(0, 80)
  };
}

function normalizeDate(value) {
  if (typeof value !== 'string') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
