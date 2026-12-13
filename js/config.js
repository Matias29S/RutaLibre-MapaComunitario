/**
 * Configuración de la versión compartida con Supabase.
 *
 * Completá estos dos datos después de crear el proyecto en supabase.com.
 * La clave "anon" es pública y está pensada para usarse en el navegador:
 * nunca pongas acá la clave "service_role".
 *
 * Si los dos valores quedan vacíos, la app funciona en modo demo local.
 */

export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';

export function sharedModeEnabled() {
  return Boolean(SUPABASE_URL.trim() && SUPABASE_ANON_KEY.trim());
}
