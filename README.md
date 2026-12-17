# Ruta Libre

Mapa colaborativo de accesibilidad urbana para consultar y reportar barreras en la vía pública.

La aplicación está pensada para personas mayores y personas con discapacidad motriz o movilidad reducida: interfaz simple, botones grandes, textos legibles y pocos pasos para hacer cada cosa.

## Qué incluye esta primera versión

- Pantalla inicial para configurar edad y condición de movilidad (ambas opcionales).
- Mapa interactivo con reportes geolocalizados y estados por color, icono y etiqueta.
- Centrado automático en la ubicación actual y seguimiento en vivo activo desde el primer ingreso, como en una app de mapas.
- Filtro **Mis reportes** para ver solo los reportes creados desde el dispositivo.
- Aviso claro si el navegador bloquea la ubicación y alternativa para marcar el lugar en el mapa.
- Filtros por tipo de problema y estado, con priorización según el perfil.
- Acceso a “todos los reportes” en cualquier momento, sin ocultarlos de forma permanente.
- Registro de un problema con ubicación, categoría, comentario y foto opcional.
- Ubicación actual del dispositivo o selección sobre el mapa (incluye opción “usar el centro”).
- Detalle de cada reporte con fecha, comentario, foto y confirmaciones.
- Verificación comunitaria: sigue igual, está solucionado o la información cambió.
- La persona que creó un reporte no puede confirmarlo por su cuenta: eso lo hacen otras personas que lo ven en el mapa.
- Comentarios abiertos de la comunidad en cada reporte, sin mostrar nombres.
- Búsqueda de calles y lugares con OpenStreetMap para centrar el mapa sin conocer coordenadas.
- Avisos de la comunidad para reportar comentarios ofensivos/spam o reportes incorrectos/duplicados.
- Moderación automática: con más de 3 avisos de personas distintas, el comentario se oculta y el reporte se oculta del mapa.
- Límites anti-spam: espera entre publicaciones y tope diario de reportes y comentarios por dispositivo.
- Reportes compartidos entre dispositivos mediante Supabase, con modo demo local de respaldo.
- Vista en lista como alternativa accesible al mapa.
- Perfil editable con edad y condición de movilidad.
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

### Activar los reportes compartidos (Supabase)

Sin esta configuración la app funciona en **modo demo local**: cada navegador ve sus propios reportes de ejemplo. Para que todas las personas vean los reportes de las demás:

1. Crear un proyecto gratuito en [supabase.com](https://supabase.com).
2. En el proyecto, abrir **SQL Editor**, pegar todo el contenido de [`supabase/setup.sql`](supabase/setup.sql) y ejecutarlo. Eso crea las tablas, las reglas de seguridad, la función para votar, comentarios, avisos de moderación, límites anti-spam y 14 reportes de ejemplo. Se puede ejecutar de nuevo sin borrar datos: actualiza la estructura y las reglas, y no duplica los ejemplos.
3. Copiar la URL del proyecto:
   - En Supabase, ir a **Integrations → Data API**.
   - Copiar la **API URL** (empieza con `https://` y termina en `.supabase.co`).
   - También se puede armar con el identificador del proyecto que aparece en la barra de direcciones: `https://<identificador>.supabase.co`.
4. Copiar la clave pública:
   - Ir a **Settings → API Keys**.
   - Copiar la **Publishable key** (empieza con `sb_publishable_...`).
   - Si el proyecto todavía usa las claves anteriores, copiar la **anon** key (empieza con `eyJ...`).
5. Completar esos dos valores en [`js/config.js`](js/config.js):

   ```js
   export const SUPABASE_URL = 'https://tu-proyecto.supabase.co';
   export const SUPABASE_ANON_KEY = 'sb_publishable_...';
   ```

6. Volver a subir los cambios (`git push`) para que GitHub Pages publique la versión conectada.

La clave pública está pensada para usarse en el navegador y es segura de publicar. **Nunca** uses la clave secreta (`secret` o `service_role`) en `js/config.js` ni en ningún archivo del sitio: esa clave saltea todas las reglas de seguridad.

Para comprobar que funciona, abrir la URL pública en dos dispositivos o navegadores distintos (por ejemplo, una computadora y un celular con datos móviles), crear un reporte en uno y esperar unos segundos: debe aparecer en el otro. El indicador junto al contador de reportes muestra **“Comunidad en línea”** cuando la conexión está activa.

Si Supabase no responde, la app avisa y vuelve automáticamente a la demo local para no quedar inutilizable.

### Controles del mapa

Arriba queda solo la barra de b?squeda. Abajo a la izquierda est?n **Reportes** (con la cantidad visible) y **Filtros**. Al tocar **Reportes** se abre una lista con dos pesta?as: **Todos** y **Mis reportes**; al elegir uno de los tuyos se abre directamente su detalle. El punto azul actualiza tu posici?n en el mapa sin mover la c?mara todo el tiempo. El bot?n redondo pide una posici?n nueva cada vez que lo toc?s, corrige el punto azul y centra el mapa en tu ubicaci?n.

### Ubicación en tiempo real

Al abrir la app con el permiso concedido, el mapa se centra en tu ubicación y queda siguiéndote en vivo. El punto azul se actualiza solo y el botón de ubicación queda marcado en verde. Usa `watchPosition` del navegador: no sube la ubicación a ningún servidor, solo la muestra en el mapa. Si el navegador bloquea el permiso, se explica una sola vez y se puede marcar el lugar a mano.

### Búsqueda de lugares

La barra de búsqueda queda siempre visible arriba, separada de los demás controles. Escribí una calle, un número o un lugar: aparecen sugerencias desde las 3 letras. Tambi?n pod?s apretar `Enter` para buscar, y el botón de la X borra lo escrito. Los resultados vienen de [Nominatim](https://nominatim.org/) (OpenStreetMap) y se muestran como botones grandes: al elegir uno, el mapa se centra ahí y deja una marca simple del color de Ruta Libre. No hace falta iniciar sesión ni compartir la ubicación para usar esta búsqueda.

No se usa el buscador de Google Maps porque sus APIs requieren clave, facturación y condiciones de uso propietarias. Como alternativas futuras se podrían agregar búsqueda por barrio o categoría (“rampas cerca de…”), lugares guardados e indicaciones para llegar al reporte.

### Moderación comunitaria y anti-spam

- En el detalle de un reporte hay un botón para avisar si la información es incorrecta, spam, un duplicado u otro motivo. La persona que creó el reporte no ve ese botón.
- Cada comentario de otra persona tiene **Reportar comentario**, con motivos: spam, ofensivo, falso u otro.
- Cada persona puede avisar una sola vez por comentario o reporte. No podés avisar sobre tu propio comentario ni sobre tu propio reporte.
- Con **más de 3 avisos** de personas distintas: el comentario se elimina y el reporte queda oculto del mapa y de la lista. No es una revisión oficial: es una regla automática de convivencia.
- Para frenar publicaciones masivas, el servidor permite como máximo 1 reporte cada 90 segundos y 8 reportes por día por dispositivo; y 1 comentario cada 20 segundos y 20 comentarios por día por dispositivo. La app muestra un aviso antes de enviar si se intenta demasiado rápido.

### Pin de b?squeda

Al elegir un resultado de b?squeda, el mapa muestra un pin simple del color de Ruta Libre.

### L?mite de distancia para reportar

Para evitar reportes falsos, solo se puede marcar un reporte cerca de la ubicaci?n actual del dispositivo (hasta 1,5 km). Si la ubicaci?n no est? activa, la app pide activarla antes de guardar el reporte.

### Mis reportes

En **Reportes ? Mis reportes** ves solo los reportes creados desde tu dispositivo. Al abrir uno de tus reportes, pod?s **borrarlo**; esa opci?n quita el reporte del mapa para todas las personas y no se puede deshacer. Nadie m?s puede borrar tus reportes.


## Datos y privacidad

Esta versión es una demostración funcional sin cuentas de usuario:

- El perfil se guarda en `localStorage`, solo en el navegador de cada persona.
- Los reportes y las confirmaciones se guardan en Supabase y son visibles para todas las personas que abren la app.
- Las fotos se comprimen antes de enviarse y se guardan como texto dentro de la base de datos, para no necesitar otro servicio. Por eso el tamaño máximo es acotado.
- La ubicación se usa para centrar el mapa, para el seguimiento en vivo (solo local) y para el reporte que la persona decide publicar. No se envía en segundo plano.
- No se piden diagnósticos ni información médica. La edad y la condición de movilidad solo ordenan los reportes y ajustan la interfaz.
- Cada dispositivo tiene un identificador aleatorio que no se muestra en ninguna pantalla. Se guarda junto al reporte para que quien lo creó no pueda confirmarlo y para alimentar **Mis reportes**, y junto a cada comentario para marcar “Vos” cuando corresponde.
- Los comentarios son públicos, no se pueden editar y se muestran sin nombre: solo “Alguien de la comunidad” o “Vos”. Cualquier otra persona puede reportarlos; con más de 3 avisos se eliminan automáticamente.
- Sin cuentas, la identificación es un valor guardado en el navegador. Es una regla de convivencia, no una barrera de seguridad estricta: alguien con conocimientos técnicos podría falsearla. Si alguien borra los datos del navegador puede volver a votar; es una limitación aceptada para esta demo.
- Las reglas de Supabase permiten crear reportes nuevos y borrar solo los propios mediante la funci?n `delete_own_report`. Nadie puede modificar reportes desde el cliente. Cambiar el estado o sumar confirmaciones solo se puede hacer mediante la funci?n `cast_vote`, que rechaza la respuesta de la persona autora del reporte.
- Los avisos de moderación se envían a las funciones `flag_comment` y `flag_report`. El cliente no puede ocultar reportes de otras personas: lo hace el servidor al superar el umbral.
- Al ser un sitio público con moderación automática y sin revisión humana, no debe usarse con información sensible ni como certificación oficial de accesibilidad.

Para volver al estado inicial durante el desarrollo, ejecutar en la consola del navegador:

```js
localStorage.clear();
location.reload();
```

Eso borra el perfil y el identificador local, pero no los reportes ya publicados en Supabase. Para vaciar la base compartida hay que hacerlo desde el panel de Supabase.

## Accesibilidad

- Objetivos táctiles de al menos 44 px y botones principales de 56 px.
- Contraste alto y estados que no dependen solo del color: siempre hay icono y texto.
- Navegación por teclado, foco visible, trampa de foco en ventanas y cierre con `Escape`.
- Anuncios con regiones `aria-live`, etiquetas accesibles y formularios con errores claros.
- Vista en lista para consultar los reportes sin depender del mapa.
- Respeto por `prefers-reduced-motion`.

## Estructura

```
index.html
css/
  base.css          Variables, tipografía y controles
  layout.css        Cabecera, mapa, controles y bienvenida
  components.css    Ventanas, formularios, filtros y detalle
js/
  app.js            Estado y lógica de la aplicación
  api.js            Cliente REST de Supabase
  config.js         URL y clave pública de Supabase
  data.js           Categorías, estados, perfiles y datos de ejemplo
  map.js            Integración con Leaflet
  storage.js        Persistencia local y respaldo
  templates.js      Plantillas HTML
  ui.js             Ventanas, avisos e iconos
  utils.js          Fechas, texto seguro y compresión de imágenes
supabase/
  setup.sql         Tablas, reglas de seguridad, votos y datos de ejemplo
vendor/
  leaflet/          Leaflet 1.9.4 (CSS, JS, imágenes y licencia)
assets/
  logo.png          Logo de la aplicación (256 px)
  icon-192.png      Icono para la app instalada
  icon-512.png      Icono grande para la app instalada
  apple-touch-icon.png
  favicon-32.png
  favicon-48.png
manifest.webmanifest
```

## Tecnologías

- HTML, CSS y JavaScript sin frameworks.
- [Leaflet](https://leafletjs.com/) 1.9.4, incluido localmente en `vendor/leaflet/`.
- Mosaicos de [OpenStreetMap](https://www.openstreetmap.org/copyright), con el estilo humanitario de [HOT](https://www.hotosm.org/) como respaldo.
- [Nominatim](https://nominatim.org/) para buscar calles y lugares.
- [Supabase](https://supabase.com/) para los reportes compartidos, usando su API REST sin SDK.
- `localStorage` para el perfil y como respaldo cuando no hay conexión.

## Próximos pasos sugeridos

1. Panel municipal para filtrar zonas, asignar cuadrillas y marcar reparaciones.
2. Fotos alojadas en un servicio de archivos en lugar de la base de datos.
3. Geocodificación inversa para mostrar una dirección aproximada en cada reporte.
4. Notificaciones cuando cambia el estado de un reporte propio.
5. Pruebas de usabilidad con personas mayores y personas con movilidad reducida.
