/**
 * Configuración de la versión compartida con Supabase.
 *
 * Completá estos dos datos después de crear el proyecto en supabase.com.
 * - SUPABASE_URL: la URL del proyecto, por ejemplo https://abcd.supabase.co
 * - SUPABASE_ANON_KEY: la clave pública. Puede ser la nueva
 *   "publishable" (sb_publishable_...) o la anterior "anon" (eyJ...).
 *
 * Las dos son públicas y están pensadas para usarse en el navegador.
 * Nunca pongas acá la clave "secret" ni "service_role".
 *
 * Si los dos valores quedan vacíos, la app funciona en modo demo local.
 */

export const SUPABASE_URL = 'https://luwualewrweedaxzascl.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_v4kJZvCUwTdauO-wmrx8GQ_TylMWSph';

export function sharedModeEnabled() {
  return Boolean(SUPABASE_URL.trim() && SUPABASE_ANON_KEY.trim());
}
