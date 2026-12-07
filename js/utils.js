/** Utilidades compartidas: texto seguro, fechas, identificadores e imágenes. */

const HTML_ENTITIES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

export function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);
}

export function formatDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(date);
}

export function relativeDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const today = new Date();
  const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((startToday - startDate) / 86400000);

  if (diffDays <= 0) return 'Hoy';
  if (diffDays === 1) return 'Ayer';
  if (diffDays < 7) return `Hace ${diffDays} días`;
  if (diffDays < 30) {
    const weeks = Math.floor(diffDays / 7);
    return weeks === 1 ? 'Hace 1 semana' : `Hace ${weeks} semanas`;
  }
  if (diffDays < 365) {
    const months = Math.floor(diffDays / 30);
    return months === 1 ? 'Hace 1 mes' : `Hace ${months} meses`;
  }
  const years = Math.floor(diffDays / 365);
  return years === 1 ? 'Hace 1 año' : `Hace ${years} años`;
}

export function formatCoordinates(lat, lng) {
  return `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
}

export function uid(prefix = 'id') {
  if (globalThis.crypto?.randomUUID) return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isImageFile(file) {
  return Boolean(file && file.type && file.type.startsWith('image/'));
}

/**
 * Lee una foto, la reduce y la convierte a JPEG para que quepa en localStorage.
 * Devuelve una data URL.
 */
export async function compressImage(file, { maxDimension = 1400, quality = 0.72 } = {}) {
  if (!isImageFile(file)) {
    throw new Error('El archivo elegido no es una imagen.');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('La imagen es muy grande. Elegí una de menos de 20 MB.');
  }

  let source = null;
  let width = 0;
  let height = 0;
  let objectUrl = null;
  let bitmap = null;

  try {
    if ('createImageBitmap' in window) {
      try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        source = bitmap;
        width = bitmap.width;
        height = bitmap.height;
      } catch {
        bitmap = null;
      }
    }

    if (!source) {
      objectUrl = URL.createObjectURL(file);
      source = await loadImage(objectUrl);
      width = source.naturalWidth;
      height = source.naturalHeight;
    }

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, targetWidth, targetHeight);
    context.drawImage(source, 0, 0, targetWidth, targetHeight);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    if (bitmap?.close) bitmap.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No pudimos leer la imagen.'));
    image.src = url;
  });
}
