/**
 * storage.js - Capa de persistencia local y gestión de datos de la barbería
 * Arquitectura modular: utiliza localStorage con estructura preparada para
 * migración directa a Firebase / Supabase / REST API sin cambiar la interfaz.
 */

import { SUPABASE_CONFIG } from './config.js';

const STORAGE_KEYS = {
  RESERVAS: 'barberia_reservas_v1',
  CONFIG: 'barberia_config_v1',
  SESION_BARBERO: 'barberia_sesion_barbero',
  SUPABASE_SESSION: 'barberia_supabase_session_v1',
  PIN: 'barberia_pin_v1',
  INTENTOS: 'barberia_pin_intentos_v1',
  BLOQUEOS: 'barberia_bloqueos_v1',
  DIAS_CERRADOS: 'barberia_dias_cerrados_v1',
  ESTADO_BARBERO: 'frankbarber_estado_barbero_v1',
  COLA_PRIORITARIA: 'frankbarber_cola_prioritaria_v1',
  HORARIO_SEMANAL: 'frankbarber_horario_semanal_v1',
  CLIENTES_FIELES: 'frankbarber_clientes_fieles_v1',
  CLIENTES_MANUALES: 'frankbarber_clientes_manuales_v1'
};

const FECHA_SENTINEL_INACTIVO = '1900-01-01';
const FECHA_SENTINEL_HORARIO_DIAS = '1900-01-02';

// Configuración centralizada del negocio (FrankBarber - Cali, Colombia)
// Todos los enlaces del sitio ([data-negocio-wa], [data-negocio-ig], [data-negocio="..."]) se sincronizan desde aquí
// y se actualizan dinámicamente según el perfil de WhatsApp activo en Supabase (Pruebas Beymar vs Producción Frank).
export const NEGOCIO_CONFIG = Object.freeze({
  nombre: 'Frank Barber',
  ciudad: 'Cali, Colombia',
  ubicacion: 'Sector La Nueva Base / Villa, Cali',
  direccion: 'Calle 63, Las Ceibas / Sector La Nueva Base, Cali',
  coordenadasBase: { lat: 3.454597, lng: -76.4882507 },
  mapsUrl: 'https://maps.app.goo.gl/bCyamJJ8cXh65JNDA',
  urlPublica: 'https://fran-barbe.pages.dev',
  // Por defecto activo el número de producción (Frank: +57 316 1778220); pruebas Beymar: +57 321 6261452
  telefonoVisible: '+57 316 1778220',
  whatsapp: '573161778220',
  whatsappUrl: 'https://wa.me/573161778220',
  whatsappProduccion: '573161778220',
  whatsappPruebas: '573216261452',
  instagram: '@la_frank69',
  instagramUrl: 'https://www.instagram.com/la_frank69/',
  moneda: 'COP',
  servicios: [
    {
      id: 'corte',
      nombre: 'Corte',
      duracionMinutos: 30,
      precio: 20000,
      activo: true,
      descripcion: 'Corte de cabello clásico o moderno, perfilado de patillas y acabado limpio.'
    },
    {
      id: 'corte-con-barba',
      nombre: 'Corte con barba',
      duracionMinutos: 45,
      precio: 25000,
      activo: true,
      descripcion: 'Corte completo + arreglo y perfilado de barba con terminación detallada.'
    },
    {
      id: 'cejas',
      nombre: 'Cejas',
      duracionMinutos: 15,
      precio: 5000,
      activo: true,
      descripcion: 'Diseño, limpieza y perfilado de cejas con navaja o máquina.'
    }
  ]
});

export function esPortalBarbero() {
  return typeof window !== 'undefined' && /barbero/i.test(window.location?.pathname || '');
}

export function obtenerRolPortalCliente() {
  if (typeof window === 'undefined' || !window.location?.search) return 'produccion';
  try {
    const params = new URLSearchParams(window.location.search);
    const modo = String(params.get('modo') || '').trim().toLowerCase();
    const qa = String(params.get('qa') || '').trim().toLowerCase();
    if (modo === 'pruebas' || modo === 'qa' || qa === '1') return 'qa';
  } catch (_) {}
  return 'produccion';
}

export function esModoPruebasCliente() {
  return obtenerRolPortalCliente() === 'qa';
}

export function obtenerUrlPortalPorRol(rol = 'produccion') {
  const base = String(NEGOCIO_CONFIG.urlPublica || 'https://fran-barbe.pages.dev').replace(/\/+$/, '');
  return rol === 'qa' ? `${base}/?modo=pruebas` : base;
}

export function obtenerRolContextoActual() {
  if (esPortalBarbero()) {
    try {
      const raw = typeof sessionStorage !== 'undefined'
        ? sessionStorage.getItem(STORAGE_KEYS.SUPABASE_SESSION)
        : null;
      const sesion = raw ? JSON.parse(raw) : null;
      const email = String(sesion?.user?.email || '').trim().toLowerCase();
      return email === 'barbero.prueba@frankbarber.local' ? 'qa' : 'produccion';
    } catch (_) {
      return 'produccion';
    }
  }
  return obtenerRolPortalCliente();
}

function obtenerClaveLocalPorRol(baseKey) {
  return obtenerRolContextoActual() === 'qa' ? `${baseKey}_qa` : baseKey;
}

const SERVICIOS_HISTORICOS = {
  'corte-basico': { id: 'corte-basico', nombre: 'Corte Básico', duracionMinutos: 30, precio: 20000, activo: false },
  'corte-completo': { id: 'corte-completo', nombre: 'Corte Completo', duracionMinutos: 45, precio: 30000, activo: false }
};

let serviciosCatalogo = NEGOCIO_CONFIG.servicios.map((s) => ({ ...s }));

export const SERVICIOS = serviciosCatalogo;

export function obtenerServiciosCatalogo({ incluirInactivos = false } = {}) {
  return incluirInactivos
    ? [...serviciosCatalogo]
    : serviciosCatalogo.filter((s) => s.activo !== false);
}

export function buscarServicioPorId(id) {
  return serviciosCatalogo.find((s) => s.id === id) || SERVICIOS_HISTORICOS[id] || null;
}

function humanizarServicioSlug(slug) {
  const txt = String(slug || '').trim();
  if (!txt) return '';
  return txt
    .split(/[-_]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

export function esCoordenadaBaseBarberia(lat, lng) {
  const base = NEGOCIO_CONFIG.coordenadasBase;
  if (!base || !Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return Math.abs(lat - Number(base.lat)) < 0.00005 && Math.abs(lng - Number(base.lng)) < 0.00005;
}

export function extraerUbicacionDeNotas(notas) {
  const match = String(notas || '').match(/\[Ubicación:\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\]/i);
  if (!match) return { domicilioLat: null, domicilioLng: null };
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  const validas = Number.isFinite(lat)
    && Number.isFinite(lng)
    && !(lat === 0 && lng === 0)
    && Math.abs(lat) <= 90
    && Math.abs(lng) <= 180
    && !esCoordenadaBaseBarberia(lat, lng);
  return {
    domicilioLat: validas ? lat : null,
    domicilioLng: validas ? lng : null
  };
}

export function limpiarUbicacionDeNotas(notas) {
  return String(notas || '')
    .replace(/\[Ubicación:\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function aplicarUbicacionEnNotas(notas, lat, lng) {
  const limpia = limpiarUbicacionDeNotas(notas);
  const latNum = Number(lat);
  const lngNum = Number(lng);
  const validas = Number.isFinite(latNum)
    && Number.isFinite(lngNum)
    && !(latNum === 0 && lngNum === 0)
    && Math.abs(latNum) <= 90
    && Math.abs(lngNum) <= 180
    && !esCoordenadaBaseBarberia(latNum, lngNum);
  if (!validas) return limpia;
  const etiqueta = `[Ubicación: ${latNum.toFixed(6)},${lngNum.toFixed(6)}]`;
  if (!limpia) return etiqueta;
  const maxLimpia = Math.max(0, 300 - etiqueta.length - 1);
  const recorte = limpia.length > maxLimpia ? limpia.slice(0, maxLimpia).trim() : limpia;
  return recorte ? `${recorte} ${etiqueta}` : etiqueta;
}

function limpiarDireccionDomicilioParaMaps(direccionRaw) {
  return String(direccionRaw || '')
    .replace(/\s*\(\s*\d+(?:[.,]\d+)?\s*km(?:\s*[·•\-]\s*\+?\$?[\d.,]+)?\s*\)\s*$/i, '')
    .trim();
}

function extraerUbicacionDomicilio(data = {}) {
  const latRaw = data.domicilio_lat ?? data.domicilioLat ?? data.lat;
  const lngRaw = data.domicilio_lng ?? data.domicilioLng ?? data.lng;
  const lat = latRaw !== null && latRaw !== undefined && latRaw !== '' ? Number(latRaw) : NaN;
  const lng = lngRaw !== null && lngRaw !== undefined && lngRaw !== '' ? Number(lngRaw) : NaN;
  const coordsDirectasValidas = Number.isFinite(lat)
    && Number.isFinite(lng)
    && !(lat === 0 && lng === 0)
    && Math.abs(lat) <= 90
    && Math.abs(lng) <= 180
    && !esCoordenadaBaseBarberia(lat, lng);

  const desdeNotas = !coordsDirectasValidas ? extraerUbicacionDeNotas(data.notas) : null;
  const domicilioLat = coordsDirectasValidas ? lat : (desdeNotas ? desdeNotas.domicilioLat : null);
  const domicilioLng = coordsDirectasValidas ? lng : (desdeNotas ? desdeNotas.domicilioLng : null);

  const rawMapsUrl = String(data.domicilio_maps_url || data.domicilioMapsUrl || data.maps_url || data.mapsUrl || '').trim();
  const esUrlBaseBarberia = rawMapsUrl === NEGOCIO_CONFIG.mapsUrl;

  return {
    domicilioLat,
    domicilioLng,
    domicilioMapsUrl: esUrlBaseBarberia ? '' : rawMapsUrl
  };
}

/**
 * Construye el enlace seguro a Google Maps para una reserva a domicilio.
 * Prioridad 1: coordenadas exactas del cliente (distintas a la base de la barbería).
 * Prioridad 2: enlace Maps explícito del cliente o dirección escrita en Cali, Colombia.
 */
export function construirUrlMapsDomicilio(reserva = {}) {
  if (!reserva || reserva.modalidad !== 'domicilio') return '';

  const ubicacion = extraerUbicacionDomicilio(reserva);
  if (ubicacion.domicilioLat !== null && ubicacion.domicilioLng !== null) {
    return `https://www.google.com/maps/search/?api=1&query=${ubicacion.domicilioLat},${ubicacion.domicilioLng}`;
  }

  if (/^https?:\/\/(www\.)?(google\.[^/]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(ubicacion.domicilioMapsUrl)) {
    return ubicacion.domicilioMapsUrl;
  }

  const direccion = limpiarDireccionDomicilioParaMaps(reserva.domicilioDireccion || reserva.domicilio_direccion);
  if (/^https?:\/\/(www\.)?(google\.[^/]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(direccion) && direccion !== NEGOCIO_CONFIG.mapsUrl) {
    return direccion;
  }

  if (direccion) {
    const query = /cali/i.test(direccion) ? direccion : `${direccion}, Cali, Colombia`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Cali, Colombia')}`;
}

function normalizarConsultaReserva(data = {}) {
  const servicioId = data.servicio_id || data.servicioId || '';
  const s = buscarServicioPorId(servicioId) || {};
  const modalidad = data.modalidad === 'domicilio' ? 'domicilio' : 'barberia';
  const domicilioDistanciaKm = Number(data.domicilio_distancia_km ?? data.domicilioDistanciaKm) || 0;
  const domicilioRecargo = modalidad === 'domicilio'
    ? (Number(data.domicilio_recargo ?? data.domicilioRecargo) || calcularRecargoDomicilio(domicilioDistanciaKm))
    : 0;
  const basePrecio = Number(s.precio) || 0;
  const precioGuardado = Number(data.total ?? data.precio) || 0;
  const precio = precioGuardado > 0 ? precioGuardado : (basePrecio + domicilioRecargo);
  const servicioNombre = s.nombre
    || data.servicio_nombre
    || data.servicioNombre
    || humanizarServicioSlug(servicioId)
    || 'Servicio';
  const ubicacion = extraerUbicacionDomicilio(data);

  return {
    id: data.id,
    codigo: data.codigo,
    cliente: data.cliente || data.nombre || '',
    servicioId,
    servicioNombre,
    duracionMinutos: Number(data.duracion_minutos ?? data.duracionMinutos ?? s.duracionMinutos) || 30,
    precio,
    total: precio,
    fecha: data.fecha,
    hora: normalizarHora(data.hora),
    estado: data.estado,
    modalidad,
    domicilioDireccion: data.domicilio_direccion || data.domicilioDireccion || '',
    domicilioDistanciaKm,
    domicilioRecargo,
    domicilioLat: ubicacion.domicilioLat,
    domicilioLng: ubicacion.domicilioLng,
    domicilioMapsUrl: ubicacion.domicilioMapsUrl
  };
}

export function calcularDistanciaKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function calcularRecargoDomicilio(distanciaKm = 0) {
  const km = Math.max(0, Number(distanciaKm) || 0);
  const kmExtra = Math.max(0, km - 1);
  return 5000 + Math.max(0, Math.ceil(kmExtra)) * 5000;
}

// La agenda inicia limpia en producción, sin turnos ficticios de demostración
export function generarDatosDemo() {
  return [];
}

// Formato de pesos colombianos sin decimales: 20000 -> $20.000
export function formatearCOP(valor) {
  const n = Math.round(Number(valor) || 0);
  return (n < 0 ? '-$' : '$') + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

// Horarios de atención configurados (Lunes a Sábado de 09:00 a 19:30, con margen flexible hasta 20:00)
export const HORARIOS_CONFIG = {
  apertura: '09:00',
  cierre: '19:30',
  cierreFlexible: '20:00',
  intervaloMinutos: 30,
  duracionesFlexibles: [20, 30, 45, 60],
  diasLaborables: [1, 2, 3, 4, 5, 6] // 0 = Domingo (cerrado)
};

export const HORARIO_SEMANAL_DEFAULT = Object.freeze({
  0: { activo: false, apertura: '09:00', cierre: '18:00' }, // Domingo
  1: { activo: true, apertura: '09:00', cierre: '20:00' },  // Lunes
  2: { activo: true, apertura: '09:00', cierre: '20:00' },  // Martes
  3: { activo: true, apertura: '09:00', cierre: '20:00' },  // Miércoles
  4: { activo: true, apertura: '09:00', cierre: '20:00' },  // Jueves
  5: { activo: true, apertura: '09:00', cierre: '20:00' },  // Viernes
  6: { activo: true, apertura: '09:00', cierre: '20:00' }   // Sábado
});

function clonarHorarioSemanalDefault() {
  const copia = {};
  for (let d = 0; d <= 6; d++) {
    copia[d] = { ...HORARIO_SEMANAL_DEFAULT[d] };
  }
  return copia;
}

function normalizarHoraDia(hora, fallback) {
  const h = String(hora || '').trim().slice(0, 5);
  return RE_HORA.test(h) ? h : fallback;
}

export function normalizarHorarioSemanal(raw) {
  const base = clonarHorarioSemanalDefault();
  if (!raw || typeof raw !== 'object') return base;
  for (let d = 0; d <= 6; d++) {
    const item = raw[d] ?? raw[String(d)];
    if (!item || typeof item !== 'object') continue;
    const def = base[d];
    const activo = typeof item.activo === 'boolean' ? item.activo : def.activo;
    let apertura = normalizarHoraDia(item.apertura, def.apertura);
    let cierre = normalizarHoraDia(item.cierre, def.cierre);
    if (horaAMinutos(apertura) < horaAMinutos('06:00')) apertura = '06:00';
    if (horaAMinutos(cierre) > horaAMinutos('20:00')) cierre = '20:00';
    if (horaAMinutos(cierre) <= horaAMinutos(apertura)) {
      apertura = def.apertura;
      cierre = def.cierre;
    }
    base[d] = { activo, apertura, cierre };
  }
  return base;
}

function serializarHorarioSemanal(horario) {
  const norm = normalizarHorarioSemanal(horario);
  const partes = ['H1'];
  for (let d = 0; d <= 6; d++) {
    const cfg = norm[d];
    if (!cfg.activo) {
      partes.push(`${d}:x`);
    } else {
      partes.push(`${d}:${cfg.apertura.replace(':', '')}${cfg.cierre.replace(':', '')}`);
    }
  }
  return partes.join('|');
}

function deserializarHorarioSemanal(texto) {
  const str = String(texto || '').trim();
  if (!str.startsWith('H1|')) return null;
  const resultado = clonarHorarioSemanalDefault();
  const partes = str.split('|').slice(1);
  for (const parte of partes) {
    const m = parte.match(/^([0-6]):(x|(\d{4})(\d{4}))$/);
    if (!m) continue;
    const dia = Number(m[1]);
    if (m[2] === 'x') {
      resultado[dia] = { ...resultado[dia], activo: false };
    } else {
      const ap = `${m[3].slice(0, 2)}:${m[3].slice(2, 4)}`;
      const ci = `${m[4].slice(0, 2)}:${m[4].slice(2, 4)}`;
      resultado[dia] = { activo: true, apertura: ap, cierre: ci };
    }
  }
  return normalizarHorarioSemanal(resultado);
}

function leerHorarioSemanalLocal() {
  try {
    const raw = JSON.parse(localStorage.getItem(obtenerClaveLocalPorRol(STORAGE_KEYS.HORARIO_SEMANAL)) || 'null');
    if (raw) return normalizarHorarioSemanal(raw);
  } catch (_) {}
  return clonarHorarioSemanalDefault();
}

const horarioSemanalCachePorRol = {
  produccion: null,
  qa: null
};

function guardarHorarioSemanalLocal(horario) {
  const norm = normalizarHorarioSemanal(horario);
  const rol = obtenerRolContextoActual();
  horarioSemanalCachePorRol[rol] = norm;
  try {
    localStorage.setItem(obtenerClaveLocalPorRol(STORAGE_KEYS.HORARIO_SEMANAL), JSON.stringify(norm));
  } catch (_) {}
  return norm;
}

export function obtenerHorarioSemanal() {
  const rol = obtenerRolContextoActual();
  if (!horarioSemanalCachePorRol[rol]) {
    horarioSemanalCachePorRol[rol] = leerHorarioSemanalLocal();
  }
  return normalizarHorarioSemanal(horarioSemanalCachePorRol[rol]);
}

export function obtenerDiaSemanaDeFecha(fecha) {
  const f = normalizarFecha(fecha);
  if (!RE_FECHA.test(f)) return null;
  const d = new Date(f + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? null : d.getDay();
}

export function obtenerHorarioDia(fecha = null) {
  const semanal = obtenerHorarioSemanal();
  if (!fecha) {
    return {
      diaSemana: null,
      activo: true,
      apertura: HORARIOS_CONFIG.apertura,
      cierre: HORARIOS_CONFIG.cierreFlexible || '20:00'
    };
  }
  const dia = obtenerDiaSemanaDeFecha(fecha);
  if (dia === null) {
    return {
      diaSemana: null,
      activo: true,
      apertura: HORARIOS_CONFIG.apertura,
      cierre: HORARIOS_CONFIG.cierreFlexible || '20:00'
    };
  }
  const cfg = semanal[dia] || HORARIO_SEMANAL_DEFAULT[dia];
  return { diaSemana: dia, ...cfg };
}

export function horaAMinutos(hora) {
  if (!RE_HORA.test(String(hora || ''))) return -1;
  const [hh, mm] = String(hora).split(':').map(Number);
  return hh * 60 + mm;
}

export function minutosAHora(minutos) {
  const total = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutos)));
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function sumarMinutosAHora(hora, duracionMinutos = HORARIOS_CONFIG.intervaloMinutos) {
  const inicio = horaAMinutos(hora);
  if (inicio < 0) return '';
  const dur = Math.max(5, Math.min(240, Number(duracionMinutos) || HORARIOS_CONFIG.intervaloMinutos));
  return minutosAHora(inicio + dur);
}

export function esHoraEnHorarioAtencion(hora, fecha = null) {
  const min = horaAMinutos(hora);
  if (min < 0) return false;
  const cfg = obtenerHorarioDia(fecha);
  if (fecha && !cfg.activo) return false;
  const minApertura = horaAMinutos(cfg.apertura || HORARIOS_CONFIG.apertura);
  const minCierre = horaAMinutos(cfg.cierre || HORARIOS_CONFIG.cierreFlexible || HORARIOS_CONFIG.cierre);
  return min >= minApertura && min <= minCierre;
}

export function extraerDuracionDeNotas(notas, fallback = 30) {
  const match = String(notas || '').match(/\[Duración:\s*(\d{2,3})\s*min\]/i);
  if (!match) return fallback;
  const n = Number(match[1]);
  return Number.isFinite(n) && n >= 10 && n <= 180 ? n : fallback;
}

export function aplicarDuracionEnNotas(notas, duracionMinutos) {
  const limpia = String(notas || '')
    .replace(/\[Duración:\s*\d{2,3}\s*min\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  const dur = Number(duracionMinutos);
  if (!Number.isFinite(dur) || dur < 10 || dur > 180) return limpia;
  const etiqueta = `[Duración: ${Math.round(dur)} min]`;
  return limpia ? `${etiqueta} ${limpia}`.slice(0, 300) : etiqueta;
}

// Helper: Formato de fecha YYYY-MM-DD local
export function formatearFechaISO(fecha = new Date()) {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

// Helper: Fecha actual dinámica en zona horaria America/Bogota (YYYY-MM-DD)
export function hoyLocalISO(fecha = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(fecha);
  } catch (_) {
    return formatearFechaISO(fecha);
  }
}

// Helper: Normaliza hora a HH:MM
export function normalizarHora(h) {
  return String(h ?? '').trim().slice(0, 5);
}

// Helper: Normaliza fecha a YYYY-MM-DD (evita desfases por timestamps ISO o espacios)
export function normalizarFecha(fecha) {
  const txt = String(fecha ?? '').trim();
  const match = txt.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : txt;
}

// Helper: Normaliza estados equivalentes (confirmado/confirmada, completado/atendida, cancelado/cancelada)
export function normalizarEstadoReserva(estado) {
  const e = String(estado ?? '').trim().toLowerCase();
  if (e === 'confirmado' || e === 'confirmada') return 'confirmado';
  if (e === 'completado' || e === 'completada' || e === 'atendido' || e === 'atendida') return 'completado';
  if (e === 'cancelado' || e === 'cancelada') return 'cancelado';
  return 'pendiente';
}

export function estadoBloqueaHorario(estado) {
  const n = normalizarEstadoReserva(estado);
  return n === 'confirmado' || n === 'completado';
}

// Genera franjas horarias sugeridas según el horario de atención (global o por día de la semana)
export function generarSlotsDisponibles(intervaloMinutos = HORARIOS_CONFIG.intervaloMinutos, fecha = null) {
  const paso = Math.max(10, Math.min(60, Number(intervaloMinutos) || 30));
  const cfg = obtenerHorarioDia(fecha);
  if (fecha && !cfg.activo) return [];

  const slots = [];
  const aperturaStr = cfg.apertura || HORARIOS_CONFIG.apertura;
  const cierreDiaStr = cfg.cierre || HORARIOS_CONFIG.cierreFlexible || '20:00';
  // Si el cierre del día es 20:00 (horario base), los bloques de referencia llegan hasta 19:30 como máximo;
  // si el barbero configuró un cierre más temprano (ej. 19:00), los bloques llegan hasta ese cierre.
  const minInicio = horaAMinutos(aperturaStr);
  const minCierreDia = horaAMinutos(cierreDiaStr);
  const minCierreBaseSlots = horaAMinutos(HORARIOS_CONFIG.cierre);
  const end = cierreDiaStr === (HORARIOS_CONFIG.cierreFlexible || '20:00')
    ? Math.min(minCierreDia, minCierreBaseSlots)
    : minCierreDia;

  let current = minInicio;
  while (current <= end) {
    const hh = String(Math.floor(current / 60)).padStart(2, '0');
    const mm = String(current % 60).padStart(2, '0');
    slots.push(`${hh}:${mm}`);
    current += paso;
  }
  return slots;
}

/**
 * Obtiene todas las reservas almacenadas
 */
export function obtenerReservas() {
  try {
    const raw = adaptador.leer();
    if (!raw) return []; // La agenda inicia vacía (sin turnos ficticios)
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Migración: purga turnos de demostración heredados de versiones anteriores
    const limpias = parsed
      .filter((r) => r && r.esDemo !== true)
      .map((r) => ({
        ...r,
        fecha: normalizarFecha(r.fecha),
        hora: normalizarHora(r.hora),
        estado: normalizarEstadoReserva(r.estado)
      }));
    if (limpias.length !== parsed.length) guardarReservas(limpias);
    return limpias;
  } catch (err) {
    console.error('Error al leer reservas:', err);
    return [];
  }
}

/**
 * Guarda el arreglo de reservas en el almacenamiento local
 */
export function guardarReservas(reservas) {
  try {
    adaptador.escribir(JSON.stringify(reservas));
  } catch (err) {
    console.error('Error al guardar reservas:', err);
  }
}

/**
 * Verifica si un horario específico ya está ocupado en una fecha dada
 */
export function estaHorarioOcupado(fecha, hora, excluirId = null) {
  const reservas = obtenerReservas();
  return reservas.some(r =>
    r.fecha === fecha &&
    r.hora === hora &&
    estadoBloqueaHorario(r.estado) &&
    (!excluirId || r.id !== excluirId)
  );
}

/**
 * Obtiene las horas reservadas para una fecha dada (para deshabilitar slots)
 */
export function obtenerHorasOcupadasPorFecha(fecha) {
  const reservas = obtenerReservas();
  return reservas
    .filter(r => r.fecha === fecha && estadoBloqueaHorario(r.estado))
    .map(r => r.hora);
}

/**
 * Construye el detalle de tramos ocupados/bloqueados con hora de fin y duración
 */
export function construirOcupacionesDetalle(horasOcupadas = [], horasBloqueadas = [], duracionPorHora = null) {
  const refMin = HORARIOS_CONFIG.intervaloMinutos || 30;
  const mapa = new Map();

  horasOcupadas.forEach((h) => {
    const hora = normalizarHora(h);
    if (!RE_HORA.test(hora)) return;
    const durRegistrada = duracionPorHora && duracionPorHora.has(hora) ? duracionPorHora.get(hora) : null;
    const dur = Number.isFinite(durRegistrada) && durRegistrada >= 10 ? durRegistrada : refMin;
    mapa.set(hora, {
      hora,
      fin: sumarMinutosAHora(hora, dur),
      duracionMinutos: dur,
      tipo: 'ocupado',
      esEstimado: !Number.isFinite(durRegistrada)
    });
  });

  horasBloqueadas.forEach((h) => {
    const hora = normalizarHora(h);
    if (!RE_HORA.test(hora)) return;
    mapa.set(hora, {
      hora,
      fin: sumarMinutosAHora(hora, refMin),
      duracionMinutos: refMin,
      tipo: 'bloqueado',
      esEstimado: false
    });
  });

  return Array.from(mapa.values()).sort((a, b) => a.hora.localeCompare(b.hora));
}

/* ==========================================================================
 * BLOQUEO RÁPIDO DE HORARIOS (barbero): franjas no disponibles sin crear turnos
 * Estructura: { 'YYYY-MM-DD': ['12:00', '12:30'] }
 * ========================================================================== */
function leerBloqueos() {
  try {
    const b = JSON.parse(localStorage.getItem(STORAGE_KEYS.BLOQUEOS) || '{}');
    return b && typeof b === 'object' && !Array.isArray(b) ? b : {};
  } catch (_) {
    return {};
  }
}

export function obtenerHorasBloqueadas(fecha) {
  const lista = leerBloqueos()[fecha];
  return Array.isArray(lista) ? lista.filter((h) => RE_HORA.test(h)) : [];
}

export function estaHoraBloqueada(fecha, hora) {
  return obtenerHorasBloqueadas(fecha).includes(hora);
}

// Marca/desmarca una franja. Devuelve true si queda bloqueada, false si queda libre.
export function alternarBloqueoHora(fecha, hora) {
  if (!RE_FECHA.test(String(fecha)) || !RE_HORA.test(String(hora)) || !generarSlotsDisponibles().includes(hora)) {
    throw new Error('Franja horaria inválida.');
  }
  const bloqueos = leerBloqueos();
  const actuales = obtenerHorasBloqueadas(fecha);
  let bloqueada;
  if (actuales.includes(hora)) {
    bloqueos[fecha] = actuales.filter((h) => h !== hora);
    bloqueada = false;
  } else {
    if (estaHorarioOcupado(fecha, hora)) {
      throw new Error('Esa franja tiene un turno activo; cancélalo primero para bloquearla.');
    }
    bloqueos[fecha] = [...actuales, hora].sort();
    bloqueada = true;
  }
  if (bloqueos[fecha].length === 0) delete bloqueos[fecha];
  localStorage.setItem(STORAGE_KEYS.BLOQUEOS, JSON.stringify(bloqueos));
  return bloqueada;
}

/* ==========================================================================
 * CIERRE DE DÍA COMPLETO (barbero): marca/desmarca una fecha como no laborable
 * ========================================================================== */
export function obtenerDiasCerrados() {
  try {
    const lista = JSON.parse(localStorage.getItem(STORAGE_KEYS.DIAS_CERRADOS) || '[]');
    return Array.isArray(lista) ? lista.filter((f) => RE_FECHA.test(f)) : [];
  } catch (_) {
    return [];
  }
}

export function estaDiaCerrado(fecha) {
  return obtenerDiasCerrados().includes(String(fecha));
}

// Marca/desmarca un día completo como cerrado. Devuelve true si queda cerrado.
export function alternarDiaCerrado(fecha) {
  const f = String(fecha ?? '');
  if (!RE_FECHA.test(f)) throw new Error('Fecha inválida.');
  const actuales = obtenerDiasCerrados();
  let cerrado;
  let siguientes;
  if (actuales.includes(f)) {
    siguientes = actuales.filter((d) => d !== f);
    cerrado = false;
  } else {
    siguientes = [...actuales, f].sort();
    cerrado = true;
  }
  localStorage.setItem(STORAGE_KEYS.DIAS_CERRADOS, JSON.stringify(siguientes));
  return cerrado;
}

/**
 * Crea una nueva reserva evitando duplicados (concurrencia de turnos)
 */
export function crearReserva(datos, estadoInicial = 'pendiente') {
  const estadoFinal = ['pendiente', 'confirmado'].includes(estadoInicial) ? estadoInicial : 'pendiente';
  datos = validarReserva(datos, { modoBarbero: estadoFinal === 'confirmado' }); // sanitización + validación
  // Validación estricta anti-duplicados
  if (estaHorarioOcupado(datos.fecha, datos.hora)) {
    throw new Error(`El horario de las ${datos.hora} para el día ${datos.fecha} ya ha sido reservado. Por favor selecciona otro turno.`);
  }

  if (estaHoraBloqueada(datos.fecha, datos.hora)) {
    throw new Error(`El horario de las ${datos.hora} no está disponible. Por favor selecciona otro turno.`);
  }

  const servicio = buscarServicioPorId(datos.servicioId);
  const nuevoId = 'TURNO-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).substring(2, 6).toUpperCase();
  const existentes = new Set(obtenerReservas().map((r) => r.codigo));
  let codigo;
  do { codigo = 'BARB-' + Math.floor(1000 + Math.random() * 9000); } while (existentes.has(codigo));

  const modalidad = datos.modalidad === 'domicilio' ? 'domicilio' : 'barberia';
  const domicilioDistanciaKm = modalidad === 'domicilio' ? Math.max(0, Number(datos.domicilioDistanciaKm) || 0) : 0;
  const domicilioRecargo = modalidad === 'domicilio' ? calcularRecargoDomicilio(domicilioDistanciaKm) : 0;
  const ubicacion = modalidad === 'domicilio' ? extraerUbicacionDomicilio(datos) : { domicilioLat: null, domicilioLng: null, domicilioMapsUrl: '' };

  const nuevaReserva = {
    id: nuevoId,
    codigo,
    cliente: datos.cliente,
    telefono: datos.telefono,
    email: datos.email,
    servicioId: servicio.id,
    servicioNombre: servicio.nombre,
    precio: servicio.precio,
    duracionMinutos: datos.duracionMinutos || servicio.duracionMinutos,
    fecha: datos.fecha,
    hora: datos.hora,
    estado: estadoFinal,
    notas: datos.notas,
    modalidad,
    domicilioDireccion: modalidad === 'domicilio' ? (datos.domicilioDireccion || '') : '',
    domicilioDistanciaKm,
    domicilioRecargo,
    domicilioLat: ubicacion.domicilioLat,
    domicilioLng: ubicacion.domicilioLng,
    domicilioMapsUrl: ubicacion.domicilioMapsUrl,
    creadoEn: new Date().toISOString()
  };

  const reservas = obtenerReservas();
  reservas.push(nuevaReserva);
  guardarReservas(reservas);

  return nuevaReserva;
}

/**
 * Actualiza campos de una reserva local (estado, hora, fecha, notas, duracionMinutos)
 */
export function actualizarReserva(id, cambios = {}) {
  const reservas = obtenerReservas();
  const index = reservas.findIndex(r => r.id === id);
  if (index === -1) return null;

  const actual = reservas[index];
  const nuevaFecha = cambios.fecha !== undefined ? normalizarFecha(cambios.fecha) : normalizarFecha(actual.fecha);
  const nuevaHora = cambios.hora !== undefined ? String(cambios.hora).slice(0, 5) : actual.hora;
  const nuevoEstado = cambios.estado !== undefined ? normalizarEstadoReserva(cambios.estado) : normalizarEstadoReserva(actual.estado);

  if (cambios.fecha !== undefined && !RE_FECHA.test(nuevaFecha)) {
    throw new Error('Fecha inválida.');
  }
  if (cambios.hora !== undefined && !RE_HORA.test(nuevaHora)) {
    throw new Error('Hora inválida.');
  }
  if (estadoBloqueaHorario(nuevoEstado) && estaHorarioOcupado(nuevaFecha, nuevaHora, id)) {
    throw new Error(`El horario de las ${nuevaHora} para el ${nuevaFecha} ya está ocupado.`);
  }

  const dur = cambios.duracionMinutos !== undefined ? Number(cambios.duracionMinutos) : actual.duracionMinutos;
  let notasFinal = cambios.notas !== undefined ? sanitizarTexto(cambios.notas, 300) : actual.notas;
  if (cambios.duracionMinutos !== undefined && Number.isFinite(dur) && dur >= 10 && dur <= 180) {
    notasFinal = aplicarDuracionEnNotas(notasFinal, dur);
  }

  reservas[index] = {
    ...actual,
    fecha: nuevaFecha,
    hora: nuevaHora,
    estado: nuevoEstado,
    duracionMinutos: Number.isFinite(dur) && dur >= 10 && dur <= 180 ? Math.round(dur) : actual.duracionMinutos,
    notas: notasFinal
  };
  guardarReservas(reservas);
  return reservas[index];
}

/**
 * Actualiza el estado de una reserva (confirmado, completado, cancelado)
 */
export function actualizarEstadoReserva(id, nuevoEstado) {
  return actualizarReserva(id, { estado: nuevoEstado });
}

/**
 * Cancela una reserva liberando el turno
 */
export function cancelarReserva(id) {
  return actualizarEstadoReserva(id, 'cancelado');
}

/**
 * Consulta de la reserva por el cliente: requiere código (BARB-XXXX) + teléfono registrado.
 * Devuelve null si no coincide (sin revelar cuál dato falló).
 */
export function consultarReservaCliente(codigo, telefono) {
  const cod = sanitizarTexto(codigo, 12).toUpperCase();
  const tel = normalizarTelefonoCO(telefono);
  if (!/^BARB-\d{3,4}$/.test(cod) || !tel) return null;
  return obtenerReservas().find((r) => r.codigo === cod && normalizarTelefonoCO(r.telefono) === tel) || null;
}

/**
 * Cancelación por el cliente (código + teléfono): libera el cupo.
 */
export function cancelarReservaCliente(codigo, telefono) {
  const r = consultarReservaCliente(codigo, telefono);
  if (!r) throw new Error('No encontramos una cita con ese código y teléfono.');
  if (r.estado === 'cancelado') throw new Error('Esta cita ya estaba cancelada.');
  if (r.estado === 'completado') throw new Error('Esta cita ya fue atendida.');
  if (new Date(`${r.fecha}T${r.hora}:00`) <= new Date()) throw new Error('No se puede cancelar una cita que ya pasó.');
  return cancelarReserva(r.id);
}


/* ==========================================================================
 * ADAPTADOR DE BASE DE DATOS (desacoplado)
 * Interfaz: leer() -> string JSON | null, escribir(string)
 * - adaptadorLocal: localStorage (por defecto, sin credenciales).
 * - crearAdaptadorSupabase(): cliente REST listo para usar con supabase_schema.sql.
 *   Un cliente anónimo solo puede INSERTAR reservas (RLS) mediante la RPC
 *   crear_reserva y consultar horas ocupadas mediante horas_ocupadas().
 * Seleccione el adaptador con configurarAdaptador().
 * ========================================================================== */
export const adaptadorLocal = {
  nombre: 'local',
  leer: () => localStorage.getItem(STORAGE_KEYS.RESERVAS),
  escribir: (json) => localStorage.setItem(STORAGE_KEYS.RESERVAS, json)
};

export function crearAdaptadorSupabase({ url, anonKey }) {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url || '') || !anonKey) {
    throw new Error('Configuración de Supabase inválida (url/anonKey).');
  }
  const baseUrl = url.replace(/\/+$/, '');
  const esJwt = anonKey.startsWith('eyJ');

  const leerSesion = () => {
    try {
      const raw = typeof sessionStorage !== 'undefined'
        ? sessionStorage.getItem(STORAGE_KEYS.SUPABASE_SESSION)
        : null;
      if (!raw) return null;
      const s = JSON.parse(raw);
      return s && s.access_token ? s : null;
    } catch (_) {
      return null;
    }
  };

  const guardarSesion = (sesion) => {
    if (typeof sessionStorage === 'undefined') return;
    if (sesion) {
      sessionStorage.setItem(STORAGE_KEYS.SUPABASE_SESSION, JSON.stringify(sesion));
    } else {
      sessionStorage.removeItem(STORAGE_KEYS.SUPABASE_SESSION);
    }
  };

  const buildHeaders = (token = null, extra = {}) => {
    const h = {
      apikey: anonKey,
      'Content-Type': 'application/json',
      ...extra
    };
    if (token) {
      h.Authorization = `Bearer ${token}`;
    } else if (esJwt) {
      h.Authorization = `Bearer ${anonKey}`;
    }
    return h;
  };

  const traducirMensajeError = (raw, fallback) => {
    const msg = String(raw || '').trim();
    if (!msg) return fallback;
    const lower = msg.toLowerCase();
    if (lower.includes('invalid regular expression') || lower.includes('quantifier')) {
      return 'Ocurrió un error al validar los datos. Verifica tu teléfono o dirección e inténtalo de nuevo.';
    }
    if (lower.includes('duplicate key') || lower.includes('already exists') || lower.includes('unique constraint')) {
      return 'Ese horario ya fue reservado. Por favor elige otro horario disponible.';
    }
    if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('network request failed')) {
      return 'No se pudo conectar con el servidor. Revisa tu conexión a internet e inténtalo de nuevo.';
    }
    if (lower.includes('jwt') || lower.includes('not authenticated') || lower.includes('permission denied')) {
      return 'Tu sesión no es válida o expiró. Recarga la página e inténtalo de nuevo.';
    }
    if (lower.includes('violates check constraint') || lower.includes('invalid input syntax')) {
      return 'Alguno de los datos ingresados no tiene el formato esperado. Revísalos e inténtalo de nuevo.';
    }
    if (lower.includes('para este día') || lower.includes('para este dia') || lower.includes('ya tienes una cita')) {
      return 'Ya tienes una cita activa y no puedes solicitar otra en este momento. Si deseas cambiarla o cancelarla, usa "¿Ya tienes cita?".';
    }
    return msg;
  };

  const parseError = async (res, fallback) => {
    try {
      const err = await res.json();
      const raw = err.error_description || err.msg || err.message || '';
      return traducirMensajeError(raw, fallback);
    } catch (_) {
      return fallback;
    }
  };

  const enriquecerReserva = (row) => {
    const s = buscarServicioPorId(row.servicio_id) || {};
    const duracionBase = Number(s.duracionMinutos) || 30;
    const modalidad = row.modalidad === 'domicilio' ? 'domicilio' : 'barberia';
    const domicilioDistanciaKm = Number(row.domicilio_distancia_km) || 0;
    const domicilioRecargo = modalidad === 'domicilio' ? (Number(row.domicilio_recargo) || calcularRecargoDomicilio(domicilioDistanciaKm)) : 0;
    const ubicacion = modalidad === 'domicilio' ? extraerUbicacionDomicilio(row) : { domicilioLat: null, domicilioLng: null, domicilioMapsUrl: '' };
    return {
      id: row.id,
      codigo: row.codigo,
      cliente: row.cliente,
      telefono: row.telefono,
      email: row.email || '',
      servicioId: row.servicio_id,
      servicioNombre: s.nombre || row.servicio_id,
      precio: Number(s.precio) || 0,
      duracionMinutos: extraerDuracionDeNotas(row.notas, duracionBase),
      fecha: normalizarFecha(row.fecha),
      hora: normalizarHora(row.hora),
      estado: normalizarEstadoReserva(row.estado),
      notas: row.notas || '',
      modalidad,
      domicilioDireccion: row.domicilio_direccion || '',
      domicilioDistanciaKm,
      domicilioRecargo,
      domicilioLat: ubicacion.domicilioLat,
      domicilioLng: ubicacion.domicilioLng,
      domicilioMapsUrl: ubicacion.domicilioMapsUrl,
      creadoEn: row.creado_en
    };
  };

  const asegurarTokenBarbero = async () => {
    let sesion = leerSesion();
    if (!sesion) throw new Error('Sesión de barbero no iniciada.');
    const ahora = Math.floor(Date.now() / 1000);
    if (sesion.expires_at && sesion.expires_at - 30 <= ahora && sesion.refresh_token) {
      const r = await fetch(`${baseUrl}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: buildHeaders(null),
        body: JSON.stringify({ refresh_token: sesion.refresh_token })
      });
      if (!r.ok) {
        guardarSesion(null);
        throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
      }
      const data = await r.json();
      sesion = {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_at: Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 3600),
        user: data.user || sesion.user
      };
      guardarSesion(sesion);
    }
    return sesion.access_token;
  };

  const obtenerBarberoIdSesion = () => {
    const uid = leerSesion()?.user?.id;
    if (!uid) throw new Error('Sesión de barbero no iniciada.');
    return uid;
  };

  const resolverBarberoIdLectura = async () => {
    const rolActual = obtenerRolContextoActual();
    if (esPortalBarbero()) {
      const uid = leerSesion()?.user?.id;
      if (uid) return uid;
    }
    if (whatsappActivoState.barberoId && whatsappActivoState.rolPerfil === rolActual) {
      return whatsappActivoState.barberoId;
    }
    try {
      const r = await fetch(`${baseUrl}/rest/v1/rpc/obtener_whatsapp_activo`, {
        method: 'POST',
        headers: buildHeaders(null),
        body: JSON.stringify({ p_rol_perfil: rolActual })
      });
      if (r.ok) {
        const data = await r.json();
        if (data && data.barbero_id) {
          aplicarWhatsappEnEstado(data);
          return data.barbero_id;
        }
      }
    } catch (_) {}
    return null;
  };

  return {
    nombre: 'supabase',
    url: baseUrl,
    // Compatibilidad con interfaz leer/escribir
    leer: () => null,
    escribir: () => {},

    // Autenticación del barbero (Supabase Auth)
    async signIn(email, password) {
      const emailLimpio = String(email || '').trim();
      const clave = String(password || '');
      if (!emailLimpio || !clave) {
        throw new Error('Ingresa tu correo y contraseña.');
      }
      let r;
      try {
        r = await fetch(`${baseUrl}/auth/v1/token?grant_type=password`, {
          method: 'POST',
          headers: buildHeaders(null),
          body: JSON.stringify({ email: emailLimpio, password: clave })
        });
      } catch (_) {
        throw new Error('No se pudo conectar con el servidor. Verifica tu conexión e inténtalo de nuevo.');
      }
      if (!r.ok) {
        let errCode = '';
        let errMsg = '';
        try {
          const err = await r.json();
          errCode = String(err.error_code || err.code || '').toLowerCase();
          errMsg = String(err.error_description || err.msg || err.message || '');
        } catch (_) {}
        if (errCode === 'invalid_credentials' || /invalid login credentials/i.test(errMsg)) {
          throw new Error('Correo o contraseña incorrectos.');
        }
        if (errCode === 'email_not_confirmed' || /email not confirmed/i.test(errMsg)) {
          throw new Error('Tu correo aún no ha sido confirmado.');
        }
        throw new Error(errMsg || 'Correo o contraseña incorrectos.');
      }
      const data = await r.json();
      const sesion = {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_at: Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 3600),
        user: data.user || null
      };
      guardarSesion(sesion);
      if (typeof whatsappActivoState === 'object' && whatsappActivoState) {
        whatsappActivoState.barberoId = null;
      }
      return sesion;
    },

    async signUp(email, password, nombre, inviteCode) {
      const r = await fetch(`${baseUrl}/auth/v1/signup`, {
        method: 'POST',
        headers: buildHeaders(null),
        body: JSON.stringify({
          email: String(email || '').trim(),
          password: String(password || ''),
          data: {
            nombre: String(nombre || '').trim(),
            invite_code: String(inviteCode || '').trim()
          }
        })
      });
      if (!r.ok) {
        throw new Error(await parseError(r, 'No se pudo crear la cuenta de barbero.'));
      }
      const data = await r.json();
      if (data?.access_token) {
        const sesion = {
          access_token: data.access_token,
          refresh_token: data.refresh_token,
          expires_at: Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 3600),
          user: data.user || null
        };
        guardarSesion(sesion);
        return { sesion, requiereConfirmacion: false };
      }
      return { sesion: null, requiereConfirmacion: true, user: data?.user || null };
    },

    async signOut() {
      const sesion = leerSesion();
      if (sesion?.access_token) {
        await fetch(`${baseUrl}/auth/v1/logout`, {
          method: 'POST',
          headers: buildHeaders(sesion.access_token)
        }).catch(() => {});
      }
      guardarSesion(null);
      if (typeof whatsappActivoState === 'object' && whatsappActivoState) {
        whatsappActivoState.barberoId = null;
      }
    },

    getSession() {
      return leerSesion();
    },

    // Operaciones públicas (cliente anónimo vía RPC / lectura pública RLS)
    async crearReserva(reserva) {
      const r = await fetch(`${baseUrl}/rest/v1/rpc/crear_reserva`, {
        method: 'POST',
        headers: buildHeaders(null),
        body: JSON.stringify({
          p_cliente: reserva.cliente,
          p_telefono: reserva.telefono,
          p_email: reserva.email || null,
          p_servicio_id: reserva.servicioId,
          p_fecha: reserva.fecha,
          p_hora: reserva.hora,
          p_notas: reserva.notas || null,
          p_modalidad: reserva.modalidad === 'domicilio' ? 'domicilio' : 'barberia',
          p_domicilio_direccion: reserva.modalidad === 'domicilio' ? (reserva.domicilioDireccion || null) : null,
          p_domicilio_distancia_km: reserva.modalidad === 'domicilio' ? (Number(reserva.domicilioDistanciaKm) || 0) : 0,
          p_domicilio_lat: reserva.modalidad === 'domicilio' ? (reserva.domicilioLat ?? null) : null,
          p_domicilio_lng: reserva.modalidad === 'domicilio' ? (reserva.domicilioLng ?? null) : null,
          p_rol_perfil: obtenerRolPortalCliente()
        })
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo crear la reserva.'));
      const res = await r.json();
      const s = buscarServicioPorId(reserva.servicioId) || {};
      const modalidad = res.modalidad || (reserva.modalidad === 'domicilio' ? 'domicilio' : 'barberia');
      const domicilioRecargo = modalidad === 'domicilio'
        ? (Number(res.domicilio_recargo) || calcularRecargoDomicilio(reserva.domicilioDistanciaKm))
        : 0;
      return {
        id: res.codigo,
        codigo: res.codigo,
        cliente: reserva.cliente,
        telefono: reserva.telefono,
        email: reserva.email || '',
        servicioId: reserva.servicioId,
        servicioNombre: s.nombre || reserva.servicioId,
        precio: Number(s.precio) || 0,
        duracionMinutos: Number(s.duracionMinutos) || 30,
        fecha: res.fecha || reserva.fecha,
        hora: normalizarHora(res.hora || reserva.hora),
        estado: res.estado || 'pendiente',
        notas: reserva.notas || '',
        modalidad,
        domicilioDireccion: reserva.domicilioDireccion || '',
        domicilioDistanciaKm: Number(reserva.domicilioDistanciaKm) || 0,
        domicilioRecargo,
        domicilioLat: reserva.domicilioLat ?? null,
        domicilioLng: reserva.domicilioLng ?? null
      };
    },

    async horasOcupadas(fecha) {
      const r = await fetch(`${baseUrl}/rest/v1/rpc/horas_ocupadas`, {
        method: 'POST',
        headers: buildHeaders(null),
        body: JSON.stringify({
          p_fecha: fecha,
          p_rol_perfil: obtenerRolContextoActual()
        })
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo consultar disponibilidad.'));
      const rows = await r.json();
      return Array.isArray(rows) ? rows.map(normalizarHora) : [];
    },

    async obtenerBloqueos(fecha) {
      const barberoId = await resolverBarberoIdLectura();
      const filtroBarbero = barberoId ? `&barbero_id=eq.${encodeURIComponent(barberoId)}` : '';
      const r = await fetch(`${baseUrl}/rest/v1/bloqueos_horario?fecha=eq.${encodeURIComponent(fecha)}${filtroBarbero}&select=hora`, {
        method: 'GET',
        headers: buildHeaders(null)
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo consultar bloqueos.'));
      const rows = await r.json();
      return Array.isArray(rows) ? rows.map((x) => normalizarHora(x.hora)) : [];
    },

    async obtenerDiasCerrados() {
      const barberoId = await resolverBarberoIdLectura();
      const filtroBarbero = barberoId ? `barbero_id=eq.${encodeURIComponent(barberoId)}&` : '';
      const r = await fetch(`${baseUrl}/rest/v1/dias_cerrados?${filtroBarbero}select=fecha`, {
        method: 'GET',
        headers: buildHeaders(null)
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo consultar días cerrados.'));
      const rows = await r.json();
      return Array.isArray(rows)
        ? rows
            .map((x) => x.fecha)
            .filter((f) => f && f !== FECHA_SENTINEL_INACTIVO && f !== FECHA_SENTINEL_HORARIO_DIAS)
        : [];
    },

    async obtenerHorarioSemanal() {
      const barberoId = await resolverBarberoIdLectura();
      const filtroBarbero = barberoId ? `&barbero_id=eq.${encodeURIComponent(barberoId)}` : '';
      const r = await fetch(
        `${baseUrl}/rest/v1/dias_cerrados?select=fecha,motivo&fecha=eq.${encodeURIComponent(FECHA_SENTINEL_HORARIO_DIAS)}${filtroBarbero}`,
        {
          method: 'GET',
          headers: buildHeaders(null)
        }
      );
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo consultar el horario semanal.'));
      const rows = await r.json();
      const row = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
      if (!row || !row.motivo) return null;
      return deserializarHorarioSemanal(row.motivo);
    },

    async guardarHorarioSemanal(horario) {
      const token = await asegurarTokenBarbero();
      const barberoId = obtenerBarberoIdSesion();
      const serializado = serializarHorarioSemanal(horario);
      const r = await fetch(`${baseUrl}/rest/v1/dias_cerrados?on_conflict=barbero_id,fecha`, {
        method: 'POST',
        headers: buildHeaders(token, { Prefer: 'resolution=merge-duplicates,return=representation' }),
        body: JSON.stringify({
          barbero_id: barberoId,
          fecha: FECHA_SENTINEL_HORARIO_DIAS,
          motivo: serializado,
          creado_en: new Date().toISOString()
        })
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo guardar el horario semanal.'));
      return normalizarHorarioSemanal(horario);
    },

    async obtenerEstadoBarbero() {
      const barberoId = await resolverBarberoIdLectura();
      const filtroBarbero = barberoId ? `&barbero_id=eq.${encodeURIComponent(barberoId)}` : '';
      const r = await fetch(
        `${baseUrl}/rest/v1/dias_cerrados?select=fecha,motivo,creado_en&fecha=eq.${encodeURIComponent(FECHA_SENTINEL_INACTIVO)}${filtroBarbero}`,
        {
          method: 'GET',
          headers: buildHeaders(null)
        }
      );
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo consultar el estado del barbero.'));
      const rows = await r.json();
      const row = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
      if (!row) return { activo: true, desde: null };
      return { activo: false, desde: row.creado_en || null };
    },

    async cambiarEstadoBarbero(activo) {
      const token = await asegurarTokenBarbero();
      const barberoId = obtenerBarberoIdSesion();
      if (!activo) {
        const ahora = new Date().toISOString();
        const r = await fetch(`${baseUrl}/rest/v1/dias_cerrados?on_conflict=barbero_id,fecha`, {
          method: 'POST',
          headers: buildHeaders(token, { Prefer: 'resolution=merge-duplicates,return=representation' }),
          body: JSON.stringify({
            barbero_id: barberoId,
            fecha: FECHA_SENTINEL_INACTIVO,
            motivo: 'INACTIVO',
            creado_en: ahora
          })
        });
        if (!r.ok) throw new Error(await parseError(r, 'No se pudo activar modo inactivo.'));
        const rows = await r.json();
        const row = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
        return { activo: false, desde: row?.creado_en || ahora };
      }

      // Al volver a Activo, recuperamos primero desde cuándo estuvo inactivo
      let inactivoDesde = null;
      try {
        const previo = await this.obtenerEstadoBarbero();
        inactivoDesde = previo?.desde || null;
      } catch (_) {}

      const r = await fetch(
        `${baseUrl}/rest/v1/dias_cerrados?fecha=eq.${encodeURIComponent(FECHA_SENTINEL_INACTIVO)}&barbero_id=eq.${encodeURIComponent(barberoId)}`,
        { method: 'DELETE', headers: buildHeaders(token) }
      );
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo volver a modo activo.'));
      return { activo: true, inactivoDesde };
    },

    async consultarReserva(codigo, telefono) {
      const r = await fetch(`${baseUrl}/rest/v1/rpc/consultar_reserva_cliente`, {
        method: 'POST',
        headers: buildHeaders(null),
        body: JSON.stringify({
          p_codigo: codigo,
          p_telefono: telefono,
          p_rol_perfil: obtenerRolPortalCliente()
        })
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo consultar la reserva.'));
      const data = await r.json();
      if (!data) return null;
      return normalizarConsultaReserva(data);
    },

    async consultarCitasTelefono(telefono) {
      const r = await fetch(`${baseUrl}/rest/v1/rpc/consultar_citas_telefono`, {
        method: 'POST',
        headers: buildHeaders(null),
        body: JSON.stringify({
          p_telefono: telefono,
          p_rol_perfil: obtenerRolPortalCliente()
        })
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudieron consultar las citas.'));
      const rows = await r.json();
      if (!Array.isArray(rows)) return [];
      return rows.map((data) => normalizarConsultaReserva(data));
    },

    async obtenerWhatsappActivo() {
      const r = await fetch(`${baseUrl}/rest/v1/rpc/obtener_whatsapp_activo`, {
        method: 'POST',
        headers: buildHeaders(null),
        body: JSON.stringify({ p_rol_perfil: obtenerRolContextoActual() })
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo obtener WhatsApp activo.'));
      return r.json();
    },

    async listarPerfilesWhatsapp() {
      const token = await asegurarTokenBarbero();
      const r = await fetch(`${baseUrl}/rest/v1/rpc/listar_perfiles_whatsapp`, {
        method: 'POST',
        headers: buildHeaders(token),
        body: JSON.stringify({})
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudieron listar los perfiles de WhatsApp.'));
      return r.json();
    },

    async cambiarWhatsappActivo(rolPerfil) {
      const token = await asegurarTokenBarbero();
      const r = await fetch(`${baseUrl}/rest/v1/rpc/cambiar_whatsapp_activo`, {
        method: 'POST',
        headers: buildHeaders(token),
        body: JSON.stringify({ p_rol_perfil: rolPerfil })
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo cambiar el WhatsApp activo.'));
      return r.json();
    },

    async cancelarReserva(codigo, telefono) {
      const r = await fetch(`${baseUrl}/rest/v1/rpc/cancelar_reserva_cliente`, {
        method: 'POST',
        headers: buildHeaders(null),
        body: JSON.stringify({
          p_codigo: codigo || '',
          p_telefono: telefono,
          p_rol_perfil: obtenerRolPortalCliente()
        })
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo cancelar la reserva.'));
      return r.json();
    },

    // Operaciones del barbero autenticado (RLS)
    async listarReservas(fecha = null) {
      const token = await asegurarTokenBarbero();
      const filtroFecha = fecha ? `&fecha=eq.${encodeURIComponent(fecha)}` : '';
      const r = await fetch(`${baseUrl}/rest/v1/reservas?select=*${filtroFecha}&order=fecha.asc,hora.asc`, {
        method: 'GET',
        headers: buildHeaders(token)
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudieron cargar los turnos.'));
      const rows = await r.json();
      return Array.isArray(rows) ? rows.map(enriquecerReserva) : [];
    },

    async crearReservaManual(reserva) {
      const token = await asegurarTokenBarbero();
      const barberoId = obtenerBarberoIdSesion();
      const r = await fetch(`${baseUrl}/rest/v1/reservas`, {
        method: 'POST',
        headers: buildHeaders(token, { Prefer: 'return=representation' }),
        body: JSON.stringify({
          barbero_id: barberoId,
          cliente: reserva.cliente,
          telefono: reserva.telefono,
          email: reserva.email || null,
          servicio_id: reserva.servicioId,
          fecha: normalizarFecha(reserva.fecha),
          hora: normalizarHora(reserva.hora),
          estado: 'confirmado',
          notas: reserva.notas || null
        })
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo registrar el turno manual.'));
      const rows = await r.json();
      return Array.isArray(rows) && rows[0] ? enriquecerReserva(rows[0]) : null;
    },

    async actualizarReserva(id, cambios = {}) {
      const token = await asegurarTokenBarbero();
      const payload = {};
      if (cambios.estado !== undefined) payload.estado = normalizarEstadoReserva(cambios.estado);
      if (cambios.fecha !== undefined) payload.fecha = normalizarFecha(cambios.fecha);
      if (cambios.hora !== undefined) payload.hora = normalizarHora(cambios.hora);
      if (cambios.notas !== undefined) payload.notas = cambios.notas || null;
      const r = await fetch(`${baseUrl}/rest/v1/reservas?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: buildHeaders(token, { Prefer: 'return=representation' }),
        body: JSON.stringify(payload)
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo actualizar el turno.'));
      const rows = await r.json();
      if (!Array.isArray(rows) || !rows[0]) {
        throw new Error('No se encontró el turno o no tienes permisos para actualizarlo.');
      }
      return enriquecerReserva(rows[0]);
    },

    async actualizarEstadoReserva(id, nuevoEstado) {
      return this.actualizarReserva(id, { estado: nuevoEstado });
    },

    async eliminarReserva(id) {
      const token = await asegurarTokenBarbero();
      const r = await fetch(`${baseUrl}/rest/v1/reservas?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: buildHeaders(token)
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo eliminar el turno.'));
      return true;
    },

    async listarServicios({ incluirInactivos = false } = {}) {
      const token = incluirInactivos ? await asegurarTokenBarbero() : null;
      const r = await fetch(`${baseUrl}/rest/v1/servicios?select=*&order=precio.asc,nombre.asc`, {
        method: 'GET',
        headers: buildHeaders(token)
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudieron cargar los servicios.'));
      const rows = await r.json();
      return (Array.isArray(rows) ? rows : []).map((row) => ({
        id: row.id,
        nombre: row.nombre,
        duracionMinutos: Number(row.duracion_minutos) || 30,
        precio: Number(row.precio) || 0,
        descripcion: row.descripcion || '',
        activo: row.activo !== false
      }));
    },

    async guardarServicio(servicio) {
      const token = await asegurarTokenBarbero();
      const payload = {
        id: servicio.id,
        nombre: servicio.nombre,
        duracion_minutos: Number(servicio.duracionMinutos) || 30,
        precio: Math.round(Number(servicio.precio) || 0),
        descripcion: servicio.descripcion || '',
        activo: servicio.activo !== false
      };
      const r = await fetch(`${baseUrl}/rest/v1/servicios?on_conflict=id`, {
        method: 'POST',
        headers: buildHeaders(token, { Prefer: 'resolution=merge-duplicates,return=representation' }),
        body: JSON.stringify(payload)
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo guardar el servicio.'));
      const rows = await r.json();
      const row = Array.isArray(rows) ? rows[0] : payload;
      return {
        id: row.id,
        nombre: row.nombre,
        duracionMinutos: Number(row.duracion_minutos) || 30,
        precio: Number(row.precio) || 0,
        descripcion: row.descripcion || '',
        activo: row.activo !== false
      };
    },

    async alternarActivoServicio(id, activo) {
      const token = await asegurarTokenBarbero();
      const r = await fetch(`${baseUrl}/rest/v1/servicios?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: buildHeaders(token, { Prefer: 'return=representation' }),
        body: JSON.stringify({ activo: Boolean(activo) })
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo actualizar el estado del servicio.'));
      return true;
    },

    async obtenerPistaBarbero(email) {
      const r = await fetch(`${baseUrl}/rest/v1/rpc/obtener_pista_barbero`, {
        method: 'POST',
        headers: buildHeaders(null),
        body: JSON.stringify({ p_email: String(email || '').trim() })
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo consultar la pista.'));
      return (await r.json()) || '';
    },

    async obtenerPerfilBarbero() {
      const token = await asegurarTokenBarbero();
      const sesion = leerSesion();
      const uid = sesion?.user?.id;
      if (!uid) return null;
      const r = await fetch(`${baseUrl}/rest/v1/barberos?id=eq.${encodeURIComponent(uid)}&select=id,nombre,email,pista_password`, {
        method: 'GET',
        headers: buildHeaders(token)
      });
      if (!r.ok) return null;
      const rows = await r.json();
      return Array.isArray(rows) && rows[0] ? rows[0] : null;
    },

    async actualizarCuentaBarbero({ email, password, pistaPassword, nombre }) {
      const token = await asegurarTokenBarbero();
      const sesion = leerSesion();
      const authPayload = {};
      if (email && email.trim() && email.trim() !== sesion?.user?.email) {
        authPayload.email = email.trim();
      }
      if (password && password.length >= 6) {
        authPayload.password = password;
      }
      if (nombre && nombre.trim()) {
        authPayload.data = { ...(sesion?.user?.user_metadata || {}), nombre: nombre.trim() };
      }

      let updatedUser = sesion?.user || null;
      if (Object.keys(authPayload).length > 0) {
        const r = await fetch(`${baseUrl}/auth/v1/user`, {
          method: 'PUT',
          headers: buildHeaders(token),
          body: JSON.stringify(authPayload)
        });
        if (!r.ok) throw new Error(await parseError(r, 'No se pudieron actualizar las credenciales.'));
        updatedUser = await r.json();
        if (sesion) {
          guardarSesion({ ...sesion, user: updatedUser });
        }
      }

      const uid = sesion?.user?.id;
      if (uid) {
        const perfilPayload = {};
        if (email && email.trim()) perfilPayload.email = email.trim();
        if (nombre && nombre.trim()) perfilPayload.nombre = nombre.trim();
        if (pistaPassword !== undefined) perfilPayload.pista_password = sanitizarTexto(pistaPassword, 120);
        if (Object.keys(perfilPayload).length > 0) {
          await fetch(`${baseUrl}/rest/v1/barberos?id=eq.${encodeURIComponent(uid)}`, {
            method: 'PATCH',
            headers: buildHeaders(token, { Prefer: 'return=minimal' }),
            body: JSON.stringify(perfilPayload)
          }).catch(() => {});
        }
      }
      return updatedUser;
    },

    async solicitarRestablecimientoPassword(email) {
      const redirectTo = typeof window !== 'undefined'
        ? `${window.location.origin}/barbero`
        : `${NEGOCIO_CONFIG.urlPublica}/barbero`;
      const r = await fetch(`${baseUrl}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
        method: 'POST',
        headers: buildHeaders(null),
        body: JSON.stringify({ email: String(email || '').trim() })
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo enviar el correo de recuperación.'));
      return true;
    },

    async obtenerUserMetadataMapa(campo) {
      const token = await asegurarTokenBarbero();
      const sesion = leerSesion();
      const r = await fetch(`${baseUrl}/auth/v1/user`, {
        method: 'GET',
        headers: buildHeaders(token)
      });
      if (!r.ok) {
        const meta = sesion?.user?.user_metadata?.[campo];
        return meta && typeof meta === 'object' && !Array.isArray(meta) ? meta : {};
      }
      const user = await r.json();
      if (sesion && user) {
        guardarSesion({ ...sesion, user });
      }
      const meta = user?.user_metadata?.[campo];
      return meta && typeof meta === 'object' && !Array.isArray(meta) ? meta : {};
    },

    async guardarUserMetadataMapa(campo, mapa, mensajeError) {
      const token = await asegurarTokenBarbero();
      const sesion = leerSesion();
      const r = await fetch(`${baseUrl}/auth/v1/user`, {
        method: 'PUT',
        headers: buildHeaders(token),
        body: JSON.stringify({
          data: {
            ...(sesion?.user?.user_metadata || {}),
            [campo]: mapa
          }
        })
      });
      if (!r.ok) throw new Error(await parseError(r, mensajeError));
      const updatedUser = await r.json();
      if (sesion && updatedUser) {
        guardarSesion({ ...sesion, user: updatedUser });
      }
      return mapa;
    },

    async obtenerClientesFieles() {
      return this.obtenerUserMetadataMapa('clientes_fieles');
    },

    async guardarClientesFieles(mapaFieles) {
      return this.guardarUserMetadataMapa(
        'clientes_fieles',
        mapaFieles,
        'No se pudo guardar la lista de clientes fieles.'
      );
    },

    async obtenerClientesManuales() {
      return this.obtenerUserMetadataMapa('clientes_manuales');
    },

    async guardarClientesManuales(mapaManuales) {
      return this.guardarUserMetadataMapa(
        'clientes_manuales',
        mapaManuales,
        'No se pudo guardar la lista de clientes manuales.'
      );
    },

    async alternarBloqueoHora(fecha, hora, bloquear) {
      const token = await asegurarTokenBarbero();
      const barberoId = obtenerBarberoIdSesion();
      if (bloquear) {
        const r = await fetch(`${baseUrl}/rest/v1/bloqueos_horario`, {
          method: 'POST',
          headers: buildHeaders(token, { Prefer: 'return=minimal' }),
          body: JSON.stringify({ barbero_id: barberoId, fecha, hora })
        });
        if (!r.ok) throw new Error(await parseError(r, 'No se pudo bloquear el horario.'));
        return true;
      }
      const horaSql = hora.length === 5 ? `${hora}:00` : hora;
      const r = await fetch(
        `${baseUrl}/rest/v1/bloqueos_horario?fecha=eq.${encodeURIComponent(fecha)}&hora=eq.${encodeURIComponent(horaSql)}&barbero_id=eq.${encodeURIComponent(barberoId)}`,
        { method: 'DELETE', headers: buildHeaders(token) }
      );
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo liberar el horario.'));
      return false;
    },

    async alternarDiaCerrado(fecha, cerrar) {
      const token = await asegurarTokenBarbero();
      const barberoId = obtenerBarberoIdSesion();
      if (cerrar) {
        const r = await fetch(`${baseUrl}/rest/v1/dias_cerrados?on_conflict=barbero_id,fecha`, {
          method: 'POST',
          headers: buildHeaders(token, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
          body: JSON.stringify({ barbero_id: barberoId, fecha })
        });
        if (!r.ok) throw new Error(await parseError(r, 'No se pudo cerrar el día.'));
        return true;
      }
      const r = await fetch(
        `${baseUrl}/rest/v1/dias_cerrados?fecha=eq.${encodeURIComponent(fecha)}&barbero_id=eq.${encodeURIComponent(barberoId)}`,
        { method: 'DELETE', headers: buildHeaders(token) }
      );
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo reabrir el día.'));
      return false;
    },

    async enviarTicketSoporte({ origen, categoria = 'falla', mensaje, contactoOpcional, pagina }) {
      const payload = {
        origen,
        categoria,
        mensaje,
        contactoOpcional: contactoOpcional || '',
        pagina: pagina || ''
      };
      try {
        const fnRes = await fetch(`${baseUrl}/functions/v1/soporte-telegram`, {
          method: 'POST',
          headers: buildHeaders(null),
          body: JSON.stringify(payload)
        });
        if (fnRes.ok) {
          return await fnRes.json();
        }
        if (fnRes.status === 400 || fnRes.status === 429) {
          const errData = await fnRes.json().catch(() => ({}));
          throw new Error(errData.error || 'Espera un momento antes de enviar otro reporte.');
        }
      } catch (err) {
        if (err && /espera|caracteres|duplicado|demasiados|problema/i.test(err.message || '')) {
          throw err;
        }
        // Respaldo directo a tabla soporte_tickets solo si la Edge Function no responde
      }
      const r = await fetch(`${baseUrl}/rest/v1/soporte_tickets`, {
        method: 'POST',
        headers: buildHeaders(null, { Prefer: 'return=minimal' }),
        body: JSON.stringify({
          origen,
          categoria,
          mensaje,
          contacto_opcional: contactoOpcional || '',
          pagina: pagina || '',
          estado: 'nuevo'
        })
      });
      if (!r.ok) throw new Error(await parseError(r, 'No se pudo enviar el reporte de soporte.'));
      return { ok: true };
    }
  };
}

let adaptador = crearAdaptadorSupabase(SUPABASE_CONFIG);
export function configurarAdaptador(nuevo) {
  if (!nuevo || typeof nuevo.leer !== 'function' || typeof nuevo.escribir !== 'function') {
    throw new Error('Adaptador no compatible con la interfaz leer/escribir.');
  }
  adaptador = nuevo;
}
export function obtenerAdaptadorActivo() {
  return adaptador;
}
export function esModoSupabase() {
  return adaptador && adaptador.nombre === 'supabase';
}

/* ==========================================================================
 * API UNIFICADA ASÍNCRONA (Supabase por defecto, fallback a adaptador local)
 * ========================================================================== */
export async function cargarDisponibilidadFecha(fecha) {
  if (!esModoSupabase()) {
    const horasOcupadas = obtenerHorasOcupadasPorFecha(fecha);
    const horasBloqueadas = obtenerHorasBloqueadas(fecha);
    const duracionPorHora = new Map();
    obtenerReservas()
      .filter((r) => r.fecha === fecha && estadoBloqueaHorario(r.estado))
      .forEach((r) => {
        const dur = Number(r.duracionMinutos) || HORARIOS_CONFIG.intervaloMinutos;
        const prev = duracionPorHora.get(r.hora) || 0;
        if (dur > prev) duracionPorHora.set(r.hora, dur);
      });
    return {
      diaCerrado: estaDiaCerrado(fecha),
      horasOcupadas,
      horasBloqueadas,
      ocupacionesDetalle: construirOcupacionesDetalle(horasOcupadas, horasBloqueadas, duracionPorHora)
    };
  }
  const [diasCerrados, horasOcupadas, horasBloqueadas] = await Promise.all([
    adaptador.obtenerDiasCerrados(),
    adaptador.horasOcupadas(fecha),
    adaptador.obtenerBloqueos(fecha)
  ]);
  return {
    diaCerrado: diasCerrados.includes(fecha),
    horasOcupadas,
    horasBloqueadas,
    ocupacionesDetalle: construirOcupacionesDetalle(horasOcupadas, horasBloqueadas)
  };
}

export async function crearReservaAsync(datos) {
  if (!esModoSupabase()) return crearReserva(datos, 'pendiente');
  const validada = validarReserva(datos, { modoBarbero: false });
  return adaptador.crearReserva(validada);
}

const whatsappActivoState = {
  barberoId: null,
  whatsapp: NEGOCIO_CONFIG.whatsapp,
  whatsappUrl: NEGOCIO_CONFIG.whatsappUrl,
  telefonoVisible: NEGOCIO_CONFIG.telefonoVisible,
  nombre: NEGOCIO_CONFIG.nombre,
  rolPerfil: 'produccion'
};

export function obtenerWhatsappActivo() {
  return { ...whatsappActivoState };
}

function aplicarWhatsappEnEstado(data) {
  if (!data || !data.whatsapp) return obtenerWhatsappActivo();
  const wa = String(data.whatsapp).replace(/\D/g, '');
  if (!wa) return obtenerWhatsappActivo();
  if (data.barbero_id) whatsappActivoState.barberoId = data.barbero_id;
  whatsappActivoState.whatsapp = wa;
  whatsappActivoState.whatsappUrl = `https://wa.me/${wa}`;
  whatsappActivoState.telefonoVisible = data.telefono_visible || `+${wa}`;
  whatsappActivoState.nombre = data.nombre || NEGOCIO_CONFIG.nombre;
  whatsappActivoState.rolPerfil = data.rol_perfil || 'produccion';
  inicializarContactoNegocio();
  return obtenerWhatsappActivo();
}

export async function sincronizarWhatsappActivoAsync() {
  if (!esModoSupabase()) return obtenerWhatsappActivo();
  try {
    const data = await adaptador.obtenerWhatsappActivo();
    return aplicarWhatsappEnEstado(data);
  } catch (err) {
    console.warn('No se pudo sincronizar WhatsApp activo:', err.message);
    return obtenerWhatsappActivo();
  }
}

export async function listarPerfilesWhatsappAsync() {
  if (!esModoSupabase()) {
    return [
      { nombre: 'Barbero Prueba', email: 'barbero.prueba@frankbarber.local', whatsapp: NEGOCIO_CONFIG.whatsappPruebas, es_whatsapp_activo: whatsappActivoState.rolPerfil === 'qa', rol_perfil: 'qa' },
      { nombre: 'Frank Barber', email: 'Frank1.200@gmail.com', whatsapp: NEGOCIO_CONFIG.whatsappProduccion, es_whatsapp_activo: whatsappActivoState.rolPerfil === 'produccion', rol_perfil: 'produccion' }
    ];
  }
  return adaptador.listarPerfilesWhatsapp();
}

export async function cambiarWhatsappActivoAsync(rolPerfil) {
  if (!esModoSupabase()) {
    const esProd = rolPerfil === 'produccion';
    return aplicarWhatsappEnEstado({
      whatsapp: esProd ? NEGOCIO_CONFIG.whatsappProduccion : NEGOCIO_CONFIG.whatsappPruebas,
      telefono_visible: esProd ? '+57 316 1778220' : '+57 321 6261452',
      nombre: esProd ? 'Frank Barber' : 'Barbero Prueba',
      rol_perfil: esProd ? 'produccion' : 'qa'
    });
  }
  const data = await adaptador.cambiarWhatsappActivo(rolPerfil);
  return aplicarWhatsappEnEstado(data);
}

export async function consultarCitasPorTelefonoAsync(telefono) {
  const tel = normalizarTelefonoCO(telefono);
  if (!tel) return [];
  if (!esModoSupabase()) {
    const telDigits = tel.replace(/\D/g, '');
    return obtenerReservas()
      .filter((r) => {
        const d = String(r.telefono || '').replace(/\D/g, '');
        return d === telDigits || `57${d}` === telDigits || d === `57${telDigits}`;
      })
      .sort((a, b) => `${b.fecha} ${b.hora}`.localeCompare(`${a.fecha} ${a.hora}`))
      .slice(0, 10)
      .map((r) => normalizarConsultaReserva(r));
  }
  return adaptador.consultarCitasTelefono(tel);
}

export async function consultarReservaClienteAsync(codigo, telefono) {
  if (!esModoSupabase()) return consultarReservaCliente(codigo, telefono);
  const cod = sanitizarTexto(codigo, 12).toUpperCase();
  const tel = normalizarTelefonoCO(telefono);
  if (!/^BARB-\d{3,4}$/.test(cod) || !tel) return null;
  return adaptador.consultarReserva(cod, tel);
}

export async function cancelarReservaClienteAsync(codigo, telefono) {
  if (!esModoSupabase()) return cancelarReservaCliente(codigo, telefono);
  const cod = codigo ? sanitizarTexto(codigo, 12).toUpperCase() : '';
  const tel = normalizarTelefonoCO(telefono);
  if (!tel) {
    throw new Error('Ingresa un número de teléfono válido.');
  }
  const res = await adaptador.cancelarReserva(cod, tel);
  return res;
}

export async function cargarServiciosAsync({ incluirInactivos = false } = {}) {
  if (!esModoSupabase()) return obtenerServiciosCatalogo({ incluirInactivos });
  try {
    const lista = await adaptador.listarServicios({ incluirInactivos });
    if (Array.isArray(lista) && lista.length > 0) {
      serviciosCatalogo.splice(0, serviciosCatalogo.length, ...lista);
    }
  } catch (err) {
    console.warn('No se pudieron cargar servicios desde Supabase:', err.message);
  }
  return obtenerServiciosCatalogo({ incluirInactivos });
}

export async function guardarServicioBarberoAsync(servicio) {
  const id = sanitizarTexto(servicio.id || servicio.nombre, 50)
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const nombre = sanitizarTexto(servicio.nombre, 60);
  const duracionMinutos = Math.max(5, Math.min(240, Math.round(Number(servicio.duracionMinutos) || 30)));
  const precio = Math.max(0, Math.round(Number(servicio.precio) || 0));
  const descripcion = sanitizarTexto(servicio.descripcion || '', 200);
  const activo = servicio.activo !== false;
  if (!id || nombre.length < 2) throw new Error('Nombre de servicio inválido.');

  const limpio = { id, nombre, duracionMinutos, precio, descripcion, activo };
  if (esModoSupabase()) {
    const guardado = await adaptador.guardarServicio(limpio);
    const idx = serviciosCatalogo.findIndex((s) => s.id === guardado.id);
    if (idx >= 0) serviciosCatalogo[idx] = guardado;
    else serviciosCatalogo.push(guardado);
    return guardado;
  }
  const idx = serviciosCatalogo.findIndex((s) => s.id === limpio.id);
  if (idx >= 0) serviciosCatalogo[idx] = limpio;
  else serviciosCatalogo.push(limpio);
  return limpio;
}

export async function alternarActivoServicioAsync(id, activo) {
  if (esModoSupabase()) {
    await adaptador.alternarActivoServicio(id, activo);
  }
  const idx = serviciosCatalogo.findIndex((s) => s.id === id);
  if (idx >= 0) serviciosCatalogo[idx].activo = Boolean(activo);
  return true;
}

/**
 * Estado en vivo del barbero (Activo / Inactivo) y cola prioritaria
 */
function leerEstadoBarberoLocal() {
  try {
    const raw = JSON.parse(localStorage.getItem(obtenerClaveLocalPorRol(STORAGE_KEYS.ESTADO_BARBERO)) || 'null');
    if (raw && typeof raw.activo === 'boolean') return raw;
  } catch (_) {}
  return { activo: true, desde: null };
}

function guardarEstadoBarberoLocal(estado) {
  try {
    localStorage.setItem(obtenerClaveLocalPorRol(STORAGE_KEYS.ESTADO_BARBERO), JSON.stringify(estado));
  } catch (_) {}
}

function obtenerClavePorUsuario(baseKey) {
  try {
    const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(STORAGE_KEYS.SUPABASE_SESSION) : null;
    const sesion = raw ? JSON.parse(raw) : null;
    const uid = sesion?.user?.id;
    return uid ? `${baseKey}_${uid}` : baseKey;
  } catch (_) {
    return baseKey;
  }
}

export function obtenerVentanaColaPrioritaria() {
  try {
    const raw = JSON.parse(localStorage.getItem(obtenerClavePorUsuario(STORAGE_KEYS.COLA_PRIORITARIA)) || 'null');
    if (raw && raw.desde) return raw;
  } catch (_) {}
  return null;
}

export function limpiarColaPrioritaria() {
  try {
    localStorage.removeItem(obtenerClavePorUsuario(STORAGE_KEYS.COLA_PRIORITARIA));
  } catch (_) {}
}

export async function sincronizarHorarioSemanalAsync() {
  if (!esModoSupabase()) {
    return obtenerHorarioSemanal();
  }
  try {
    const remoto = await adaptador.obtenerHorarioSemanal();
    if (remoto) {
      return guardarHorarioSemanalLocal(remoto);
    }
  } catch (err) {
    console.warn('No se pudo sincronizar horario semanal:', err.message);
  }
  return obtenerHorarioSemanal();
}

export async function guardarHorarioSemanalAsync(horario) {
  const norm = normalizarHorarioSemanal(horario);
  if (esModoSupabase()) {
    await adaptador.guardarHorarioSemanal(norm);
  }
  return guardarHorarioSemanalLocal(norm);
}

export async function obtenerEstadoBarberoAsync() {
  if (!esModoSupabase()) {
    return leerEstadoBarberoLocal();
  }
  try {
    const estado = await adaptador.obtenerEstadoBarbero();
    guardarEstadoBarberoLocal(estado);
    return estado;
  } catch (err) {
    console.warn('No se pudo consultar estado del barbero:', err.message);
    return leerEstadoBarberoLocal();
  }
}

export async function cambiarEstadoBarberoAsync(activo) {
  const previo = leerEstadoBarberoLocal();
  let resultado;
  if (esModoSupabase()) {
    resultado = await adaptador.cambiarEstadoBarbero(Boolean(activo));
  } else {
    resultado = activo
      ? { activo: true, inactivoDesde: previo.activo === false ? previo.desde : null }
      : { activo: false, desde: new Date().toISOString() };
  }

  if (resultado.activo) {
    const desde = resultado.inactivoDesde || (previo.activo === false ? previo.desde : null);
    if (desde) {
      try {
        localStorage.setItem(
          obtenerClavePorUsuario(STORAGE_KEYS.COLA_PRIORITARIA),
          JSON.stringify({ desde, hasta: new Date().toISOString() })
        );
      } catch (_) {}
    }
    guardarEstadoBarberoLocal({ activo: true, desde: null });
    return { activo: true, inactivoDesde: desde };
  }

  const estadoInactivo = { activo: false, desde: resultado.desde || new Date().toISOString() };
  guardarEstadoBarberoLocal(estadoInactivo);
  return estadoInactivo;
}

function normalizarMapaClientesFieles(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const limpio = {};
  Object.entries(raw).forEach(([clave, val]) => {
    const k = sanitizarTexto(clave, 80);
    if (!k) return;
    if (val && typeof val === 'object') {
      limpio[k] = {
        nombre: sanitizarTexto(val.nombre || '', 60),
        telefono: sanitizarTexto(val.telefono || '', 25),
        marcadoEn: sanitizarTexto(val.marcadoEn || '', 40) || new Date().toISOString()
      };
    } else if (val) {
      limpio[k] = { nombre: '', telefono: k, marcadoEn: new Date().toISOString() };
    }
  });
  return limpio;
}

export function obtenerClientesFielesLocal() {
  try {
    const raw = localStorage.getItem(obtenerClavePorUsuario(STORAGE_KEYS.CLIENTES_FIELES));
    if (!raw) return {};
    return normalizarMapaClientesFieles(JSON.parse(raw));
  } catch (_) {
    return {};
  }
}

function guardarClientesFielesLocal(mapa) {
  const norm = normalizarMapaClientesFieles(mapa);
  try {
    localStorage.setItem(obtenerClavePorUsuario(STORAGE_KEYS.CLIENTES_FIELES), JSON.stringify(norm));
  } catch (_) {}
  return norm;
}

export async function sincronizarClientesFielesAsync() {
  if (!esModoSupabase()) {
    return obtenerClientesFielesLocal();
  }
  try {
    const remoto = await adaptador.obtenerClientesFieles();
    return guardarClientesFielesLocal(remoto);
  } catch (err) {
    console.warn('No se pudo sincronizar clientes fieles:', err.message);
    return obtenerClientesFielesLocal();
  }
}

export async function alternarClienteFielAsync({ clave, nombre = '', telefono = '', fiel = true }) {
  const k = sanitizarTexto(clave, 80);
  if (!k) throw new Error('Identificador de cliente inválido.');
  const actual = obtenerClientesFielesLocal();
  const siguiente = { ...actual };
  if (fiel) {
    siguiente[k] = {
      nombre: sanitizarTexto(nombre, 60),
      telefono: sanitizarTexto(telefono, 25),
      marcadoEn: new Date().toISOString()
    };
  } else {
    delete siguiente[k];
  }
  if (esModoSupabase()) {
    await adaptador.guardarClientesFieles(siguiente);
  }
  return guardarClientesFielesLocal(siguiente);
}

function normalizarMapaClientesManuales(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const limpio = {};
  Object.entries(raw).forEach(([clave, val]) => {
    const k = sanitizarTexto(clave, 80);
    if (!k || !val || typeof val !== 'object') return;
    const nombre = sanitizarTexto(val.nombre || '', 60);
    const telefono = normalizarTelefonoCO(val.telefono || k) || sanitizarTexto(val.telefono || '', 25);
    if (!nombre || !telefono) return;
    limpio[k] = {
      nombre,
      telefono,
      creadoEn: sanitizarTexto(val.creadoEn || '', 40) || new Date().toISOString()
    };
  });
  return limpio;
}

export function obtenerClientesManualesLocal() {
  try {
    const raw = localStorage.getItem(obtenerClavePorUsuario(STORAGE_KEYS.CLIENTES_MANUALES));
    if (!raw) return {};
    return normalizarMapaClientesManuales(JSON.parse(raw));
  } catch (_) {
    return {};
  }
}

function guardarClientesManualesLocal(mapa) {
  const norm = normalizarMapaClientesManuales(mapa);
  try {
    localStorage.setItem(obtenerClavePorUsuario(STORAGE_KEYS.CLIENTES_MANUALES), JSON.stringify(norm));
  } catch (_) {}
  return norm;
}

export async function sincronizarClientesManualesAsync() {
  if (!esModoSupabase()) {
    return obtenerClientesManualesLocal();
  }
  try {
    const remoto = await adaptador.obtenerClientesManuales();
    return guardarClientesManualesLocal(remoto);
  } catch (err) {
    console.warn('No se pudo sincronizar clientes manuales:', err.message);
    return obtenerClientesManualesLocal();
  }
}

/**
 * Registra o actualiza un cliente manual (nombre y teléfono) en la libreta del barbero.
 */
export async function guardarClienteManualAsync({ nombre, telefono }) {
  const nombreLimpio = sanitizarTexto(nombre, 60);
  if (!RE_NOMBRE.test(nombreLimpio)) {
    throw new Error('Nombre inválido: use 2 a 60 letras (sin números ni símbolos).');
  }
  const telNorm = normalizarTelefonoCO(telefono);
  if (!telNorm) {
    throw new Error('Teléfono inválido: use un celular colombiano de 10 dígitos (3XXXXXXXXX) o con prefijo +57.');
  }

  const actual = obtenerClientesManualesLocal();
  const registro = {
    nombre: nombreLimpio,
    telefono: telNorm,
    creadoEn: actual[telNorm]?.creadoEn || new Date().toISOString()
  };
  const siguiente = { ...actual, [telNorm]: registro };

  if (esModoSupabase()) {
    await adaptador.guardarClientesManuales(siguiente);
  }
  const guardado = guardarClientesManualesLocal(siguiente);
  return { clave: telNorm, cliente: guardado[telNorm] || registro, mapa: guardado };
}

/**
 * Envía un ticket al Buzón Privado de Soporte (soporte_tickets + Telegram/Radar)
 */
export async function enviarTicketSoporteAsync({ origen, categoria = 'falla', mensaje, contactoOpcional = '', pagina = '' }) {
  const origenVal = origen === 'barbero' ? 'barbero' : 'cliente';
  const cat = sanitizarTexto(categoria || 'falla', 40) || 'falla';
  const msg = sanitizarTexto(mensaje, 400);
  if (msg.length < 5) {
    throw new Error('Describe el problema con al menos 5 caracteres.');
  }
  const contacto = sanitizarTexto(contactoOpcional, 80);
  const pag = sanitizarTexto(pagina, 120);
  if (!esModoSupabase()) return { ok: true, local: true };
  return adaptador.enviarTicketSoporte({ origen: origenVal, categoria: cat, mensaje: msg, contactoOpcional: contacto, pagina: pag });
}

/**
 * Refleja los datos del negocio (NEGOCIO_CONFIG) en los elementos marcados con data-negocio*
 */
export function inicializarContactoNegocio() {
  document.querySelectorAll('[data-negocio]').forEach((el) => {
    const key = el.dataset.negocio;
    const v = key === 'telefonoVisible' ? whatsappActivoState.telefonoVisible : NEGOCIO_CONFIG[key];
    if (v) el.textContent = v;
  });
  document.querySelectorAll('[data-negocio-wa]').forEach((el) => {
    if (whatsappActivoState.whatsappUrl) {
      const actualHref = el.getAttribute('href') || '';
      const qIdx = actualHref.indexOf('?');
      const query = qIdx >= 0 ? actualHref.slice(qIdx) : '';
      el.href = `${whatsappActivoState.whatsappUrl}${query}`;
    }
    if (whatsappActivoState.telefonoVisible) {
      el.title = `WhatsApp (${whatsappActivoState.telefonoVisible})`;
      el.setAttribute('aria-label', `Escribir por WhatsApp (${whatsappActivoState.telefonoVisible})`);
    }
  });
  document.querySelectorAll('[data-negocio-ig]').forEach((el) => {
    if (NEGOCIO_CONFIG.instagramUrl) el.href = NEGOCIO_CONFIG.instagramUrl;
    if (NEGOCIO_CONFIG.instagram) {
      el.title = `Instagram (${NEGOCIO_CONFIG.instagram})`;
      el.setAttribute('aria-label', `Instagram ${NEGOCIO_CONFIG.instagram}`);
    }
  });
  document.querySelectorAll('[data-negocio-maps]').forEach((el) => {
    if (NEGOCIO_CONFIG.mapsUrl) el.href = NEGOCIO_CONFIG.mapsUrl;
  });
}

/**
 * Conecta el botón y modal de Soporte / Reportar falla con cooldown local de 60s
 */
export function inicializarModalSoporte({ defaultOrigen = 'cliente', onToast = () => {} } = {}) {
  const btnAbrir = document.getElementById('btnAbrirSoporte');
  const modal = document.getElementById('soporteModal');
  const form = document.getElementById('soporteForm');
  const btnCerrar = document.getElementById('btnCerrarSoporte');
  const selOrigen = document.getElementById('soporteOrigen');
  const selCategoria = document.getElementById('soporteCategoria');
  const txtMensaje = document.getElementById('soporteMensaje');
  const inpContacto = document.getElementById('soporteContacto');
  const btnEnviar = document.getElementById('btnEnviarSoporte');
  if (!btnAbrir || !modal || !form) return;

  const COOLDOWN_KEY = 'frankbarber_soporte_ultimo_envio';
  const COOLDOWN_MS = 60000;

  const abrir = () => {
    if (selOrigen) selOrigen.value = defaultOrigen === 'barbero' ? 'barbero' : 'cliente';
    if (selCategoria) selCategoria.value = 'falla';
    modal.classList.add('active');
    if (txtMensaje) txtMensaje.focus();
  };
  const cerrar = () => modal.classList.remove('active');

  btnAbrir.addEventListener('click', abrir);
  if (btnCerrar) btnCerrar.addEventListener('click', cerrar);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) cerrar();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('active')) cerrar();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ultimo = Number(localStorage.getItem(COOLDOWN_KEY) || 0);
    const restante = Math.ceil((ultimo + COOLDOWN_MS - Date.now()) / 1000);
    if (restante > 0) {
      onToast(`Espera ${restante}s antes de enviar otro reporte.`, 'error');
      return;
    }

    const origen = selOrigen?.value || defaultOrigen;
    const categoria = selCategoria?.value || 'falla';
    const mensaje = txtMensaje?.value.trim() || '';
    const contactoOpcional = inpContacto?.value.trim() || '';
    if (mensaje.length < 5) {
      onToast('Describe el problema con al menos 5 caracteres.', 'error');
      return;
    }

    if (btnEnviar) btnEnviar.disabled = true;
    try {
      await enviarTicketSoporteAsync({
        origen,
        categoria,
        mensaje,
        contactoOpcional,
        pagina: window.location.pathname || ''
      });
      localStorage.setItem(COOLDOWN_KEY, String(Date.now()));
      form.reset();
      cerrar();
      onToast('Reporte enviado al soporte técnico. ¡Gracias!', 'success');
    } catch (err) {
      onToast(err.message || 'No se pudo enviar el reporte.', 'error');
    } finally {
      if (btnEnviar) btnEnviar.disabled = false;
    }
  });
}

export function tieneSesionBarberoSupabase() {
  return esModoSupabase() ? Boolean(adaptador.getSession()) : tieneSesionBarberoActiva();
}

export async function iniciarSesionBarberoSupabase(email, password) {
  if (!esModoSupabase()) throw new Error('El adaptador activo no es Supabase.');
  return adaptador.signIn(email, password);
}

export async function registrarBarberoSupabase(email, password, nombre, inviteCode) {
  if (!esModoSupabase()) throw new Error('El adaptador activo no es Supabase.');
  return adaptador.signUp(email, password, nombre, inviteCode);
}

export function obtenerBarberoActualSupabase() {
  if (!esModoSupabase()) return null;
  const sesion = adaptador.getSession();
  const user = sesion?.user;
  if (!user) return null;
  const nombre = user.user_metadata?.nombre || user.email?.split('@')[0] || 'Barbero';
  return { id: user.id, email: user.email || '', nombre };
}

export async function cerrarSesionBarberoSupabase() {
  if (esModoSupabase()) {
    await adaptador.signOut();
  } else {
    guardarSesionBarbero(false);
  }
}

export async function obtenerReservasBarberoAsync(fecha = null) {
  if (!esModoSupabase()) return obtenerReservas();
  return adaptador.listarReservas(fecha);
}

export async function crearReservaManualBarberoAsync(datos) {
  if (!esModoSupabase()) return crearReserva(datos, 'confirmado');
  const validada = validarReserva(datos, { modoBarbero: true });
  return adaptador.crearReservaManual(validada);
}

export async function actualizarReservaAsync(id, cambios = {}) {
  if (!esModoSupabase()) return actualizarReserva(id, cambios);
  const payload = { ...cambios };
  if (payload.duracionMinutos !== undefined) {
    const dur = Number(payload.duracionMinutos);
    if (Number.isFinite(dur) && dur >= 10 && dur <= 180) {
      payload.notas = aplicarDuracionEnNotas(payload.notas ?? '', dur);
    }
    delete payload.duracionMinutos;
  }
  return adaptador.actualizarReserva(id, payload);
}

export async function actualizarEstadoReservaAsync(id, nuevoEstado) {
  return actualizarReservaAsync(id, { estado: nuevoEstado });
}

export async function eliminarReservaAsync(id) {
  if (!esModoSupabase()) {
    const idStr = String(id);
    const restantes = obtenerReservas().filter((r) => String(r.id) !== idStr);
    guardarReservas(restantes);
    return true;
  }
  return adaptador.eliminarReserva(id);
}

export async function obtenerPistaBarberoAsync(email) {
  if (!esModoSupabase()) return '';
  return adaptador.obtenerPistaBarbero(email);
}

export async function obtenerPerfilBarberoAsync() {
  if (!esModoSupabase()) return null;
  return adaptador.obtenerPerfilBarbero();
}

export async function actualizarCuentaBarberoAsync(datos) {
  if (!esModoSupabase()) throw new Error('Disponible solo en modo Supabase.');
  return adaptador.actualizarCuentaBarbero(datos);
}

export async function solicitarRestablecimientoPasswordAsync(email) {
  if (!esModoSupabase()) throw new Error('Disponible solo en modo Supabase.');
  return adaptador.solicitarRestablecimientoPassword(email);
}

export async function procesarRecuperacionPasswordHashAsync() {
  if (!esModoSupabase() || typeof window === 'undefined') return false;
  const hash = String(window.location.hash || '');
  if (!hash || !hash.includes('access_token=')) return false;
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const accessToken = params.get('access_token');
  const tipo = params.get('type');
  if (!accessToken || tipo !== 'recovery') return false;
  try {
    const r = await fetch(`${SUPABASE_CONFIG.url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: SUPABASE_CONFIG.anonKey,
        Authorization: `Bearer ${accessToken}`
      }
    });
    if (!r.ok) return false;
    const user = await r.json();
    const expiresIn = Number(params.get('expires_in')) || 3600;
    const sesion = {
      access_token: accessToken,
      refresh_token: params.get('refresh_token') || '',
      expires_at: Math.floor(Date.now() / 1000) + expiresIn,
      user
    };
    sessionStorage.setItem(STORAGE_KEYS.SUPABASE_SESSION, JSON.stringify(sesion));
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    return true;
  } catch (_) {
    return false;
  }
}

export async function alternarBloqueoHoraAsync(fecha, hora, actualmenteBloqueada) {
  if (!esModoSupabase()) return alternarBloqueoHora(fecha, hora);
  if (!RE_FECHA.test(String(fecha)) || !RE_HORA.test(String(hora)) || !generarSlotsDisponibles().includes(hora)) {
    throw new Error('Franja horaria inválida.');
  }
  return adaptador.alternarBloqueoHora(fecha, hora, !actualmenteBloqueada);
}

export async function alternarDiaCerradoAsync(fecha, actualmenteCerrado) {
  if (!esModoSupabase()) return alternarDiaCerrado(fecha);
  if (!RE_FECHA.test(String(fecha))) throw new Error('Fecha inválida.');
  return adaptador.alternarDiaCerrado(fecha, !actualmenteCerrado);
}

/* ==========================================================================
 * SANITIZACIÓN Y VALIDACIÓN ESTRICTA DE ENTRADAS
 * ========================================================================== */
export function escaparHTML(valor) {
  return String(valor ?? '').replace(/[&<>"'`=\/]/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
    "'": '&#39;', '`': '&#96;', '=': '&#61;', '/': '&#47;'
  }[c]));
}

// Elimina caracteres de control, etiquetas y espacios redundantes
export function sanitizarTexto(valor, max = 200) {
  return String(valor ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\uFEFF]/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

const RE_NOMBRE = /^[\p{L}][\p{L}\p{M}' .-]{1,59}$/u;
const RE_TELEFONO = /^\+?[0-9][0-9 ()-]{6,19}$/;
const RE_CEL_CO = /^3\d{9}$/;     // celular colombiano: 3XXXXXXXXX
const RE_CEL_CO_57 = /^573\d{9}$/; // con prefijo +57
const RE_EMAIL = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,255}\.[A-Za-z]{2,}$/;
const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

// Normaliza un celular colombiano a +573XXXXXXXXX; devuelve null si es inválido.
// Acepta 3XXXXXXXXX o +57 3XXXXXXXXX (con espacios, guiones o paréntesis).
export function normalizarTelefonoCO(valor) {
  const t = sanitizarTexto(valor, 20);
  if (!RE_TELEFONO.test(t)) return null;
  const d = t.replace(/\D/g, '');
  if (t.startsWith('+')) return RE_CEL_CO_57.test(d) ? '+' + d : null;
  return RE_CEL_CO.test(d) ? '+57' + d : null;
}

export function validarReserva(datos, { modoBarbero = false } = {}) {
  if (!datos || typeof datos !== 'object') throw new Error('Datos de reserva inválidos.');

  const cliente = sanitizarTexto(datos.cliente, 60);
  if (!RE_NOMBRE.test(cliente)) {
    throw new Error('Nombre inválido: use 2 a 60 letras (sin números ni símbolos).');
  }

  const telefono = normalizarTelefonoCO(datos.telefono);
  if (!telefono) {
    throw new Error('Teléfono inválido: use un celular colombiano de 10 dígitos (3XXXXXXXXX) o con prefijo +57.');
  }

  const email = sanitizarTexto(datos.email, 120);
  if (email && !RE_EMAIL.test(email)) throw new Error('Correo electrónico inválido.');

  const servicio = buscarServicioPorId(datos.servicioId);
  if (!servicio) throw new Error('Servicio inválido.');

  const fecha = String(datos.fecha ?? '');
  const hora = String(datos.hora ?? '').slice(0, 5);
  if (!RE_FECHA.test(fecha) || !RE_HORA.test(hora)) throw new Error('Fecha u hora con formato inválido.');
  const d = new Date(fecha + 'T00:00:00');
  if (Number.isNaN(d.getTime()) || formatearFechaISO(d) !== fecha) throw new Error('Fecha inexistente.');
  const horarioDia = obtenerHorarioDia(fecha);
  if (!modoBarbero && (!HORARIOS_CONFIG.diasLaborables.includes(d.getDay()) || !horarioDia.activo)) {
    throw new Error('La barbería está cerrada ese día.');
  }
  if (!modoBarbero && estaDiaCerrado(fecha)) {
    throw new Error('La barbería no atiende en la fecha seleccionada (día cerrado).');
  }
  if (!modoBarbero && !esHoraEnHorarioAtencion(hora, fecha)) {
    throw new Error(`Horario fuera del horario de atención (${horarioDia.apertura} a ${horarioDia.cierre}).`);
  }
  const hoyISO = hoyLocalISO();
  const max = new Date();
  max.setDate(max.getDate() + 60);
  if (fecha < hoyISO || fecha > hoyLocalISO(max)) throw new Error('Fecha fuera del rango permitido.');

  const durRaw = Number(datos.duracionMinutos);
  const duracionMinutos = Number.isFinite(durRaw) && durRaw >= 10 && durRaw <= 180
    ? Math.round(durRaw)
    : servicio.duracionMinutos;

  let notas = sanitizarTexto(datos.notas, 300);
  if (datos.duracionMinutos !== undefined && duracionMinutos !== servicio.duracionMinutos) {
    notas = aplicarDuracionEnNotas(notas, duracionMinutos);
  }

  const modalidad = datos.modalidad === 'domicilio' ? 'domicilio' : 'barberia';
  let domicilioDireccion = '';
  let domicilioDistanciaKm = 0;
  let domicilioRecargo = 0;
  let domicilioLat = null;
  let domicilioLng = null;
  if (modalidad === 'domicilio') {
    const ubicacionDom = extraerUbicacionDomicilio(datos);
    domicilioLat = ubicacionDom.domicilioLat;
    domicilioLng = ubicacionDom.domicilioLng;
    domicilioDireccion = sanitizarTexto(datos.domicilioDireccion, 200);
    if (domicilioDireccion.length < 4) {
      if (domicilioLat !== null && domicilioLng !== null) {
        domicilioDireccion = `Ubicación en mapa (${domicilioLat.toFixed(5)}, ${domicilioLng.toFixed(5)})`;
      } else {
        throw new Error('Ingresa tu dirección o marca tu ubicación en el mapa para el servicio a domicilio.');
      }
    }
    domicilioDistanciaKm = Math.max(0, Math.min(30, Math.round((Number(datos.domicilioDistanciaKm) || 0) * 100) / 100));
    domicilioRecargo = calcularRecargoDomicilio(domicilioDistanciaKm);
    if (domicilioLat !== null && domicilioLng !== null) {
      notas = aplicarUbicacionEnNotas(notas, domicilioLat, domicilioLng);
    }
  }

  return {
    cliente,
    telefono,
    email,
    servicioId: servicio.id,
    fecha,
    hora,
    duracionMinutos,
    notas,
    modalidad,
    domicilioDireccion,
    domicilioDistanciaKm,
    domicilioRecargo,
    domicilioLat,
    domicilioLng
  };
}

/* ==========================================================================
 * ACCESO DEL BARBERO: PIN con SHA-256 + sal (Web Crypto) y rate-limiting
 * ========================================================================== */
const PIN_ITERACIONES = 10000;
const MAX_INTENTOS = 5;
const BLOQUEO_MS = 5 * 60 * 1000;
const RE_PIN = /^\d{4,8}$/;

const aHex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
async function sha256Hex(texto) {
  return aHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)));
}

// Algoritmo (idéntico en scripts/generar-pin-hash.mjs):
// h0 = SHA256(sal:pin); h(n) = SHA256(h(n-1):sal), n = 1..ITERACIONES-1
export async function calcularHashPin(pin, sal) {
  let h = await sha256Hex(`${sal}:${pin}`);
  for (let i = 1; i < PIN_ITERACIONES; i++) h = await sha256Hex(`${h}:${sal}`);
  return h;
}

export function generarSal() {
  return aHex(crypto.getRandomValues(new Uint8Array(16)).buffer);
}

function compararConstante(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// Credenciales: primero configuración externa (.env.example -> BARBERIA_CONFIG), luego primer uso
function obtenerCredencialPin() {
  const ext = globalThis.BARBERIA_CONFIG;
  if (ext && /^[0-9a-f]{32,}$/i.test(ext.pinSalt || '') && /^[0-9a-f]{64}$/i.test(ext.pinHash || '')) {
    return { sal: ext.pinSalt, hash: ext.pinHash.toLowerCase() };
  }
  try {
    const c = JSON.parse(localStorage.getItem(STORAGE_KEYS.PIN) || 'null');
    if (c && typeof c.sal === 'string' && /^[0-9a-f]{64}$/.test(c.hash || '')) return c;
  } catch (_) { /* credencial corrupta: se pedirá configurar de nuevo */ }
  return null;
}

export function pinConfigurado() {
  return obtenerCredencialPin() !== null;
}

export async function configurarPinBarbero(pin) {
  if (pinConfigurado()) throw new Error('El PIN ya está configurado.');
  if (!RE_PIN.test(pin) || /^(\d)\1+$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) {
    throw new Error('PIN débil: use de 4 a 8 dígitos, sin repetir ni secuencias.');
  }
  const sal = generarSal();
  const hash = await calcularHashPin(pin, sal);
  localStorage.setItem(STORAGE_KEYS.PIN, JSON.stringify({ sal, hash }));
}

function leerBloqueo() {
  try {
    const b = JSON.parse(localStorage.getItem(STORAGE_KEYS.INTENTOS) || '{}');
    return { fallos: Number(b.fallos) || 0, hasta: Number(b.hasta) || 0 };
  } catch (_) {
    return { fallos: 0, hasta: 0 };
  }
}

export function segundosBloqueoRestantes() {
  const { hasta } = leerBloqueo();
  return Math.max(0, Math.ceil((hasta - Date.now()) / 1000));
}

// Devuelve { ok, bloqueado, segundos, restantes }
export async function verificarPinBarbero(pinIngresado) {
  const seg = segundosBloqueoRestantes();
  if (seg > 0) return { ok: false, bloqueado: true, segundos: seg, restantes: 0 };

  const cred = obtenerCredencialPin();
  const pin = String(pinIngresado ?? '');
  const hash = cred && RE_PIN.test(pin) ? await calcularHashPin(pin, cred.sal) : null;
  if (cred && hash && compararConstante(hash, cred.hash)) {
    localStorage.removeItem(STORAGE_KEYS.INTENTOS);
    return { ok: true, bloqueado: false, segundos: 0, restantes: MAX_INTENTOS };
  }

  const estado = leerBloqueo();
  const fallos = (estado.hasta && estado.hasta <= Date.now() ? 0 : estado.fallos) + 1;
  if (fallos >= MAX_INTENTOS) {
    localStorage.setItem(STORAGE_KEYS.INTENTOS, JSON.stringify({ fallos: 0, hasta: Date.now() + BLOQUEO_MS }));
    return { ok: false, bloqueado: true, segundos: BLOQUEO_MS / 1000, restantes: 0 };
  }
  localStorage.setItem(STORAGE_KEYS.INTENTOS, JSON.stringify({ fallos, hasta: 0 }));
  return { ok: false, bloqueado: false, segundos: 0, restantes: MAX_INTENTOS - fallos };
}

export function guardarSesionBarbero(activa = true) {
  if (activa) {
    sessionStorage.setItem(STORAGE_KEYS.SESION_BARBERO, 'true');
  } else {
    sessionStorage.removeItem(STORAGE_KEYS.SESION_BARBERO);
  }
}

export function tieneSesionBarberoActiva() {
  return sessionStorage.getItem(STORAGE_KEYS.SESION_BARBERO) === 'true';
}

/**
 * Registra el Service Worker forzando verificación de actualizaciones y recarga limpia al cambiar de versión.
 */
export function registrarServiceWorkerActualizable() {
  if (!('serviceWorker' in navigator)) return;

  const hadController = Boolean(navigator.serviceWorker.controller);
  let recargando = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || recargando) return;
    recargando = true;
    window.location.reload();
  });

  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .then((registration) => {
      registration.update().catch(() => {});

      registration.addEventListener('updatefound', () => {
        const nuevo = registration.installing;
        if (!nuevo) return;
        nuevo.addEventListener('statechange', () => {
          if (nuevo.state === 'installed' && navigator.serviceWorker.controller) {
            // sw.js ejecuta skipWaiting(); controllerchange recargará la página limpiamente
          }
        });
      });

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          registration.update().catch(() => {});
        }
      });
    })
    .catch((err) => {
      console.log('ServiceWorker no disponible en este contexto:', err);
    });
}
