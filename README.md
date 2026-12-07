# Ruta Libre

Mapa colaborativo de accesibilidad urbana para consultar y reportar barreras en la vía pública.

La aplicación está pensada para personas mayores y personas con discapacidad motriz o movilidad reducida: interfaz simple, botones grandes, textos legibles y pocos pasos para hacer cada cosa.

## Qué incluye esta primera versión

- Pantalla inicial para configurar edad y condición de movilidad (ambas opcionales).
- Mapa interactivo con reportes geolocalizados y estados por color, icono y etiqueta.
- Centrado automático en la ubicación actual al abrir la app, con opción de volver a ubicarse.
- Aviso claro si el navegador bloquea la ubicación y alternativa para marcar el lugar en el mapa.
- Filtros por tipo de problema y estado, con priorización según el perfil.
- Acceso a “todos los reportes” en cualquier momento, sin ocultarlos de forma permanente.
- Registro de un problema con ubicación, categoría, comentario y foto opcional.
- Ubicación actual del dispositivo o selección sobre el mapa (incluye opción “usar el centro”).
- Detalle de cada reporte con fecha, comentario, foto y confirmaciones.
- Verificación comunitaria: sigue igual, está solucionado o la información cambió.
- Vista en lista como alternativa accesible al mapa.
- Preferencia de texto más grande y perfil editable.
- Reportes de ejemplo en la zona del Congreso (CABA) para probar la aplicación.

## Cómo ejecutarla

No hace falta instalar dependencias ni compilar. Leaflet está incluido en `vendor/leaflet/`, así que el mapa funciona sin depender de un CDN. Al usar módulos ES, hay que abrir la aplicación con un servidor local: si se hace doble clic en `index.html`, el navegador bloquea los módulos y la app muestra un aviso con las instrucciones.

Con Python:

```bash
python -m http.server 8000
```

Con Node.js (incluye un servidor sin dependencias):

```bash
node serve.mjs
```

O con `npx`:

```bash
npx serve .
```

Después abrir `http://localhost:4173` (con `serve.mjs`) o el puerto que indique la herramienta.

Para ver el mapa hacen falta conexión a internet y permiso de ubicación. Las imágenes de fondo se piden a OpenStreetMap y, si fallan, se reintenta con el estilo humanitario servido por OpenStreetMap Francia. Si tampoco cargan, la app ofrece la vista en lista para seguir consultando los reportes.

### Publicarla en GitHub Pages

El repositorio incluye el flujo de trabajo `.github/workflows/pages.yml`.

1. Subir el proyecto a la rama `main`.
2. En GitHub, entrar en **Settings → Pages**.
3. En **Source**, elegir **GitHub Actions**.
4. El sitio se publica en `https://matias29s.github.io/RutaLibre-MapaComunitario/`.

## Datos y privacidad

Esta versión es una demostración funcional sin servidor ni cuentas:

- El perfil, los reportes y las confirmaciones se guardan en `localStorage`, solo en el navegador de cada persona.
- En el primer inicio se cargan 14 reportes de ejemplo. Las fotos agregadas se comprimen antes de guardarse.
- La ubicación solo se pide al abrir la app y se usa para centrar el mapa en el dispositivo; no se envía a ningún servidor.
- No hay sincronización real entre dispositivos todavía. Para una versión colaborativa abierta hace falta un backend.
- No se piden diagnósticos ni información médica. La edad y la condición de movilidad solo ordenan los reportes y ajustan la interfaz.

Para volver al estado inicial durante el desarrollo, ejecutar en la consola del navegador:

```js
localStorage.clear();
location.reload();
```

## Accesibilidad

- Objetivos táctiles de al menos 44 px y botones principales de 56 px.
- Contraste alto y estados que no dependen solo del color: siempre hay icono y texto.
- Navegación por teclado, foco visible, trampa de foco en ventanas y cierre con `Escape`.
- Anuncios con regiones `aria-live`, etiquetas accesibles y formularios con errores claros.
- Vista en lista para consultar los reportes sin depender del mapa.
- Respeto por `prefers-reduced-motion`.
- Texto ampliable desde “Mi perfil”.

## Estructura

```
index.html
css/
  base.css          Variables, tipografía y controles
  layout.css        Cabecera, mapa, controles y bienvenida
  components.css    Ventanas, formularios, filtros y detalle
js/
  app.js            Estado y lógica de la aplicación
  data.js           Categorías, estados, perfiles y datos de ejemplo
  map.js            Integración con Leaflet
  storage.js        Persistencia en localStorage
  templates.js      Plantillas HTML
  ui.js             Ventanas, avisos e iconos
  utils.js          Fechas, texto seguro y compresión de imágenes
vendor/
  leaflet/          Leaflet 1.9.4 (CSS, JS, imágenes y licencia)
assets/logo.svg
manifest.webmanifest
```

## Tecnologías

- HTML, CSS y JavaScript sin frameworks.
- [Leaflet](https://leafletjs.com/) 1.9.4, incluido localmente en `vendor/leaflet/`.
- Mosaicos de [OpenStreetMap](https://www.openstreetmap.org/copyright), con el estilo humanitario de [HOT](https://www.hotosm.org/) como respaldo.
- `localStorage` para la persistencia de la demo.

## Próximos pasos sugeridos

1. Backend con cuentas y base de datos (Supabase, Firebase o API propia) para que los reportes sean realmente compartidos.
2. Moderación y límites de publicación para evitar spam.
3. Panel municipal para filtrar zonas, asignar cuadrillas y marcar reparaciones.
4. Fotos alojadas en un servicio de archivos, no dentro de `localStorage`.
5. Geocodificación inversa para mostrar una dirección aproximada.
6. Notificaciones cuando cambia el estado de un reporte propio.
7. Pruebas de usabilidad con personas mayores y personas con movilidad reducida.
