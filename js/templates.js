/** Plantillas HTML puras para las ventanas de la aplicación. */

import {
  AGE_RANGES,
  CATEGORIES,
  CATEGORY_BY_ID,
  MOBILITY_OPTIONS,
  STATUSES,
  categoryOf,
  isRecommended,
  priorityCategoriesFor,
  statusOf
} from './data.js';
import { escapeHTML, formatCoordinates, formatDate, relativeDate } from './utils.js';

export function statusBadge(statusId) {
  const status = STATUSES[statusId] || STATUSES.pendiente;
  return `<span class="badge badge--${status.tone}"><span aria-hidden="true">${status.icon}</span>${status.label}</span>`;
}

export function ageChoicesHTML(selected, name = 'age') {
  return AGE_RANGES.map(
    (range) => `
      <label class="choice-chip">
        <input type="radio" name="${name}" value="${range.id}" ${selected === range.id ? 'checked' : ''}>
        <span>${range.label}</span>
      </label>`
  ).join('');
}

export function mobilityChoicesHTML(selected, name = 'mobility') {
  return MOBILITY_OPTIONS.map(
    (option) => `
      <label class="option-card">
        <input type="radio" name="${name}" value="${option.id}" ${selected === option.id ? 'checked' : ''}>
        <span class="option-card__surface">
          <span class="option-card__radio" aria-hidden="true"></span>
          <span>${option.label}</span>
        </span>
      </label>`
  ).join('');
}

export function priorityPreviewHTML(mobilityId) {
  const priority = priorityCategoriesFor(mobilityId);
  if (!priority.length) {
    return '<p class="hint">Con esta opción no se prioriza ningún tipo de problema en particular.</p>';
  }
  return `
    <p class="hint">Vamos a mostrar primero estos reportes, sin ocultar los demás:</p>
    <ul class="priority-list">
      ${priority
        .map((id) => {
          const category = CATEGORY_BY_ID[id];
          if (!category) return '';
          return `<li><span aria-hidden="true">${category.icon}</span>${escapeHTML(category.shortLabel)}</li>`;
        })
        .join('')}
    </ul>`;
}

export function reportFormHTML(draft) {
  const categories = CATEGORIES.map(
    (category) => `
      <label class="category-tile">
        <input type="radio" name="report-category" value="${category.id}" ${draft.categoryId === category.id ? 'checked' : ''}>
        <span class="category-tile__surface">
          <span class="category-tile__icon" aria-hidden="true">${category.icon}</span>
          <span>${escapeHTML(category.label)}</span>
        </span>
      </label>`
  ).join('');

  return `
    <form id="report-form" class="stack" novalidate>
      <div id="form-error" class="form-error" role="alert" tabindex="-1" hidden></div>

      <div class="field">
        <span class="field-label">Ubicación <span class="required" aria-hidden="true">*</span></span>
        <div id="location-box" class="location-box ${draft.location ? 'is-set' : ''}">
          ${locationBoxHTML(draft.location)}
        </div>
      </div>

      <fieldset class="fieldset">
        <legend>¿Qué encontraste? <span class="required" aria-hidden="true">*</span></legend>
        <p class="hint">Elegí la opción que mejor describa la situación.</p>
        <div id="category-grid" class="category-grid">${categories}</div>
      </fieldset>

      <div class="field">
        <label for="report-comment">Comentario <span class="optional">(opcional)</span></label>
        <textarea id="report-comment" name="comment" maxlength="280" rows="3"
          placeholder="Ej.: La rampa está bloqueada por un auto.">${escapeHTML(draft.comment)}</textarea>
        <p class="hint">Una frase corta alcanza. No incluyas datos personales.</p>
      </div>

      <div class="field">
        <span class="field-label">Foto <span class="optional">(opcional)</span></span>
        <div id="photo-field-content">${photoFieldHTML(draft.photo)}</div>
        <p id="photo-error" class="field-error" role="alert" hidden></p>
      </div>

      <p class="date-note">Fecha del reporte: hoy, ${formatDate(new Date())}.</p>

      <div class="form-actions">
        <button type="submit" class="btn btn-primary btn-lg btn-block" id="btn-submit-report">
          Publicar reporte
        </button>
        <button type="button" class="btn btn-link" id="btn-cancel-report">Cancelar</button>
      </div>

      <p class="privacy-note">El reporte será visible para la comunidad y quedará pendiente de verificación.</p>
    </form>`;
}

export function locationBoxHTML(location) {
  if (location) {
    return `
      <div class="location-set">
        <span class="location-check" aria-hidden="true">✓</span>
        <div>
          <strong>Ubicación marcada</strong>
          <span>${formatCoordinates(location.lat, location.lng)}</span>
        </div>
      </div>
      <div class="location-actions">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-pick-map">Cambiar en el mapa</button>
        <button type="button" class="btn btn-link btn-sm" id="btn-use-location">Usar mi ubicación</button>
      </div>
      <p id="location-feedback" class="field-error" role="alert" hidden></p>`;
  }

  return `
    <p class="location-empty">Elegí dónde está el problema.</p>
    <div class="location-actions">
      <button type="button" class="btn btn-primary" id="btn-use-location">Usar mi ubicación</button>
      <button type="button" class="btn btn-secondary" id="btn-pick-map">Marcar en el mapa</button>
    </div>
    <p id="location-feedback" class="field-error" role="alert" hidden></p>`;
}

export function photoFieldHTML(photo) {
  if (photo) {
    return `
      <div class="photo-preview">
        <img src="${photo}" alt="Foto seleccionada para el reporte">
        <div class="photo-preview__actions">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-change-photo">Cambiar foto</button>
          <button type="button" class="btn btn-link btn-sm" id="btn-remove-photo">Quitar foto</button>
        </div>
      </div>
      <input type="file" id="report-photo" accept="image/*" hidden>`;
  }

  return `
    <button type="button" class="photo-add" id="btn-add-photo">
      <span class="photo-add__icon" aria-hidden="true">${cameraIcon()}</span>
      <span>
        <strong>Agregar una foto</strong>
        <small>Ayuda a que otras personas entiendan el problema.</small>
      </span>
    </button>
    <input type="file" id="report-photo" accept="image/*" hidden>`;
}

export function detailHTML({ report, vote = null, comments = [], userId = '', commentFlags = {}, reportFlagged = false }) {
  const category = categoryOf(report);
  const status = statusOf(report);
  const confirmations = Number(report.confirms) || 0;
  const isMine = Boolean(userId && report.createdBy && report.createdBy === userId);
  const confirmationText =
    confirmations === 0
      ? 'Todavía nadie lo confirmó.'
      : confirmations === 1
        ? '1 persona lo confirmó.'
        : `${confirmations} personas lo confirmaron.`;

  let statusNote = '';
  if (report.status === 'actualizado') {
    statusNote = '<p class="status-note">La comunidad informó que la situación cambió.</p>';
  } else if (report.status === 'desactualizado') {
    statusNote = '<p class="status-note">Hace tiempo que no se recibe una confirmación.</p>';
  }

  let actionBlock = '';
  if (report.status === 'solucionado') {
    actionBlock = `
      <div class="solved-box">
        <strong>Este problema figura como solucionado.</strong>
        <p>Si la barrera volvió a aparecer, podés crear un reporte nuevo o dejar un comentario.</p>
      </div>`;
  } else if (isMine) {
    actionBlock = `
      <div class="mine-box">
        <strong>Este reporte lo hiciste vos.</strong>
        <p>Las confirmaciones las hacen otras personas que lo ven en el mapa. Si la situación cambió, contalo en los comentarios.</p>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-delete-report">Borrar mi reporte</button>
        <div id="delete-report-box" class="delete-box" hidden>
          <p>¿Querés borrar este reporte? Se va a quitar del mapa para todas las personas. Esta acción no se puede deshacer.</p>
          <div class="form-actions">
            <button type="button" class="btn btn-error btn-sm" id="btn-confirm-delete">Sí, borrarlo</button>
            <button type="button" class="btn btn-link btn-sm" id="btn-cancel-delete">Cancelar</button>
          </div>
          <p id="delete-report-error" class="field-error" role="alert" hidden></p>
        </div>
      </div>`;
  } else if (vote) {
    actionBlock = `
      <p class="voted-box">
        <span aria-hidden="true">✓</span>
        Ya colaboraste con este reporte: ${voteLabel(vote.type)}
      </p>`;
  } else {
    actionBlock = `
      <div class="verify">
        <h3>¿La situación sigue igual?</h3>
        <p class="hint">Tu respuesta ayuda a mantener el mapa actualizado.</p>
        <div class="verify-actions">
          <button type="button" class="btn btn-primary" data-vote="confirmar">Sí, sigue igual</button>
          <button type="button" class="btn btn-secondary btn-green" data-vote="solucionado">Ya está solucionado</button>
          <button type="button" class="btn btn-link" data-vote="actualizado">La información cambió</button>
        </div>
      </div>`;
  }

  const reportFlagBlock = isMine
    ? ''
    : `
      <div class="report-actions">
        <button type="button" class="flag-btn" id="btn-flag-report" ${reportFlagged ? 'disabled' : ''}>
          ${reportFlagged ? 'Ya avisaste sobre este reporte' : 'Avisar que este reporte es incorrecto o spam'}
        </button>
      </div>
      <div id="report-flag-box" class="flag-box" hidden>
        <h4>¿Qué pasa con este reporte?</h4>
        <div class="flag-options">
          <label class="flag-option"><input type="radio" name="report-flag-reason" value="incorrecto"> La información no es correcta</label>
          <label class="flag-option"><input type="radio" name="report-flag-reason" value="spam"> Es spam o publicidad</label>
          <label class="flag-option"><input type="radio" name="report-flag-reason" value="duplicado"> Está duplicado o no corresponde</label>
          <label class="flag-option"><input type="radio" name="report-flag-reason" value="otro"> Otro motivo</label>
        </div>
        <p class="hint">Si más de 3 personas lo avisan, el reporte se oculta del mapa.</p>
        <p id="report-flag-error" class="field-error" role="alert" hidden></p>
        <div class="form-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-submit-report-flag">Enviar aviso</button>
          <button type="button" class="btn btn-link btn-sm" id="btn-cancel-report-flag">Cancelar</button>
        </div>
      </div>`;

  return `
    <div class="detail-head">
      <div class="detail-icon" aria-hidden="true">${category.icon}</div>
      <div>
        <h3 class="detail-title">${escapeHTML(category.label)}</h3>
        <p class="detail-meta">${relativeDate(report.createdAt)} · ${formatDate(report.createdAt)}</p>
      </div>
    </div>

    <div class="detail-status">
      ${statusBadge(report.status)}
      ${isMine ? '<span class="badge badge--soft">Tu reporte</span>' : ''}
    </div>
    <p class="detail-confirmations">${escapeHTML(confirmationText)}</p>
    ${statusNote}

    ${
      report.comment
        ? `<blockquote class="detail-comment">“${escapeHTML(report.comment)}”</blockquote>`
        : '<p class="hint">Sin comentario adicional.</p>'
    }

    ${
      report.photo
        ? `<img class="detail-photo" src="${report.photo}" alt="Fotografía del reporte: ${escapeHTML(category.shortLabel)}">`
        : ''
    }

    ${actionBlock}
    ${reportFlagBlock}

    ${commentsSectionHTML(comments, userId, commentFlags)}

    <p class="disclaimer">
      Las confirmaciones y los comentarios son aportes de la comunidad y no representan una certificación técnica oficial.
    </p>

    <div class="sheet-footer">
      <button type="button" class="btn btn-secondary btn-block" data-close-detail>Cerrar</button>
    </div>`;
}

function commentsSectionHTML(comments, userId, commentFlags = {}) {
  const list = Array.isArray(comments) ? comments : [];
  const countLabel = list.length ? ` <span class="comments__count">(${list.length})</span>` : '';
  const items = list
    .map((comment) => {
      const mine = Boolean(userId && comment.authorId === userId);
      const flagged = Boolean(commentFlags[comment.id]);
      const reportControl = mine
        ? ''
        : `<div class="comment__footer">
            <button type="button" class="comment__flag" data-flag-comment="${escapeHTML(comment.id)}" ${flagged ? 'disabled' : ''}>
              ${flagged ? 'Ya avisaste' : 'Reportar comentario'}
            </button>
          </div>`;
      return `
        <li class="comment${flagged ? ' comment--flagged' : ''}">
          <p class="comment__meta">
            <strong>${mine ? 'Vos' : 'Alguien de la comunidad'}</strong> · ${relativeDate(comment.createdAt)}
          </p>
          <p class="comment__body">${escapeHTML(comment.body)}</p>
          ${reportControl}
        </li>`;
    })
    .join('');

  return `
    <section class="comments" aria-labelledby="comments-title">
      <h3 id="comments-title" tabindex="-1">Comentarios de la comunidad${countLabel}</h3>
      ${
        list.length
          ? `<ul class="comment-list">${items}</ul>`
          : '<p class="hint">Todavía no hay comentarios. Podés contar si pasaste por el lugar.</p>'
      }
      <form id="comment-form" class="comment-form">
        <label for="comment-body">Agregar un comentario</label>
        <textarea id="comment-body" name="comment" maxlength="280" rows="2"
          placeholder="Ej.: Pasé hoy y la rampa sigue bloqueada."></textarea>
        <p class="hint">Se publica sin tu nombre. No incluyas datos personales. Los comentarios con más de 3 avisos se ocultan.</p>
        <p id="comment-error" class="field-error" role="alert" hidden></p>
        <button type="submit" class="btn btn-secondary" id="btn-submit-comment">Publicar comentario</button>
      </form>
    </section>`;
}

function voteLabel(type) {
  if (type === 'confirmar') return 'confirmaste que sigue igual.';
  if (type === 'solucionado') return 'marcaste que está solucionado.';
  return 'marcaste que la información cambió.';
}

export function filtersHTML({ filters, totalReports, visibleCount, mobility }) {
  const priority = priorityCategoriesFor(mobility);
  const categoryRows = CATEGORIES.map((category) => {
    const recommended = priority.includes(category.id);
    return `
      <label class="filter-row">
        <input class="checkbox" type="checkbox" name="filter-category" value="${category.id}"
          ${filters.categories.has(category.id) ? 'checked' : ''}>
        <span class="filter-row__icon" aria-hidden="true">${category.icon}</span>
        <span class="filter-row__label">${escapeHTML(category.label)}</span>
        ${recommended ? '<span class="badge badge--soft filter-row__badge">Para vos</span>' : ''}
      </label>`;
  }).join('');

  const statusOptions = [{ id: 'todos', label: 'Todos', icon: '●' }, ...Object.values(STATUSES)];
  const statusChips = statusOptions
    .map(
      (status) => `
        <label class="status-chip">
          <input type="radio" name="filter-status" value="${status.id}" ${filters.status === status.id ? 'checked' : ''}>
          <span><span aria-hidden="true">${status.icon}</span>${status.label}</span>
        </label>`
    )
    .join('');

  return `
    <div class="filter-summary" aria-live="polite">
      <strong id="filter-summary-text">Mostrando ${visibleCount} de ${totalReports} reportes.</strong>
      <p class="hint">Los filtros cambian lo que ves en el mapa. No se borra ningún reporte.</p>
    </div>

    <fieldset class="fieldset">
      <legend>Tipo de problema</legend>
      <div class="quick-links">
        <button type="button" class="btn btn-link btn-sm" data-filter-preset="priority"
          ${priority.length ? '' : 'disabled'}>Solo para mí</button>
        <button type="button" class="btn btn-link btn-sm" data-filter-preset="all">Ver todos los tipos</button>
      </div>
      <div class="filter-list">${categoryRows}</div>
    </fieldset>

    <fieldset class="fieldset">
      <legend>Estado del reporte</legend>
      <div class="status-chips">${statusChips}</div>
    </fieldset>

    ${legendHTML()}

    <div class="sheet-footer sheet-footer--split">
      <button type="button" class="btn btn-secondary" data-reset-filters>Mostrar todos</button>
      <button type="button" class="btn btn-primary" data-close-filters>Listo</button>
    </div>`;
}

export function legendHTML() {
  return `
    <section class="legend" aria-labelledby="legend-title">
      <h3 id="legend-title">Cómo leer los colores</h3>
      <ul>
        <li><span class="legend-dot legend-dot--green" aria-hidden="true"></span><span><strong>Verde:</strong> solucionado o sin barreras.</span></li>
        <li><span class="legend-dot legend-dot--amber" aria-hidden="true"></span><span><strong>Amarillo:</strong> dificultad parcial o información nueva.</span></li>
        <li><span class="legend-dot legend-dot--red" aria-hidden="true"></span><span><strong>Rojo:</strong> obstáculo importante confirmado.</span></li>
        <li><span class="legend-dot legend-dot--gray" aria-hidden="true"></span><span><strong>Gris:</strong> pendiente o sin verificar.</span></li>
      </ul>
      <p class="hint">Cada punto también tiene un icono y su estado se muestra con texto.</p>
    </section>`;
}

export function profileHTML(profile) {
  return `
    <form id="profile-form" class="stack">
      <div class="profile-note">
        <span aria-hidden="true">🔒</span>
        <p>Estos datos quedan guardados solo en este dispositivo. No pedimos diagnósticos ni información médica.</p>
      </div>

      <fieldset class="fieldset">
        <legend>Edad</legend>
        <p class="hint">Es opcional. Podés elegir “Prefiero no decir”.</p>
        <div class="choice-grid">${ageChoicesHTML(profile.ageRange, 'profile-age')}</div>
      </fieldset>

      <fieldset class="fieldset">
        <legend>Discapacidad o condición de movilidad</legend>
        <p class="hint">Es opcional. Podés elegir “Prefiero no responder”.</p>
        <div class="option-list">${mobilityChoicesHTML(profile.mobility, 'profile-mobility')}</div>
      </fieldset>

      <div id="profile-priority-preview" class="priority-preview">
        ${priorityPreviewHTML(profile.mobility)}
      </div>

      <button type="button" class="btn btn-secondary" id="btn-location-toggle">
        Pausar o activar el seguimiento de ubicación
      </button>

      <div class="sheet-footer sheet-footer--split">
        <button type="button" class="btn btn-secondary" data-close-profile>Cancelar</button>
        <button type="submit" class="btn btn-primary">Guardar cambios</button>
      </div>
    </form>`;
}

export function listHTML({ reports, mobility, comments = {}, mine = false }) {
  const priority = priorityCategoriesFor(mobility);
  const tabs = `
    <div class="segmented list-tabs" role="group" aria-label="Qué reportes ver">
      <button type="button" class="segmented__btn" data-list-mode="all" aria-pressed="${!mine}">Todos</button>
      <button type="button" class="segmented__btn" data-list-mode="mine" aria-pressed="${mine}">Mis reportes</button>
    </div>`;

  if (!reports.length) {
    return `
      ${tabs}
      <div class="empty-state">
        <div class="empty-state__icon" aria-hidden="true">🔎</div>
        <h3>${mine ? 'Todavía no creaste reportes' : 'No hay reportes para mostrar'}</h3>
        <p>${mine ? 'Cuando hagas uno, vas a poder abrirlo desde acá.' : 'Probá con otros filtros o creá el primer reporte.'}</p>
        <button type="button" class="btn btn-primary" data-list-mode="all">Ver todos</button>
      </div>`;
  }

  const items = reports
    .map((report) => {
      const category = categoryOf(report);
      const status = statusOf(report);
      const recommended = priority.includes(category.id);
      const commentCount = Array.isArray(comments[report.id]) ? comments[report.id].length : 0;
      return `
        <li>
          <button type="button" class="report-item" data-report-id="${report.id}"
            aria-label="${escapeHTML(category.label)}. ${escapeHTML(status.label)}. ${escapeHTML(relativeDate(report.createdAt))}.${commentCount ? ` ${commentCount} comentario${commentCount === 1 ? '' : 's'}.` : ''} Abrir detalles.">
            <span class="report-item__icon" aria-hidden="true">${category.icon}</span>
            <span class="report-item__body">
              <span class="report-item__top">
                <strong class="report-item__title">${escapeHTML(category.shortLabel)}</strong>
                <span class="badge badge--${status.tone}"><span aria-hidden="true">${status.icon}</span>${escapeHTML(status.shortLabel)}</span>
              </span>
              <span class="report-item__meta">
                ${relativeDate(report.createdAt)}
                ${recommended ? '<span class="badge badge--soft">Para vos</span>' : ''}
                ${commentCount ? `<span class="badge badge--soft">💬 ${commentCount}</span>` : ''}
              </span>
              ${
                report.comment
                  ? `<span class="report-item__comment">${escapeHTML(report.comment)}</span>`
                  : ''
              }
            </span>
          </button>
        </li>`;
    })
    .join('');

  return `
    ${tabs}
    <p class="list-intro">${reports.length} ${reports.length === 1 ? 'reporte visible' : 'reportes visibles'}, ordenados por fecha.</p>
    <ul class="report-list">${items}</ul>
    <div class="sheet-footer">
      <button type="button" class="btn btn-secondary btn-block" data-close-list>Cerrar</button>
    </div>`;
}

function cameraIcon() {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.5"/></svg>';
}
