/**
 * config.js - Configuración pública de conexión a Supabase (FrankBarber)
 * Nota: Solo contiene la URL del proyecto y la llave pública (publishable/anon),
 * diseñadas para uso en el navegador con Row Level Security (RLS) activo.
 *
 * [BASE LISTA PARA ENTREGA CLIENTE — CREDENCIALES DEL BARBERO]:
 * - El correo y la contraseña definitivos del barbero NO se guardan en este archivo.
 * - Se crean/actualizan directamente en Supabase Dashboard > Authentication > Users
 *   para el proyecto configurado abajo, y el barbero inicia sesión en /barbero.
 */
export const SUPABASE_CONFIG = Object.freeze({
  url: 'https://tubvnxcuwtnyfckkqtpk.supabase.co',
  anonKey: 'sb_publishable_-nNVtQjzMJJeqEmsSf0Z9Q_AETaiAsC'
});
