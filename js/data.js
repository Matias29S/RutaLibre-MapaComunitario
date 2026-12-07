/**
 * Datos base de Ruta Libre: categorías, estados, perfiles y reportes de ejemplo.
 * Este archivo no toca el DOM ni el almacenamiento.
 */

export const CATEGORIES = [
  {
    id: 'vereda-rota',
    label: 'Vereda rota o deteriorada',
    shortLabel: 'Vereda rota',
    icon: '🧱',
    severity: 'red',
    description: 'Baldosas flojas, pozos o desniveles en la vereda.'
  },
  {
    id: 'sin-rampa',
    label: 'Ausencia de rampa',
    shortLabel: 'Sin rampa',
    icon: '♿',
    severity: 'red',
    description: 'No hay rampa para subir o bajar de la vereda.'
  },
  {
    id: 'rampa-bloqueada',
    label: 'Rampa bloqueada',
    shortLabel: 'Rampa bloqueada',
    icon: '🚫',
    severity: 'red',
    description: 'Un vehículo, contenedor u objeto impide usar la rampa.'
  },
  {
    id: 'rampa-deteriorada',
    label: 'Rampa deteriorada',
    shortLabel: 'Rampa deteriorada',
    icon: '⚠️',
    severity: 'yellow',
    description: 'La rampa existe pero está rota o tiene un desnivel riesgoso.'
  },
  {
    id: 'ascensor',
    label: 'Ascensor fuera de servicio',
    shortLabel: 'Ascensor roto',
    icon: '🛗',
    severity: 'red',
    description: 'El ascensor no funciona o no está disponible.'
  },
  {
    id: 'escaleras',
    label: 'Escaleras sin acceso alternativo',
    shortLabel: 'Solo escaleras',
    icon: '🪜',
    severity: 'red',
    description: 'El único acceso es por escaleras, sin rampa ni ascensor.'
  },
  {
    id: 'obstaculos',
    label: 'Obstáculos en la vía pública',
    shortLabel: 'Obstáculos',
    icon: '🚧',
    severity: 'red',
    description: 'Obras, puestos, bicicletas u objetos que interrumpen el paso.'
  },
  {
    id: 'cruce',
    label: 'Cruce peatonal inaccesible',
    shortLabel: 'Cruce inaccesible',
    icon: '🚶',
    severity: 'red',
    description: 'El cruce no tiene rampa, señalización o tiempo suficiente.'
  },
  {
    id: 'superficie',
    label: 'Calle o superficie irregular',
    shortLabel: 'Superficie irregular',
    icon: '〰️',
    severity: 'yellow',
    description: 'Adoquines sueltos, pozos o suelo desparejo.'
  },
  {
    id: 'otro',
    label: 'Otro problema',
    shortLabel: 'Otro problema',
    icon: '❗',
    severity: 'yellow',
    description: 'Otra situación que dificulta el desplazamiento.'
  }
];

export const CATEGORY_BY_ID = Object.fromEntries(CATEGORIES.map((category) => [category.id, category]));

export const STATUSES = {
  pendiente: {
    id: 'pendiente',
    label: 'Pendiente de verificación',
    shortLabel: 'Pendiente',
    icon: '⏳',
    tone: 'gray',
    description: 'Todavía no fue confirmado por la comunidad.'
  },
  confirmado: {
    id: 'confirmado',
    label: 'Confirmado por la comunidad',
    shortLabel: 'Confirmado',
    icon: '👥',
    tone: 'teal',
    description: 'Varias personas confirmaron que la situación sigue igual.'
  },
  actualizado: {
    id: 'actualizado',
    label: 'Información actualizada',
    shortLabel: 'Actualizado',
    icon: '🔄',
    tone: 'amber',
    description: 'La comunidad informó que la situación cambió.'
  },
  solucionado: {
    id: 'solucionado',
    label: 'Solucionado',
    shortLabel: 'Solucionado',
    icon: '✅',
    tone: 'green',
    description: 'La comunidad indica que la barrera ya no está.'
  },
  desactualizado: {
    id: 'desactualizado',
    label: 'Información desactualizada',
    shortLabel: 'Desactualizado',
    icon: '🕓',
    tone: 'gray',
    description: 'Pasó mucho tiempo sin nuevas confirmaciones.'
  }
};

export const STATUS_LIST = Object.values(STATUSES);

export const SEVERITY = {
  red: { label: 'Obstáculo importante', tone: 'red' },
  yellow: { label: 'Dificultad parcial', tone: 'amber' }
};

export const AGE_RANGES = [
  { id: 'menos-18', label: 'Menos de 18' },
  { id: '18-29', label: '18 a 29' },
  { id: '30-44', label: '30 a 44' },
  { id: '45-59', label: '45 a 59' },
  { id: '60-74', label: '60 a 74' },
  { id: '75-mas', label: '75 o más' },
  { id: 'prefiero-no', label: 'Prefiero no decir' }
];

export const MOBILITY_OPTIONS = [
  { id: 'sin', label: 'Sin discapacidad o dificultad de movilidad' },
  { id: 'motriz', label: 'Discapacidad motriz' },
  { id: 'movilidad-reducida', label: 'Movilidad reducida' },
  { id: 'silla-ruedas', label: 'Uso de silla de ruedas' },
  { id: 'dificultad-caminar', label: 'Dificultades para caminar' },
  { id: 'baston', label: 'Uso de bastón o andador' },
  { id: 'otra', label: 'Otra condición relacionada con la movilidad' },
  { id: 'prefiero-no', label: 'Prefiero no responder' }
];

/**
 * Categorías que se muestran primero según la condición de movilidad.
 * No ocultan el resto: solo ordenan y arman el filtro inicial.
 */
const PRIORITY_BY_MOBILITY = {
  motriz: ['sin-rampa', 'rampa-bloqueada', 'rampa-deteriorada', 'vereda-rota', 'ascensor', 'superficie', 'cruce'],
  'movilidad-reducida': ['vereda-rota', 'obstaculos', 'rampa-bloqueada', 'rampa-deteriorada', 'ascensor', 'escaleras', 'superficie'],
  'silla-ruedas': ['sin-rampa', 'rampa-bloqueada', 'rampa-deteriorada', 'vereda-rota', 'ascensor', 'superficie', 'cruce'],
  'dificultad-caminar': ['vereda-rota', 'obstaculos', 'escaleras', 'superficie', 'cruce', 'rampa-deteriorada'],
  baston: ['vereda-rota', 'obstaculos', 'superficie', 'escaleras', 'rampa-deteriorada'],
  otra: ['sin-rampa', 'vereda-rota', 'obstaculos', 'rampa-bloqueada', 'superficie']
};

export function priorityCategoriesFor(mobilityId) {
  return PRIORITY_BY_MOBILITY[mobilityId] ? [...PRIORITY_BY_MOBILITY[mobilityId]] : [];
}

export function categoryOf(report) {
  return CATEGORY_BY_ID[report.categoryId] || CATEGORIES[CATEGORIES.length - 1];
}

export function statusOf(report) {
  return STATUSES[report.status] || STATUSES.pendiente;
}

/**
 * Color del marcador según estado y gravedad:
 * verde = solucionado, gris = pendiente/desactualizado, ámbar = dificultad
 * parcial o información nueva, rojo = obstáculo importante confirmado.
 */
export function markerTone(report) {
  if (report.status === 'solucionado') return 'green';
  if (report.status === 'pendiente' || report.status === 'desactualizado') return 'gray';
  if (report.status === 'actualizado') return 'amber';
  return categoryOf(report).severity === 'yellow' ? 'amber' : 'red';
}

export function isRecommended(categoryId, mobilityId) {
  return priorityCategoriesFor(mobilityId).includes(categoryId);
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Reportes de ejemplo situados alrededor del Congreso de la Nación (CABA).
 * Las fechas se calculan al primer inicio para que el mapa se vea actualizado.
 */
export function createSeedReports(now = Date.now()) {
  const seed = [
    ['seed-1', 'vereda-rota', -34.6089, -58.3842, 5, 'confirmado', 6,
      'Las baldosas están levantadas frente a la parada del colectivo. La silla pasa con mucha dificultad.'],
    ['seed-2', 'rampa-bloqueada', -34.6073, -58.3812, 2, 'confirmado', 4,
      'Un auto quedó estacionado sobre la rampa de la esquina. No se puede bajar con silla de ruedas.'],
    ['seed-3', 'rampa-deteriorada', -34.6106, -58.3868, 9, 'pendiente', 1,
      'La rampa tiene un pozo en la unión con la vereda. Conviene pasar despacio.'],
    ['seed-4', 'ascensor', -34.6058, -58.3790, 1, 'confirmado', 3,
      'El ascensor de la estación está fuera de servicio desde ayer. No hay aviso en la entrada.'],
    ['seed-5', 'escaleras', -34.6121, -58.3831, 14, 'pendiente', 1,
      'Para entrar al centro cultural solo hay escaleras. No encontré una entrada alternativa.'],
    ['seed-6', 'obstaculos', -34.6097, -58.3769, 4, 'actualizado', 2,
      'Un puesto de diarios ocupa casi toda la vereda. Queda un paso muy angosto al costado.'],
    ['seed-7', 'cruce', -34.6064, -58.3877, 8, 'confirmado', 5,
      'El semáforo no tiene rampa y el tiempo de cruce es muy corto para una persona mayor.'],
    ['seed-8', 'superficie', -34.6133, -58.3760, 11, 'pendiente', 1,
      'Hay adoquines sueltos y un pozo en la calle. El carro de compras se traba.'],
    ['seed-9', 'vereda-rota', -34.6045, -58.3844, 70, 'desactualizado', 2,
      'Las raíces de un árbol levantaron varias baldosas. Hace tiempo que nadie confirma si sigue igual.'],
    ['seed-10', 'rampa-bloqueada', -34.6114, -58.3898, 40, 'solucionado', 3,
      'Un contenedor bloqueaba la rampa. Ya lo retiraron y ahora se puede pasar.'],
    ['seed-11', 'sin-rampa', -34.6002, -58.3788, 6, 'confirmado', 4,
      'El acceso a la plaza tiene un escalón alto. No hay rampa ni acceso alternativo.'],
    ['seed-12', 'otro', -34.6150, -58.3820, 3, 'pendiente', 1,
      'Hay una obra en la vereda sin vallado ni señalización. Se camina por la calle.'],
    ['seed-13', 'rampa-deteriorada', -34.6027, -58.3869, 21, 'confirmado', 3,
      'La rampa está partida en el borde. Con bastón es fácil tropezar.'],
    ['seed-14', 'vereda-rota', -34.6172, -58.3880, 30, 'solucionado', 2,
      'La vereda estaba rota en toda la cuadra. El municipio la reparó la semana pasada.']
  ];

  return seed.map(([id, categoryId, lat, lng, daysAgo, status, confirms, comment]) => {
    const createdAt = new Date(now - daysAgo * DAY).toISOString();
    return {
      id,
      categoryId,
      lat,
      lng,
      status,
      confirms,
      comment,
      photo: null,
      createdAt,
      lastActivityAt: createdAt,
      source: 'demo'
    };
  });
}

export const DEFAULT_MAP_VIEW = {
  center: [-34.6085, -58.3825],
  zoom: 15
};
