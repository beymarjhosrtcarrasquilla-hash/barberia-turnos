import { SUPABASE_CONFIG } from './config.js';
import { generarQRSvg } from './qr.js';
import {
  NEGOCIO_CONFIG,
  HORARIOS_CONFIG,
  HORARIO_SEMANAL_DEFAULT,
  obtenerServiciosCatalogo,
  buscarServicioPorId,
  cargarServiciosAsync,
  guardarServicioBarberoAsync,
  alternarActivoServicioAsync,
  esModoSupabase,
  cargarDisponibilidadFecha,
  obtenerReservasBarberoAsync,
  crearReservaManualBarberoAsync,
  actualizarReservaAsync,
  actualizarEstadoReservaAsync,
  eliminarReservaAsync,
  alternarBloqueoHoraAsync,
  alternarDiaCerradoAsync,
  tieneSesionBarberoSupabase,
  iniciarSesionBarberoSupabase,
  obtenerBarberoActualSupabase,
  cerrarSesionBarberoSupabase,
  obtenerPistaBarberoAsync,
  obtenerPerfilBarberoAsync,
  actualizarCuentaBarberoAsync,
  solicitarRestablecimientoPasswordAsync,
  procesarRecuperacionPasswordHashAsync,
  obtenerWhatsappActivo,
  sincronizarWhatsappActivoAsync,
  obtenerUrlPortalPorRol,
  obtenerEstadoBarberoAsync,
  cambiarEstadoBarberoAsync,
  obtenerVentanaColaPrioritaria,
  obtenerHorarioSemanal,
  obtenerHorarioDia,
  sincronizarHorarioSemanalAsync,
  guardarHorarioSemanalAsync,
  esHoraEnHorarioAtencion,
  horaAMinutos,
  formatearFechaISO,
  hoyLocalISO,
  normalizarFecha,
  normalizarEstadoReserva,
  normalizarTelefonoCO,
  obtenerClientesFielesLocal,
  sincronizarClientesFielesAsync,
  alternarClienteFielAsync,
  obtenerClientesManualesLocal,
  sincronizarClientesManualesAsync,
  guardarClienteManualAsync,
  formatearCOP,
  generarSlotsDisponibles,
  verificarPinBarbero,
  pinConfigurado,
  configurarPinBarbero,
  segundosBloqueoRestantes,
  escaparHTML,
  guardarSesionBarbero,
  inicializarContactoNegocio,
  construirUrlMapsDomicilio,
  limpiarUbicacionDeNotas,
  aplicarUbicacionEnNotas,
  inicializarModalSoporte,
  registrarServiceWorkerActualizable
} from './storage.js';

// Estado del panel del barbero
const LIMITE_RECIENTES = 4;
const estadoPanel = {
  fechaActual: hoyLocalISO(),
  alcance: 'dia', // 'dia' | 'todos'
  filtroEstado: 'todos', // 'todos', 'activos', 'completados', 'cancelados'
  mostrarTodas: true,
  tabActiva: 'agenda',
  periodoGanancias: 'dia',
  gananciasDia: hoyLocalISO(),
  gananciasSemanaRef: hoyLocalISO(),
  gananciasMes: hoyLocalISO().slice(0, 7),
  filtroClientes: 'todos',
  ordenClientes: 'ultima',
  busquedaClientes: '',
  clientesHistorialAbierto: new Set()
};
let turnosVisiblesActuales = [];
let todasReservasCache = [];
let idsConocidosReservas = new Set();
let primeraCargaReservas = true;
let realtimeWs = null;
let realtimeHeartbeat = null;
let pollingTimer = null;

// Elementos DOM de Autenticación
const authSection = document.getElementById('authSection');
const adminContent = document.getElementById('adminContent');
const supabaseAuthForm = document.getElementById('supabaseAuthForm');
const barberoEmail = document.getElementById('barberoEmail');
const barberoPassword = document.getElementById('barberoPassword');
const authMensaje = document.getElementById('authMensaje');
const authSubmitBtn = document.getElementById('authSubmitBtn');
const pinForm = document.getElementById('pinForm');
const pinInput = document.getElementById('pinInput');
const pinConfirmGroup = document.getElementById('pinConfirmGroup');
const pinConfirmInput = document.getElementById('pinConfirmInput');
const pinTitulo = document.getElementById('pinTitulo');
const pinSubtitulo = document.getElementById('pinSubtitulo');
const pinSubmitBtn = document.getElementById('pinSubmitBtn');
const pinMensaje = document.getElementById('pinMensaje');
let timerBloqueo = null;
const btnLogout = document.getElementById('btnLogout');

// Elementos de la Agenda
const fechaFiltroInput = document.getElementById('fechaFiltroInput');
const fechaTitulo = document.getElementById('fechaTitulo');
const btnDiaAnterior = document.getElementById('btnDiaAnterior');
const btnDiaSiguiente = document.getElementById('btnDiaSiguiente');
const btnHoy = document.getElementById('btnHoy');
const turnosList = document.getElementById('turnosList');
const turnosToggleWrap = document.getElementById('turnosToggleWrap');
const btnToggleTurnos = document.getElementById('btnToggleTurnos');
const turnosVacioMsg = document.getElementById('turnosVacioMsg');
const filtroAlcanceSelect = document.getElementById('filtroAlcanceSelect');
const filtroEstadoSelect = document.getElementById('filtroEstadoSelect');
const filtroPills = document.querySelectorAll('.filtro-pill');

// Solicitudes pendientes
const solicitudesSection = document.getElementById('solicitudesSection');
const solicitudesBadge = document.getElementById('solicitudesBadge');
const solicitudesList = document.getElementById('solicitudesList');
const solicitudesVacioMsg = document.getElementById('solicitudesVacioMsg');
const solicitudConfirmadaBanner = document.getElementById('solicitudConfirmadaBanner');

// Métricas
const metTotalTurnos = document.getElementById('metTotalTurnos');
const metIngresos = document.getElementById('metIngresos');
const metPendientes = document.getElementById('metPendientes');
const metCompletados = document.getElementById('metCompletados');

// Modal Nuevo Turno Manual
const btnNuevoTurnoManual = document.getElementById('btnNuevoTurnoManual');
const modalManual = document.getElementById('modalManual');
const formManual = document.getElementById('formManual');
const btnCerrarModalManual = document.getElementById('btnCerrarModalManual');
const manualServicioSelect = document.getElementById('manualServicioSelect');
const manualFechaInput = document.getElementById('manualFechaInput');
const manualHoraInput = document.getElementById('manualHoraInput');

// Bloqueo rápido de horarios
const bloqueoGrid = document.getElementById('bloqueoGrid');
const btnCerrarDia = document.getElementById('btnCerrarDia');
const bloqueoSubtitulo = document.getElementById('bloqueoSubtitulo');

/**
 * Inicialización
 */
document.addEventListener('DOMContentLoaded', async () => {
  estadoPanel.fechaActual = hoyLocalISO();
  const recuperoSesion = await procesarRecuperacionPasswordHashAsync().catch(() => false);
  await verificarAutenticacion();
  if (recuperoSesion) {
    mostrarToast('Recuperación verificada. Define tu nueva contraseña en Datos y Seguridad.', 'info');
  }
  configurarEventosAuth();
  configurarPestanasBarbero();
  configurarEventosAgenda();
  configurarEventosClientes();
  configurarEventosBloqueoColapsable();
  configurarEventosGanancias();
  configurarEventosServicios();
  configurarEventosModalEditarSolicitud();
  configurarEventosCuenta();
  configurarNotificacionesBarbero();
  configurarCompartirClientes();
  poblarSelectServiciosManual();
  inicializarContactoNegocio();
  inicializarModalSoporte({ defaultOrigen: 'barbero', onToast: mostrarToast });
  if (btnToggleTurnos) {
    btnToggleTurnos.addEventListener('click', () => {
      estadoPanel.mostrarTodas = !estadoPanel.mostrarTodas;
      cargarTurnos();
    });
  }
  const verificarCambioDia = () => {
    const hoy = hoyLocalISO();
    if (estadoPanel.fechaActual < hoy && estadoPanel.alcance === 'dia') {
      seleccionarFechaAgenda(hoy);
    } else {
      actualizarTextoFechaTitulo();
    }
  };
  window.addEventListener('focus', verificarCambioDia);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') verificarCambioDia();
  });
  registrarServiceWorker();
});

async function copiarTextoAlPortapapeles(texto) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(texto);
    return;
  }
  const tmp = document.createElement('textarea');
  tmp.value = texto;
  tmp.setAttribute('readonly', '');
  tmp.style.position = 'fixed';
  tmp.style.opacity = '0';
  document.body.appendChild(tmp);
  tmp.focus();
  tmp.select();
  tmp.setSelectionRange(0, texto.length);
  const copiado = document.execCommand('copy');
  document.body.removeChild(tmp);
  if (!copiado) throw new Error('execCommand copy failed');
}

function esBarberoQaActual() {
  const email = (obtenerBarberoActualSupabase()?.email || '').trim().toLowerCase();
  return email === 'barbero.prueba@frankbarber.local';
}

function obtenerUrlPortalClientesActual() {
  return obtenerUrlPortalPorRol(esBarberoQaActual() ? 'qa' : 'produccion');
}

function sincronizarEnlacesPortalCuenta() {
  const esQa = esBarberoQaActual();
  const urlClientes = obtenerUrlPortalClientesActual();
  const hrefLocal = esQa ? './index.html?modo=pruebas' : './index.html';

  const qaBanner = document.getElementById('qaBarberoBanner');
  if (qaBanner) qaBanner.hidden = !esQa;

  const linkHeader = document.getElementById('linkVolverClientes');
  if (linkHeader) linkHeader.href = hrefLocal;

  const linkFooter = document.getElementById('footerLinkClientes');
  if (linkFooter) linkFooter.href = hrefLocal;

  const btnPortalCuenta = document.getElementById('btnCuentaPortalCliente');
  if (btnPortalCuenta) btnPortalCuenta.href = urlClientes;

  const urlTexto = document.getElementById('cuentaPortalUrlTexto');
  if (urlTexto) urlTexto.textContent = urlClientes;
}

async function compartirEnlacePortalClientes() {
  const urlClientes = obtenerUrlPortalClientesActual();
  if (navigator.share) {
    try {
      await navigator.share({
        title: `${NEGOCIO_CONFIG.nombre} • Agenda tu turno`,
        text: `Reserva tu turno en línea en ${NEGOCIO_CONFIG.nombre}:`,
        url: urlClientes
      });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  try {
    await copiarTextoAlPortapapeles(urlClientes);
    mostrarToast('¡Link copiado! Pégalo en tu historia o chat', 'success');
  } catch {
    mostrarToast(`Copia este enlace: ${urlClientes}`, 'info');
  }
}

function configurarCompartirClientes() {
  const btnCopiar = document.getElementById('btnCopiarEnlace');
  if (!btnCopiar) return;

  const htmlOriginal = btnCopiar.innerHTML;
  const htmlCopiado = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  let timerFeedback = null;

  btnCopiar.addEventListener('click', async () => {
    const urlClientes = obtenerUrlPortalClientesActual();
    try {
      await copiarTextoAlPortapapeles(urlClientes);
      mostrarToast('¡Link copiado! Pégalo en tu historia o chat', 'success');
      btnCopiar.innerHTML = htmlCopiado;
      btnCopiar.classList.add('is-copied');
      clearTimeout(timerFeedback);
      timerFeedback = setTimeout(() => {
        btnCopiar.innerHTML = htmlOriginal;
        btnCopiar.classList.remove('is-copied');
      }, 2500);
    } catch {
      mostrarToast(`Copia este enlace: ${urlClientes}`, 'info');
    }
  });
}

let estadoBarberoActivo = true;
let estadoBarberoDesde = null;

/**
 * Control de acceso por PIN
 */
function actualizarCabeceraBarbero(autenticado) {
  const btnCopiar = document.getElementById('btnCopiarEnlace');
  const btnEstado = document.getElementById('btnEstadoBarbero');
  const btnHeaderCuenta = document.getElementById('btnHeaderCuenta');
  const bottomNav = document.getElementById('barberoBottomNav');
  if (btnCopiar) {
    btnCopiar.style.display = autenticado ? 'inline-flex' : 'none';
  }
  if (btnEstado) {
    btnEstado.style.display = autenticado ? 'inline-flex' : 'none';
  }
  if (btnHeaderCuenta) {
    btnHeaderCuenta.style.display = autenticado ? 'inline-flex' : 'none';
  }
  if (bottomNav) {
    bottomNav.style.display = autenticado ? 'flex' : 'none';
  }
  document.body.classList.toggle('has-bottom-nav', Boolean(autenticado));
  if (btnLogout) {
    btnLogout.style.display = autenticado ? 'inline-flex' : 'none';
  }
  const emailActivoEl = document.getElementById('barberoEmailActivo');
  if (emailActivoEl && autenticado) {
    const info = obtenerBarberoActualSupabase();
    emailActivoEl.textContent = info?.email ? `${info.email} • ${NEGOCIO_CONFIG.nombre}` : `Panel de gestión • ${NEGOCIO_CONFIG.nombre}`;
  }
}

async function verificarAutenticacion() {
  if (tieneSesionBarberoSupabase()) {
    authSection.style.display = 'none';
    adminContent.style.display = 'block';
    actualizarCabeceraBarbero(true);
    sincronizarEnlacesPortalCuenta();
    if (fechaFiltroInput) fechaFiltroInput.value = estadoPanel.fechaActual;
    actualizarTextoFechaTitulo();
    await sincronizarWhatsappActivoAsync();
    await Promise.all([
      cargarServiciosAsync({ incluirInactivos: true }),
      sincronizarHorarioSemanalAsync(),
      sincronizarClientesFielesAsync(),
      sincronizarClientesManualesAsync()
    ]);
    poblarSelectServiciosManual();
    renderizarServiciosBarbero();
    renderizarHorarioSemanalConfig();
    cargarDatosCuentaBarbero();
    await sincronizarEstadoBarberoPanel();
    await cargarTurnos();
    iniciarNotificacionesTiempoReal();
  } else {
    detenerNotificacionesTiempoReal();
    primeraCargaReservas = true;
    idsConocidosReservas.clear();
    sincronizarEnlacesPortalCuenta();
    authSection.style.display = 'block';
    adminContent.style.display = 'none';
    actualizarCabeceraBarbero(false);
    if (esModoSupabase()) {
      if (pinForm) pinForm.style.display = 'none';
      if (supabaseAuthForm) supabaseAuthForm.style.display = 'block';
      if (authMensaje) authMensaje.textContent = '';
      if (barberoEmail) barberoEmail.focus();
    } else {
      if (supabaseAuthForm) supabaseAuthForm.style.display = 'none';
      if (pinForm) pinForm.style.display = 'block';
      pinInput.focus();
    }
  }
}

function esc(v) { return escaparHTML(v); }

function prepararModoPin() {
  const configurado = pinConfigurado();
  pinConfirmGroup.style.display = configurado ? 'none' : 'block';
  pinConfirmInput.required = !configurado;
  pinTitulo.textContent = configurado ? 'Acceso Privado' : 'Configurar PIN del barbero';
  pinSubtitulo.textContent = configurado
    ? 'Ingresa el PIN para gestionar los turnos.'
    : 'Primer uso: define un PIN de 4 a 8 dígitos (no secuencias ni repetidos).';
  pinSubmitBtn.textContent = configurado ? 'Ingresar' : 'Guardar PIN e ingresar';
}

function actualizarCuentaBloqueo() {
  const seg = segundosBloqueoRestantes();
  const bloqueado = seg > 0;
  pinInput.disabled = bloqueado;
  pinSubmitBtn.disabled = bloqueado;
  if (bloqueado) {
    const m = Math.floor(seg / 60);
    pinMensaje.textContent = `Demasiados intentos. Reintenta en ${m}:${String(seg % 60).padStart(2, '0')} min.`;
    clearTimeout(timerBloqueo);
    timerBloqueo = setTimeout(actualizarCuentaBloqueo, 1000);
  } else if (pinMensaje.dataset.bloqueo === '1' || pinMensaje.textContent.startsWith('Demasiados')) {
    pinMensaje.textContent = '';
  }
  pinMensaje.dataset.bloqueo = bloqueado ? '1' : '0';
}

function configurarTogglePassword(inputEl, btnEl) {
  if (!inputEl || !btnEl) return;
  if (btnEl.dataset.toggleBound === '1') return;
  btnEl.dataset.toggleBound = '1';
  const eyeOpen = btnEl.querySelector('.icon-eye-open');
  const eyeClosed = btnEl.querySelector('.icon-eye-closed');
  const aplicarEstado = (visible) => {
    inputEl.type = visible ? 'text' : 'password';
    const label = visible ? 'Ocultar contraseña' : 'Mostrar contraseña';
    btnEl.setAttribute('aria-label', label);
    btnEl.setAttribute('title', label);
    btnEl.setAttribute('aria-pressed', visible ? 'true' : 'false');
    if (eyeOpen) {
      eyeOpen.hidden = visible;
      eyeOpen.style.display = visible ? 'none' : 'block';
    }
    if (eyeClosed) {
      eyeClosed.hidden = !visible;
      eyeClosed.style.display = visible ? 'block' : 'none';
    }
  };
  aplicarEstado(false);
  btnEl.addEventListener('click', (e) => {
    e.preventDefault();
    aplicarEstado(inputEl.type === 'password');
  });
}

function configurarEventosAuth() {
  configurarTogglePassword(barberoPassword, document.getElementById('btnTogglePassword'));
  configurarTogglePassword(
    document.getElementById('cuentaPasswordNueva'),
    document.getElementById('btnToggleCuentaPassword')
  );

  if (esModoSupabase()) {
    if (pinTitulo) pinTitulo.textContent = 'Bienvenido, Frank';
    if (pinSubtitulo) pinSubtitulo.textContent = 'Inicia sesión con tu correo y contraseña autorizados.';
    if (supabaseAuthForm) {
      supabaseAuthForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (authMensaje) authMensaje.textContent = '';
        const email = (barberoEmail?.value || '').trim();
        const password = barberoPassword?.value || '';
        if (barberoEmail) barberoEmail.value = email;
        if (authSubmitBtn) authSubmitBtn.disabled = true;
        try {
          await iniciarSesionBarberoSupabase(email, password);
          barberoPassword.value = '';
          if (barberoPassword.type !== 'password') {
            document.getElementById('btnTogglePassword')?.click();
          }
          await verificarAutenticacion();
          mostrarToast('¡Bienvenido, Frank! Sesión iniciada.', 'success');
        } catch (err) {
          if (authMensaje) authMensaje.textContent = err.message || 'No se pudo iniciar sesión.';
          mostrarToast(err.message || 'No se pudo iniciar sesión.', 'error');
        } finally {
          if (authSubmitBtn) authSubmitBtn.disabled = false;
        }
      });
    }

    const btnRecordar = document.getElementById('btnRecordarPassword');
    const pistaBox = document.getElementById('pistaPasswordBox');
    const pistaTexto = document.getElementById('pistaPasswordTexto');
    const btnResetEmail = document.getElementById('btnResetPasswordEmail');

    if (btnRecordar && pistaBox && pistaTexto) {
      btnRecordar.addEventListener('click', async () => {
        const email = barberoEmail?.value.trim() || '';
        if (!email) {
          mostrarToast('Escribe primero tu correo electrónico para consultar tu pista.', 'info');
          if (barberoEmail) barberoEmail.focus();
          return;
        }
        btnRecordar.disabled = true;
        try {
          const pista = await obtenerPistaBarberoAsync(email);
          pistaBox.hidden = false;
          pistaTexto.textContent = pista
            ? `Pista configurada: "${pista}"`
            : 'No has configurado una pista personal aún. Puedes solicitar un enlace de restablecimiento a tu correo.';
        } catch (err) {
          mostrarToast(err.message || 'No se pudo consultar la pista.', 'error');
        } finally {
          btnRecordar.disabled = false;
        }
      });
    }

    if (btnResetEmail) {
      btnResetEmail.addEventListener('click', async () => {
        const email = barberoEmail?.value.trim() || '';
        if (!email) {
          mostrarToast('Escribe tu correo electrónico primero.', 'error');
          return;
        }
        btnResetEmail.disabled = true;
        try {
          await solicitarRestablecimientoPasswordAsync(email);
          mostrarToast('Enlace de recuperación enviado a tu correo.', 'success');
        } catch (err) {
          mostrarToast(err.message || 'No se pudo enviar el correo de recuperación.', 'error');
        } finally {
          btnResetEmail.disabled = false;
        }
      });
    }
  } else {
    prepararModoPin();
    actualizarCuentaBloqueo();

    pinForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const pin = pinInput.value.trim();
      try {
        if (!pinConfigurado()) {
          if (pin !== pinConfirmInput.value.trim()) {
            mostrarToast('Los PIN no coinciden.', 'error');
            return;
          }
          await configurarPinBarbero(pin);
          prepararModoPin();
        }
        const r = await verificarPinBarbero(pin);
        pinInput.value = '';
        pinConfirmInput.value = '';
        if (r.ok) {
          guardarSesionBarbero(true);
          verificarAutenticacion();
          mostrarToast('Sesión iniciada correctamente.', 'success');
        } else if (r.bloqueado) {
          actualizarCuentaBloqueo();
          mostrarToast('Acceso bloqueado temporalmente por intentos fallidos.', 'error');
        } else {
          mostrarToast(`PIN incorrecto. Intentos restantes: ${r.restantes}.`, 'error');
          pinInput.focus();
        }
      } catch (err) {
        mostrarToast(err.message, 'error');
      }
    });
  }

  btnLogout.addEventListener('click', cerrarSesionPanel);
}

async function cerrarSesionPanel() {
  await cerrarSesionBarberoSupabase();
  verificarAutenticacion();
  mostrarToast('Sesión cerrada.', 'info');
}

function aplicarAlcanceTurnos(nuevoAlcance) {
  estadoPanel.alcance = nuevoAlcance === 'todos' ? 'todos' : 'dia';
  if (filtroAlcanceSelect) filtroAlcanceSelect.value = estadoPanel.alcance;
  actualizarTextoFechaTitulo();
  cargarTurnos();
}

function aplicarFiltroEstado(nuevoFiltro) {
  estadoPanel.filtroEstado = nuevoFiltro || 'todos';
  if (filtroEstadoSelect) filtroEstadoSelect.value = estadoPanel.filtroEstado;
  filtroPills.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.filtro === estadoPanel.filtroEstado);
  });
  cargarTurnos();
}

function seleccionarFechaAgenda(nuevaFecha) {
  const fechaNorm = normalizarFecha(nuevaFecha);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaNorm)) {
    if (fechaFiltroInput) fechaFiltroInput.value = estadoPanel.fechaActual;
    return false;
  }
  estadoPanel.fechaActual = fechaNorm;
  estadoPanel.alcance = 'dia';
  if (filtroAlcanceSelect) filtroAlcanceSelect.value = 'dia';
  if (fechaFiltroInput && fechaFiltroInput.value !== fechaNorm) {
    fechaFiltroInput.value = fechaNorm;
  }
  actualizarTextoFechaTitulo();
  cargarTurnos();
  return true;
}

/**
 * Configuración de controles de la agenda
 */
function configurarEventosAgenda() {
  if (filtroAlcanceSelect) filtroAlcanceSelect.value = estadoPanel.alcance;
  fechaFiltroInput.value = estadoPanel.fechaActual;
  actualizarTextoFechaTitulo();

  fechaFiltroInput.addEventListener('change', (e) => {
    seleccionarFechaAgenda(e.target.value);
  });

  fechaFiltroInput.addEventListener('input', (e) => {
    const val = normalizarFecha(e.target.value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(val) && (val !== estadoPanel.fechaActual || estadoPanel.alcance !== 'dia')) {
      seleccionarFechaAgenda(val);
    }
  });

  btnDiaAnterior.addEventListener('click', () => {
    cambiarDia(-1);
  });

  btnDiaSiguiente.addEventListener('click', () => {
    cambiarDia(1);
  });

  if (btnHoy) {
    btnHoy.addEventListener('click', () => {
      seleccionarFechaAgenda(hoyLocalISO());
    });
  }

  if (filtroAlcanceSelect) {
    filtroAlcanceSelect.addEventListener('change', (e) => {
      aplicarAlcanceTurnos(e.target.value);
    });
  }

  filtroEstadoSelect.addEventListener('change', (e) => {
    aplicarFiltroEstado(e.target.value);
  });

  filtroPills.forEach(btn => {
    btn.addEventListener('click', () => {
      aplicarFiltroEstado(btn.dataset.filtro);
    });
  });

  // Modal Turno Manual
  const sincronizarLimiteHoraManual = (fecha) => {
    if (!manualHoraInput) return;
    const cfg = obtenerHorarioDia(fecha);
    if (cfg && cfg.activo) {
      manualHoraInput.min = cfg.apertura;
      manualHoraInput.max = cfg.cierre;
      if (manualHoraInput.value && (manualHoraInput.value < cfg.apertura || manualHoraInput.value > cfg.cierre)) {
        manualHoraInput.value = cfg.apertura;
      }
    } else {
      manualHoraInput.min = HORARIOS_CONFIG.apertura;
      manualHoraInput.max = HORARIOS_CONFIG.cierreFlexible;
    }
  };

  if (manualFechaInput) {
    manualFechaInput.addEventListener('change', () => sincronizarLimiteHoraManual(manualFechaInput.value));
  }

  btnNuevoTurnoManual.addEventListener('click', () => {
    manualFechaInput.value = estadoPanel.fechaActual;
    sincronizarLimiteHoraManual(estadoPanel.fechaActual);
    modalManual.classList.add('active');
  });

  btnCerrarModalManual.addEventListener('click', () => {
    modalManual.classList.remove('active');
  });
  modalManual.addEventListener('click', (e) => {
    if (e.target === modalManual) modalManual.classList.remove('active');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalManual.classList.contains('active')) {
      modalManual.classList.remove('active');
    }
  });

  formManual.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cliente = document.getElementById('manualCliente').value.trim();
    const telefono = document.getElementById('manualTelefono').value.trim();
    const servicioId = manualServicioSelect.value;
    const fecha = manualFechaInput.value;
    const hora = manualHoraInput.value;
    const notas = document.getElementById('manualNotas').value.trim();

    const cfgDia = obtenerHorarioDia(fecha);
    if (!cfgDia.activo) {
      mostrarToast('Ese día está marcado como cerrado en el horario semanal.', 'error');
      return;
    }
    if (!esHoraEnHorarioAtencion(hora, fecha)) {
      mostrarToast(`La hora debe estar dentro del horario configurado para ese día (${cfgDia.apertura} a ${cfgDia.cierre}).`, 'error');
      return;
    }

    try {
      await crearReservaManualBarberoAsync({
        cliente,
        telefono,
        servicioId,
        fecha,
        hora,
        notas: notas ? `[Manual Barbero] ${notas}` : '[Agendado en local]'
      });

      mostrarToast(`Turno registrado para ${cliente} el ${fecha} a las ${hora} hs.`, 'success');
      formManual.reset();
      modalManual.classList.remove('active');
      const fechaTurno = normalizarFecha(fecha);
      if (estadoPanel.alcance === 'dia' && /^\d{4}-\d{2}-\d{2}$/.test(fechaTurno) && fechaTurno !== estadoPanel.fechaActual) {
        seleccionarFechaAgenda(fechaTurno);
      } else {
        await cargarTurnos();
      }
    } catch (err) {
      mostrarToast(err.message, 'error');
    }
  });

}

function cambiarDia(offset) {
  const d = new Date(estadoPanel.fechaActual + 'T12:00:00');
  d.setDate(d.getDate() + offset);
  seleccionarFechaAgenda(hoyLocalISO(d));
}

function actualizarTextoFechaTitulo() {
  const [anio, mes, dia] = estadoPanel.fechaActual.split('-');
  const hoyISO = hoyLocalISO();
  const esHoy = estadoPanel.fechaActual === hoyISO;

  if (estadoPanel.alcance === 'todos') {
    fechaTitulo.textContent = 'Todos los turnos registrados';
  } else {
    fechaTitulo.textContent = esHoy
      ? `Agenda de Hoy (${dia}/${mes}/${anio})`
      : `Agenda del ${dia}/${mes}/${anio}`;
  }

  if (btnHoy) {
    btnHoy.textContent = esHoy ? 'Hoy ✓' : 'Ir a Hoy';
    btnHoy.classList.toggle('is-today', esHoy);
    btnHoy.classList.toggle('is-not-today', !esHoy);
    btnHoy.title = esHoy ? 'Estás viendo la agenda de hoy' : 'Volver a la agenda de hoy';
    btnHoy.setAttribute('aria-pressed', esHoy ? 'true' : 'false');
  }
}

/**
 * Carga y renderiza los turnos del día
 */
async function cargarTurnos() {
  let todas = [];
  let disp = { diaCerrado: false, horasBloqueadas: [] };
  const fechaObjetivo = normalizarFecha(estadoPanel.fechaActual);
  const [resReservas, resDisp] = await Promise.allSettled([
    obtenerReservasBarberoAsync(null),
    cargarDisponibilidadFecha(fechaObjetivo)
  ]);
  if (resReservas.status === 'fulfilled' && Array.isArray(resReservas.value)) {
    todas = resReservas.value;
  } else if (resReservas.status === 'rejected') {
    mostrarToast(resReservas.reason?.message || 'No se pudieron cargar los turnos.', 'error');
  }
  if (resDisp.status === 'fulfilled' && resDisp.value) {
    disp = resDisp.value;
  }

  const normalizadas = todas.map((r) => ({
    ...r,
    fecha: normalizarFecha(r.fecha),
    estado: normalizarEstadoReserva(r.estado)
  }));
  todasReservasCache = normalizadas;

  // Detectar nuevos turnos pendientes respecto a la carga anterior
  if (!primeraCargaReservas) {
    const nuevas = normalizadas.filter((r) => !idsConocidosReservas.has(r.id) && r.estado === 'pendiente');
    if (nuevas.length > 0) {
      nuevas.forEach((n) => notificarNuevoTurno(n));
    }
  }
  primeraCargaReservas = false;
  idsConocidosReservas = new Set(normalizadas.map((r) => r.id));

  const esPendiente = (r) => r.estado === 'pendiente';
  const todasDelDia = normalizadas.filter(r => r.fecha === fechaObjetivo);
  const reservasDia = todasDelDia.filter(r => !esPendiente(r));
  const reservasBase = estadoPanel.alcance === 'todos'
    ? normalizadas.filter(r => !esPendiente(r))
    : reservasDia;
  const solicitudesPendientes = normalizadas
    .filter(esPendiente)
    .sort((a, b) => {
      const pa = esTurnoColaPrioritaria(a) ? 1 : 0;
      const pb = esTurnoColaPrioritaria(b) ? 1 : 0;
      return (pb - pa) || a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora);
    });

  renderizarBloqueos(todasDelDia, disp);
  renderizarSolicitudesPendientes(solicitudesPendientes);

  // Calcular métricas del día (independiente de los filtros)
  actualizarMetricas(reservasDia);
  if (estadoPanel.tabActiva === 'clientes') {
    renderizarClientes();
  }
  if (estadoPanel.tabActiva === 'ganancias') {
    renderizarGanancias();
  }

  // Aplicar filtro de estado o modalidad
  let filtradas = reservasBase;
  if (estadoPanel.filtroEstado === 'activos') {
    filtradas = reservasBase.filter(r => r.estado !== 'completado' && r.estado !== 'cancelado');
  } else if (estadoPanel.filtroEstado === 'completados') {
    filtradas = reservasBase.filter(r => r.estado === 'completado');
  } else if (estadoPanel.filtroEstado === 'cancelados') {
    filtradas = reservasBase.filter(r => r.estado === 'cancelado');
  } else if (estadoPanel.filtroEstado === 'domicilio') {
    filtradas = reservasBase.filter(r => r.modalidad === 'domicilio');
  } else if (estadoPanel.filtroEstado === 'sin_domicilio') {
    filtradas = reservasBase.filter(r => r.modalidad !== 'domicilio');
  }

  // Ordenar colocando primero cola prioritaria y luego cronológicamente
  filtradas.sort((a, b) => {
    const pa = esTurnoColaPrioritaria(a) ? 1 : 0;
    const pb = esTurnoColaPrioritaria(b) ? 1 : 0;
    return (pb - pa) || a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora);
  });

  if (estadoPanel.alcance === 'todos') {
    fechaTitulo.textContent = `Todos los turnos (${filtradas.length})`;
  }

  const vacioTitulo = turnosVacioMsg?.querySelector('h3');
  if (vacioTitulo) {
    vacioTitulo.textContent = estadoPanel.alcance === 'todos'
      ? 'Sin turnos registrados'
      : 'Sin turnos para esta fecha';
  }

  renderizarListaTurnos(filtradas);
}

/**
 * Actualiza las tarjetas numéricas de resumen
 */
function actualizarMetricas(reservasDia) {
  const total = reservasDia.length;
  const completados = reservasDia.filter(r => r.estado === 'completado').length;
  const cancelados = reservasDia.filter(r => r.estado === 'cancelado').length;
  const pendientes = total - completados - cancelados;

  const cajaDelDia = reservasDia
    .filter(r => r.estado === 'completado')
    .reduce((sum, r) => sum + (Number(r.precio) || 0) + (Number(r.domicilioRecargo) || 0), 0);

  metTotalTurnos.textContent = total;
  metPendientes.textContent = pendientes;
  metCompletados.textContent = completados;
  metIngresos.textContent = formatearCOP(cajaDelDia);
}

function normalizarTelefonoWhatsApp(telefono) {
  const digits = String(telefono || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 && digits.startsWith('3')) return `57${digits}`;
  return digits;
}

function formatearEtiquetaFechaSolicitud(fechaISO) {
  const hoyISO = hoyLocalISO();
  const manana = new Date(`${hoyISO}T12:00:00`);
  manana.setDate(manana.getDate() + 1);
  const mananaISO = hoyLocalISO(manana);
  if (fechaISO === hoyISO) return `Hoy (${fechaISO})`;
  if (fechaISO === mananaISO) return `Mañana (${fechaISO})`;
  return fechaISO;
}

function construirUrlsWhatsAppSolicitud(cliente, telefono, fecha, hora) {
  const telWa = normalizarTelefonoWhatsApp(telefono);
  if (!telWa) return { waConsultarUrl: '', waConfirmarUrl: '' };
  const msgConsultar = `¡Hola ${cliente}! Vi tu solicitud para FrankBarber (${fecha}). ¿Te parece bien a las ${hora}? Avísame para dejarte el espacio listo.`;
  const msgConfirmar = `¡Hola ${cliente}! Tu cita en FrankBarber para ${fecha} a las ${hora} ha sido confirmada. ¡Ya te esperamos!`;
  return {
    waConsultarUrl: `https://wa.me/${telWa}?text=${encodeURIComponent(msgConsultar)}`,
    waConfirmarUrl: `https://wa.me/${telWa}?text=${encodeURIComponent(msgConfirmar)}`
  };
}

function mostrarBannerConfirmacionSolicitud({ cliente, telefono, fecha, hora }) {
  if (!solicitudConfirmadaBanner) return;
  const fechaNorm = normalizarFecha(fecha);
  const mostrarVerEnAgenda = estadoPanel.alcance !== 'dia' || fechaNorm !== estadoPanel.fechaActual;
  const { waConsultarUrl, waConfirmarUrl } = construirUrlsWhatsAppSolicitud(cliente, telefono, fechaNorm, hora);
  solicitudConfirmadaBanner.innerHTML = `
    <div class="solicitud-confirmada-texto">
      ✅ Cita de <strong>${esc(cliente)}</strong> confirmada para <strong>${esc(formatearEtiquetaFechaSolicitud(fechaNorm))}</strong> a las <strong>${esc(hora)}</strong>.
    </div>
    <div class="solicitud-confirmada-acciones">
      ${mostrarVerEnAgenda ? `
        <button type="button" class="nav-btn action-btn" data-ver-fecha="${esc(fechaNorm)}">
          📅 Ver en agenda
        </button>
      ` : ''}
      ${waConsultarUrl ? `
        <a href="${esc(waConsultarUrl)}" target="_blank" rel="noopener noreferrer" class="nav-btn action-btn action-whatsapp-alt">
          💬 ¿Te parece bien?
        </a>
      ` : ''}
      ${waConfirmarUrl ? `
        <a href="${esc(waConfirmarUrl)}" target="_blank" rel="noopener noreferrer" class="nav-btn action-btn action-whatsapp">
          💬 Enviar confirmación
        </a>
      ` : ''}
      <button type="button" class="nav-btn action-btn" data-cerrar-banner="1" title="Cerrar aviso">✕</button>
    </div>
  `;
  solicitudConfirmadaBanner.style.display = 'flex';
  const btnVerFecha = solicitudConfirmadaBanner.querySelector('[data-ver-fecha]');
  if (btnVerFecha) {
    btnVerFecha.addEventListener('click', () => {
      seleccionarFechaAgenda(btnVerFecha.dataset.verFecha);
      if (typeof window.__activarPestanaBarbero === 'function') {
        window.__activarPestanaBarbero('agenda');
      }
      fechaTitulo?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
  const btnCerrar = solicitudConfirmadaBanner.querySelector('[data-cerrar-banner="1"]');
  if (btnCerrar) {
    btnCerrar.addEventListener('click', () => {
      solicitudConfirmadaBanner.style.display = 'none';
    });
  }
}

/**
 * Renderiza la sección de solicitudes pendientes debajo de la agenda
 */
let solicitudEnEdicion = null;

function abrirModalEditarSolicitud(solicitud) {
  const modal = document.getElementById('modalEditarSolicitud');
  const tituloEl = document.getElementById('modalEditarSolTitulo');
  const resumenEl = document.getElementById('editSolResumen');
  const idInput = document.getElementById('editSolId');
  const fechaInput = document.getElementById('editSolFecha');
  const horaInput = document.getElementById('editSolHora');
  const durInput = document.getElementById('editSolDuracion');
  const notasInput = document.getElementById('editSolNotas');
  if (!modal || !solicitud) return;

  solicitudEnEdicion = solicitud;
  if (tituloEl) {
    tituloEl.textContent = solicitud.estado === 'pendiente'
      ? 'Editar solicitud de turno'
      : 'Editar horario del turno';
  }
  if (idInput) idInput.value = String(solicitud.id || '');
  if (resumenEl) {
    resumenEl.textContent = `${solicitud.cliente} · ${solicitud.servicioNombre || 'Servicio'}`;
  }
  if (fechaInput) fechaInput.value = normalizarFecha(solicitud.fecha) || hoyLocalISO();
  if (horaInput) horaInput.value = String(solicitud.hora || '09:00').slice(0, 5);
  if (durInput) durInput.value = String(Number(solicitud.duracionMinutos) || 30);
  if (notasInput) notasInput.value = limpiarUbicacionDeNotas(solicitud.notas || '');

  modal.classList.add('active');
  setTimeout(() => fechaInput?.focus(), 60);
}

function cerrarModalEditarSolicitud() {
  const modal = document.getElementById('modalEditarSolicitud');
  if (modal) modal.classList.remove('active');
  solicitudEnEdicion = null;
}

function leerFormularioEditarSolicitud() {
  const fecha = normalizarFecha(document.getElementById('editSolFecha')?.value || '');
  const hora = String(document.getElementById('editSolHora')?.value || '').slice(0, 5);
  const duracionMinutos = Math.max(10, Math.min(180, Number(document.getElementById('editSolDuracion')?.value) || 30));
  const notasRaw = String(document.getElementById('editSolNotas')?.value || '').trim();
  const notas = solicitudEnEdicion?.modalidad === 'domicilio'
    && solicitudEnEdicion?.domicilioLat !== null
    && solicitudEnEdicion?.domicilioLng !== null
    ? aplicarUbicacionEnNotas(notasRaw, solicitudEnEdicion.domicilioLat, solicitudEnEdicion.domicilioLng)
    : notasRaw;
  return { fecha, hora, duracionMinutos, notas };
}

function configurarEventosModalEditarSolicitud() {
  const modal = document.getElementById('modalEditarSolicitud');
  const form = document.getElementById('formEditarSolicitud');
  const btnCerrar = document.getElementById('btnCerrarModalEditarSol');
  const btnPreguntar = document.getElementById('btnEditSolPreguntar');
  const btnConfirmar = document.getElementById('btnEditSolConfirmar');
  if (!modal || !form) return;

  if (btnCerrar) btnCerrar.addEventListener('click', cerrarModalEditarSolicitud);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) cerrarModalEditarSolicitud();
  });

  if (btnPreguntar) {
    btnPreguntar.addEventListener('click', async () => {
      if (!solicitudEnEdicion) return;
      const { fecha, hora, duracionMinutos, notas } = leerFormularioEditarSolicitud();
      if (!/^\d{2}:\d{2}$/.test(hora) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
        mostrarToast('Ingresa una fecha y hora válidas antes de consultar al cliente.', 'error');
        return;
      }
      const { waConsultarUrl } = construirUrlsWhatsAppSolicitud(
        solicitudEnEdicion.cliente,
        solicitudEnEdicion.telefono,
        fecha,
        hora
      );
      if (!waConsultarUrl) {
        mostrarToast('Este cliente no tiene un número de WhatsApp válido registrado.', 'error');
        return;
      }
      btnPreguntar.disabled = true;
      const estadoDestino = solicitudEnEdicion.estado === 'confirmado' ? 'confirmado' : 'pendiente';
      try {
        await actualizarReservaAsync(solicitudEnEdicion.id, {
          estado: estadoDestino,
          fecha,
          hora,
          duracionMinutos,
          notas
        });
        window.open(waConsultarUrl, '_blank', 'noopener,noreferrer');
        cerrarModalEditarSolicitud();
        mostrarToast('Propuesta de horario guardada y abierta en WhatsApp.', 'info');
        await cargarTurnos();
      } catch (err) {
        mostrarToast(err.message, 'error');
      } finally {
        btnPreguntar.disabled = false;
      }
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!solicitudEnEdicion) return;
    const { fecha, hora, duracionMinutos, notas } = leerFormularioEditarSolicitud();
    if (!/^\d{2}:\d{2}$/.test(hora) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      mostrarToast('Ingresa una fecha y hora válidas antes de confirmar.', 'error');
      return;
    }
    const solActual = solicitudEnEdicion;
    if (btnConfirmar) btnConfirmar.disabled = true;
    try {
      await actualizarReservaAsync(solActual.id, {
        estado: 'confirmado',
        fecha,
        hora,
        duracionMinutos,
        notas
      });
      cerrarModalEditarSolicitud();
      mostrarToast(`Cita de ${solActual.cliente} confirmada para ${fecha} a las ${hora}.`, 'success');
      mostrarBannerConfirmacionSolicitud({
        cliente: solActual.cliente,
        telefono: solActual.telefono,
        fecha,
        hora
      });
      await cargarTurnos();
    } catch (err) {
      mostrarToast(err.message, 'error');
    } finally {
      if (btnConfirmar) btnConfirmar.disabled = false;
    }
  });
}

function renderizarSolicitudesPendientes(solicitudes) {
  if (!solicitudesSection || !solicitudesList) return;

  const total = solicitudes.length;
  if (solicitudesBadge) {
    solicitudesBadge.textContent = String(total);
    solicitudesBadge.classList.toggle('is-empty', total === 0);
  }
  const bottomBadge = document.getElementById('bottomNavSolicitudesBadge');
  if (bottomBadge) {
    bottomBadge.textContent = total > 99 ? '99+' : String(total);
    bottomBadge.style.display = total > 0 ? 'inline-flex' : 'none';
  }

  solicitudesList.innerHTML = '';
  if (total === 0) {
    if (solicitudesVacioMsg) solicitudesVacioMsg.style.display = 'block';
    return;
  }
  if (solicitudesVacioMsg) solicitudesVacioMsg.style.display = 'none';

  solicitudes.forEach(s => {
    const card = document.createElement('div');
    card.className = 'solicitud-card';
    const fechaLabel = formatearEtiquetaFechaSolicitud(s.fecha);
    const esPrioritario = esTurnoColaPrioritaria(s);
    const esDomicilio = s.modalidad === 'domicilio';
    const totalSolicitud = (Number(s.precio) || 0) + (esDomicilio ? (Number(s.domicilioRecargo) || 0) : 0);
    const mapsUrl = esDomicilio ? construirUrlMapsDomicilio(s) : '';
    const conflictoConfirmado = todasReservasCache.find((r) =>
      r.id !== s.id
      && r.fecha === s.fecha
      && r.hora === s.hora
      && (r.estado === 'confirmado' || r.estado === 'completado')
    );
    const otrasPendientes = solicitudes.filter((r) =>
      r.id !== s.id
      && r.fecha === s.fecha
      && r.hora === s.hora
    ).length;
    const avisoConflictoHtml = conflictoConfirmado
      ? `<p class="solicitud-conflicto is-ocupado">⚠️ Ya tienes un turno confirmado a esta hora (${esc(conflictoConfirmado.cliente)}). Edita la hora o rechaza esta solicitud.</p>`
      : (otrasPendientes > 0
        ? `<p class="solicitud-conflicto is-compitiendo">ℹ️ Hay ${otrasPendientes + 1} solicitudes pendientes para esta hora; el cupo se bloqueará solo al confirmar una.</p>`
        : '');

    card.innerHTML = `
      <div class="solicitud-info">
        <div class="solicitud-top">
          <span class="solicitud-cliente">${esc(s.cliente)}</span>
          <span class="tag-badge pendiente">pendiente</span>
          ${esDomicilio ? '<span class="tag-badge domicilio">🛵 Domicilio</span>' : ''}
          ${esPrioritario ? '<span class="tag-badge prioridad">⏳ En espera (turno inactivo)</span>' : ''}
          <span class="solicitud-fecha-badge">📅 ${esc(fechaLabel)} · ⏰ ${esc(s.hora)}</span>
        </div>
        <div class="solicitud-meta">
          <span>✂️ ${esc(s.servicioNombre)} (${esc(formatearCOP(totalSolicitud))} · ${esc(s.duracionMinutos || 30)} min)</span> ·
          <span>📞 ${esc(s.telefono)}</span>
        </div>
        ${esDomicilio && s.domicilioDireccion ? `<p class="solicitud-nota">📍 ${esc(s.domicilioDireccion)} (${Number(s.domicilioDistanciaKm || 0).toFixed(1)} km · +${esc(formatearCOP(s.domicilioRecargo || 0))})</p>` : ''}
        ${limpiarUbicacionDeNotas(s.notas) ? `<p class="solicitud-nota">${esc(limpiarUbicacionDeNotas(s.notas))}</p>` : ''}
        ${avisoConflictoHtml}
      </div>

      <div class="solicitud-actions">
        ${mapsUrl ? `
          <a href="${esc(mapsUrl)}" target="_blank" rel="noopener noreferrer" class="nav-btn action-btn action-maps" title="Abrir ubicación del domicilio en Google Maps">
            📍 Ver en Maps
          </a>
        ` : ''}
        <button type="button" class="nav-btn action-btn btn-solicitud-confirmar" data-sol-action="confirmar">
          ✓ Confirmar
        </button>
        <button type="button" class="nav-btn action-btn btn-solicitud-editar" data-sol-action="editar">
          ✏️ Editar turno
        </button>
        <button type="button" class="nav-btn action-btn btn-solicitud-rechazar" data-sol-action="rechazar">
          ✕ Rechazar
        </button>
      </div>
    `;

    const btnConfirmar = card.querySelector('[data-sol-action="confirmar"]');
    if (btnConfirmar) {
      btnConfirmar.addEventListener('click', async () => {
        btnConfirmar.disabled = true;
        try {
          await actualizarReservaAsync(s.id, {
            estado: 'confirmado',
            fecha: s.fecha,
            hora: s.hora,
            duracionMinutos: Number(s.duracionMinutos) || 30,
            notas: s.notas
          });
          mostrarToast(`Cita de ${s.cliente} confirmada para ${s.fecha} a las ${s.hora}.`, 'success');
          mostrarBannerConfirmacionSolicitud({ cliente: s.cliente, telefono: s.telefono, fecha: s.fecha, hora: s.hora });
          await cargarTurnos();
        } catch (err) {
          btnConfirmar.disabled = false;
          mostrarToast(err.message, 'error');
        }
      });
    }

    const btnEditar = card.querySelector('[data-sol-action="editar"]');
    if (btnEditar) {
      btnEditar.addEventListener('click', () => abrirModalEditarSolicitud(s));
    }

    const btnRechazar = card.querySelector('[data-sol-action="rechazar"]');
    if (btnRechazar) {
      btnRechazar.addEventListener('click', async () => {
        if (!confirm(`¿Rechazar la solicitud de ${s.cliente} (${s.fecha} ${s.hora}) y liberar el horario?`)) return;
        btnRechazar.disabled = true;
        try {
          await actualizarEstadoReservaAsync(s.id, 'cancelado');
          mostrarToast(`Solicitud de ${s.cliente} rechazada. Horario liberado.`, 'info');
          await cargarTurnos();
        } catch (err) {
          btnRechazar.disabled = false;
          mostrarToast(err.message, 'error');
        }
      });
    }

    solicitudesList.appendChild(card);
  });
}

/**
 * Renderiza la lista visual de turnos
 */
function renderizarListaTurnos(turnos) {
  turnosList.innerHTML = '';

  if (turnos.length === 0) {
    turnosVisiblesActuales = [];
    turnosVacioMsg.style.display = 'block';
    if (turnosToggleWrap) turnosToggleWrap.style.display = 'none';
    return;
  }

  turnosVacioMsg.style.display = 'none';

  const hayMas = turnos.length > LIMITE_RECIENTES;
  const visibles = (hayMas && !estadoPanel.mostrarTodas) ? turnos.slice(0, LIMITE_RECIENTES) : turnos;
  turnosVisiblesActuales = visibles;

  if (turnosToggleWrap && btnToggleTurnos) {
    if (hayMas) {
      turnosToggleWrap.style.display = 'flex';
      btnToggleTurnos.textContent = estadoPanel.mostrarTodas
        ? `Mostrar recientes (${LIMITE_RECIENTES})`
        : `Ver todas (${turnos.length})`;
    } else {
      turnosToggleWrap.style.display = 'none';
    }
  }

  visibles.forEach(t => {
    const card = document.createElement('div');
    const estadoSeguro = ['pendiente', 'confirmado', 'completado', 'cancelado'].includes(t.estado) ? t.estado : 'pendiente';
    const idSeguro = esc(t.id);
    const telWa = normalizarTelefonoWhatsApp(t.telefono);
    const msgRecordatorio = encodeURIComponent(
      `Hola ${t.cliente}, te recordamos tu turno en ${NEGOCIO_CONFIG.nombre} el ${t.fecha} a las ${t.hora} (${t.servicioNombre}). ¡Te esperamos!`
    );
    const waUrl = telWa ? `https://wa.me/${telWa}?text=${msgRecordatorio}` : '';
    card.className = `turno-card ${estadoSeguro}`;

    const esDomicilio = t.modalidad === 'domicilio';
    const totalTurno = (Number(t.precio) || 0) + (esDomicilio ? (Number(t.domicilioRecargo) || 0) : 0);
    const mapsUrl = esDomicilio ? construirUrlMapsDomicilio(t) : '';
    const fechaTag = estadoPanel.alcance === 'todos'
      ? ` · ${formatearEtiquetaFechaSolicitud(t.fecha)}`
      : '';
    const etiquetasEstado = {
      completado: '✓ Completado',
      confirmado: 'Confirmado',
      pendiente: 'Pendiente',
      cancelado: 'Cancelado'
    };
    const etiquetaEstado = etiquetasEstado[estadoSeguro] || estadoSeguro;

    card.innerHTML = `
      <div class="turno-time">
        <span class="turno-hora">${esc(t.hora)}</span>
        <span class="turno-duracion">${esc(Number(t.duracionMinutos) || 30)} min${esc(fechaTag)}</span>
      </div>

      <div class="turno-client">
        <div class="turno-client-top">
          <span class="turno-client-name">${esc(t.cliente)}</span>
          <span class="tag-badge ${estadoSeguro}">${esc(etiquetaEstado)}</span>
          ${esDomicilio ? '<span class="tag-badge domicilio">🛵 Domicilio</span>' : ''}
        </div>
        <div class="turno-client-contact">
          <span>${esc(t.telefono)}</span>
        </div>
        ${esDomicilio && t.domicilioDireccion ? `<p class="turno-nota">📍 ${esc(t.domicilioDireccion)} (${Number(t.domicilioDistanciaKm || 0).toFixed(1)} km · +${esc(formatearCOP(t.domicilioRecargo || 0))})</p>` : ''}
        ${limpiarUbicacionDeNotas(t.notas) ? `<p class="turno-nota">${esc(limpiarUbicacionDeNotas(t.notas))}</p>` : ''}
      </div>

      <div class="turno-service">
        <div class="turno-service-name">${esc(t.servicioNombre)}</div>
        <div class="turno-service-meta">${esc(formatearCOP(totalTurno))}</div>
      </div>

      <div class="turno-actions">
        ${estadoSeguro !== 'completado' && estadoSeguro !== 'cancelado' ? `
          <button type="button" class="nav-btn action-btn action-atendido" data-action="completar" data-id="${idSeguro}" aria-pressed="false" title="Marcar como completado y sumar a Caja del Día">
            ✓ Completar
          </button>
          <button type="button" class="nav-btn action-btn action-editar" data-action="editar-horario" data-id="${idSeguro}" title="Editar fecha, hora o duración de la cita">
            🕒 Editar horario
          </button>
        ` : ''}

        ${estadoSeguro === 'completado' ? `
          <button type="button" class="nav-btn action-btn action-pendiente" data-action="pendiente" data-id="${idSeguro}" aria-pressed="true" title="Revertir a estado no completado (confirmado)">
            ↺ Marcar no completado
          </button>
        ` : ''}

        ${mapsUrl ? `
          <a href="${esc(mapsUrl)}" target="_blank" rel="noopener noreferrer" class="nav-btn action-btn action-maps" title="Abrir ubicación del domicilio en Google Maps">
            📍 Ver en Maps
          </a>
        ` : ''}

        ${telWa ? `
          <a href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer" class="nav-btn action-btn action-whatsapp" title="Enviar recordatorio por WhatsApp">
            💬 WhatsApp
          </a>
        ` : ''}

        ${estadoSeguro !== 'cancelado' ? `
          <button type="button" class="nav-btn action-btn action-cancelar" data-action="cancelar" data-id="${idSeguro}" title="Cancelar turno y liberar cupo">
            ✕ Cancelar
          </button>
        ` : `
          <button type="button" class="nav-btn action-btn" data-action="reactivar" data-id="${idSeguro}" title="Reactivar reserva">
            ↺ Reactivar
          </button>
          <button type="button" class="nav-btn action-btn action-cancelar" data-action="eliminar" data-id="${idSeguro}" title="Eliminar definitivamente este turno cancelado">
            🗑 Eliminar
          </button>
        `}
      </div>
    `;

    // Eventos de botones de acción
    const btnComp = card.querySelector('[data-action="completar"]');
    if (btnComp) {
      btnComp.addEventListener('click', async () => {
        btnComp.disabled = true;
        try {
          const actualizada = await actualizarEstadoReservaAsync(t.id, 'completado');
          if (actualizada) {
            todasReservasCache = todasReservasCache.map((r) => String(r.id) === String(t.id) ? { ...r, ...actualizada, estado: 'completado' } : r);
          }
          mostrarToast(`Turno de ${t.cliente} marcado como completado.`, 'success');
          await cargarTurnos();
        } catch (err) {
          btnComp.disabled = false;
          mostrarToast(err.message, 'error');
        }
      });
    }

    const btnEditarHorario = card.querySelector('[data-action="editar-horario"]');
    if (btnEditarHorario) {
      btnEditarHorario.addEventListener('click', () => abrirModalEditarSolicitud(t));
    }

    const btnPend = card.querySelector('[data-action="pendiente"]');
    if (btnPend) {
      btnPend.addEventListener('click', async () => {
        btnPend.disabled = true;
        try {
          const actualizada = await actualizarEstadoReservaAsync(t.id, 'confirmado');
          if (actualizada) {
            todasReservasCache = todasReservasCache.map((r) => String(r.id) === String(t.id) ? { ...r, ...actualizada, estado: 'confirmado' } : r);
          }
          mostrarToast(`Turno de ${t.cliente} marcado como no completado.`, 'info');
          await cargarTurnos();
        } catch (err) {
          btnPend.disabled = false;
          mostrarToast(err.message, 'error');
        }
      });
    }

    const btnCanc = card.querySelector('[data-action="cancelar"]');
    if (btnCanc) {
      btnCanc.addEventListener('click', async () => {
        if (confirm(`¿Cancelar el turno de las ${t.hora} de ${t.cliente}?`)) {
          try {
            await actualizarEstadoReservaAsync(t.id, 'cancelado');
            mostrarToast(`Turno de ${t.cliente} cancelado.`, 'info');
            await cargarTurnos();
          } catch (err) {
            mostrarToast(err.message, 'error');
          }
        }
      });
    }

    const btnReac = card.querySelector('[data-action="reactivar"]');
    if (btnReac) {
      btnReac.addEventListener('click', async () => {
        try {
          await actualizarEstadoReservaAsync(t.id, 'confirmado');
          mostrarToast(`Turno de ${t.cliente} reactivado.`, 'success');
          await cargarTurnos();
        } catch (err) {
          mostrarToast(err.message, 'error');
        }
      });
    }

    const btnElim = card.querySelector('[data-action="eliminar"]');
    if (btnElim) {
      btnElim.addEventListener('click', async () => {
        if (!confirm(`¿Eliminar definitivamente el turno cancelado de ${t.cliente} (${t.fecha} ${t.hora})?`)) return;
        btnElim.disabled = true;
        try {
          await eliminarReservaAsync(t.id);
          const idStr = String(t.id);
          todasReservasCache = todasReservasCache.filter((r) => String(r.id) !== idStr);
          card.remove();
          mostrarToast(`Turno de ${t.cliente} eliminado.`, 'info');
          await cargarTurnos();
        } catch (err) {
          btnElim.disabled = false;
          mostrarToast(err.message, 'error');
        }
      });
    }

    turnosList.appendChild(card);
  });
}

const estadoModalBloqueo = {
  fecha: hoyLocalISO(),
  disp: { diaCerrado: false, horasBloqueadas: [] },
  seleccionados: new Set(),
  ocupado: false
};

/**
 * Actualiza el resumen de bloqueos de la agenda y sincroniza el modal si está abierto
 */
function renderizarBloqueos(reservasDia = [], disp = { diaCerrado: false, horasBloqueadas: [] }) {
  const fecha = estadoPanel.fechaActual;
  const cfgDia = obtenerHorarioDia(fecha);
  const diaCerrado = Boolean(disp.diaCerrado) || !cfgDia.activo;
  const bloqueadas = new Set(disp.horasBloqueadas || []);

  const resumenCount = document.getElementById('bloqueoResumenCount');
  if (resumenCount) {
    if (diaCerrado) {
      resumenCount.textContent = '⛔ Día marcado como cerrado completo.';
    } else if (bloqueadas.size > 0) {
      resumenCount.textContent = `${bloqueadas.size} horario(s) bloqueado(s) este día.`;
    } else {
      resumenCount.textContent = 'Sin horarios bloqueados este día.';
    }
  }

  const modal = document.getElementById('modalBloqueoHorario');
  if (modal?.classList.contains('active') && estadoModalBloqueo.fecha === fecha) {
    estadoModalBloqueo.disp = disp;
    renderizarContenidoModalBloqueo();
  }
}

function obtenerTurnosAfectablesFecha(fecha) {
  const fechaNorm = normalizarFecha(fecha);
  return todasReservasCache
    .filter((r) => normalizarFecha(r.fecha) === fechaNorm && r.estado !== 'cancelado' && r.estado !== 'completado')
    .sort((a, b) => String(a.hora || '').localeCompare(String(b.hora || '')));
}

function actualizarBotonCancelarTurnosBloqueo() {
  const btn = document.getElementById('btnBloqueoCancelarSeleccionados');
  const chkTodos = document.getElementById('chkBloqueoTodosTurnos');
  const turnos = obtenerTurnosAfectablesFecha(estadoModalBloqueo.fecha);
  const validos = new Set(turnos.map((t) => String(t.id)));
  estadoModalBloqueo.seleccionados.forEach((id) => {
    if (!validos.has(String(id))) estadoModalBloqueo.seleccionados.delete(id);
  });
  const totalSel = estadoModalBloqueo.seleccionados.size;
  if (btn) {
    btn.disabled = totalSel === 0 || estadoModalBloqueo.ocupado;
    btn.textContent = totalSel > 0
      ? `Cancelar ${totalSel} usuario(s) y bloquear sus horas`
      : 'Cancelar usuarios seleccionados y bloquear sus horas';
  }
  if (chkTodos) {
    chkTodos.checked = turnos.length > 0 && totalSel === turnos.length;
    chkTodos.indeterminate = totalSel > 0 && totalSel < turnos.length;
  }
}

function renderizarContenidoModalBloqueo() {
  const modal = document.getElementById('modalBloqueoHorario');
  if (!modal) return;
  const fechaInput = document.getElementById('bloqueoModalFecha');
  const rangoInicio = document.getElementById('bloqueoRangoInicio');
  const rangoFin = document.getElementById('bloqueoRangoFin');
  const btnBloquearRango = document.getElementById('btnBloquearRango');
  const btnLiberarRango = document.getElementById('btnLiberarRango');
  const turnosCount = document.getElementById('bloqueoModalTurnosCount');
  const turnosList = document.getElementById('bloqueoModalTurnosList');
  const turnosActions = document.getElementById('bloqueoTurnosActions');
  const selectAllWrap = document.getElementById('bloqueoSelectAllWrap');

  const fecha = normalizarFecha(estadoModalBloqueo.fecha);
  estadoModalBloqueo.fecha = fecha;
  if (fechaInput && fechaInput.value !== fecha) {
    fechaInput.value = fecha;
  }

  const disp = estadoModalBloqueo.disp || { diaCerrado: false, horasBloqueadas: [] };
  const cfgDia = obtenerHorarioDia(fecha);
  const cerradoPorHorario = !cfgDia.activo;
  const diaCerrado = Boolean(disp.diaCerrado) || cerradoPorHorario;

  if (btnCerrarDia) {
    btnCerrarDia.disabled = cerradoPorHorario || estadoModalBloqueo.ocupado;
    btnCerrarDia.dataset.cerrado = disp.diaCerrado ? '1' : '0';
    btnCerrarDia.textContent = disp.diaCerrado ? 'Reabrir día' : 'Cerrar día completo';
    btnCerrarDia.style.color = disp.diaCerrado ? 'var(--primary)' : 'var(--danger)';
    btnCerrarDia.style.borderColor = disp.diaCerrado ? 'rgba(59, 130, 246, 0.45)' : 'rgba(239, 68, 68, 0.45)';
  }

  if (bloqueoSubtitulo) {
    if (cerradoPorHorario) {
      bloqueoSubtitulo.innerHTML = 'Este día está marcado como <strong>Cerrado</strong> en tu horario semanal (Mi Cuenta).';
    } else if (disp.diaCerrado) {
      bloqueoSubtitulo.innerHTML = 'Este día está marcado como <strong>Cerrado</strong>. Los clientes no verán horarios disponibles hasta que lo reabras.';
    } else {
      bloqueoSubtitulo.innerHTML = `Horario del día: <strong>${cfgDia.apertura} – ${cfgDia.cierre}</strong>. Toca una hora para bloquear/liberar o usa el rango.`;
    }
  }

  const slotsDia = generarSlotsDisponibles(HORARIOS_CONFIG.intervaloMinutos, fecha);
  if (rangoInicio && rangoFin) {
    const prevIni = rangoInicio.value;
    const prevFin = rangoFin.value;
    rangoInicio.innerHTML = '';
    rangoFin.innerHTML = '';
    slotsDia.forEach((hora) => {
      const opt1 = document.createElement('option');
      opt1.value = hora;
      opt1.textContent = hora;
      rangoInicio.appendChild(opt1);
      const opt2 = document.createElement('option');
      opt2.value = hora;
      opt2.textContent = hora;
      rangoFin.appendChild(opt2);
    });
    if (slotsDia.length > 0) {
      rangoInicio.value = slotsDia.includes(prevIni) ? prevIni : slotsDia[0];
      rangoFin.value = slotsDia.includes(prevFin) ? prevFin : slotsDia[Math.min(2, slotsDia.length - 1)];
    }
    rangoInicio.disabled = diaCerrado || slotsDia.length === 0;
    rangoFin.disabled = diaCerrado || slotsDia.length === 0;
  }
  if (btnBloquearRango) btnBloquearRango.disabled = diaCerrado || estadoModalBloqueo.ocupado || slotsDia.length === 0;
  if (btnLiberarRango) btnLiberarRango.disabled = diaCerrado || estadoModalBloqueo.ocupado || slotsDia.length === 0;

  const turnosFecha = obtenerTurnosAfectablesFecha(fecha);
  const turnosPorHora = new Map();
  turnosFecha.forEach((t) => {
    if (!turnosPorHora.has(t.hora)) turnosPorHora.set(t.hora, []);
    turnosPorHora.get(t.hora).push(t);
  });

  if (bloqueoGrid) {
    bloqueoGrid.style.opacity = diaCerrado ? '0.45' : '1';
    bloqueoGrid.style.pointerEvents = diaCerrado ? 'none' : 'auto';
    bloqueoGrid.textContent = '';

    const bloqueadas = new Set(disp.horasBloqueadas || []);
    if (slotsDia.length === 0) {
      const vacio = document.createElement('p');
      vacio.className = 'field-hint';
      vacio.textContent = 'No hay franjas horarias configuradas para este día.';
      bloqueoGrid.appendChild(vacio);
    } else {
      slotsDia.forEach((hora) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        const turnosHora = turnosPorHora.get(hora) || [];
        const tieneTurno = turnosHora.length > 0;
        const estaBloqueada = bloqueadas.has(hora);
        btn.className = 'slot-btn' + (estaBloqueada ? ' bloqueado' : '') + (tieneTurno ? ' has-turno' : '');
        btn.textContent = tieneTurno ? `${hora} •` : hora;
        btn.dataset.hora = hora;

        if (tieneTurno) {
          const nombres = turnosHora.map((t) => t.cliente).join(', ');
          btn.title = `Turno de ${nombres}. Toca para seleccionarlo abajo.`;
          btn.addEventListener('click', () => {
            turnosHora.forEach((t) => {
              const id = String(t.id);
              if (estadoModalBloqueo.seleccionados.has(id)) {
                estadoModalBloqueo.seleccionados.delete(id);
              } else {
                estadoModalBloqueo.seleccionados.add(id);
              }
            });
            renderizarContenidoModalBloqueo();
          });
        } else {
          btn.title = estaBloqueada ? 'Bloqueado: clic para liberar' : 'Libre: clic para bloquear';
          if (estaBloqueada) btn.setAttribute('aria-pressed', 'true');
          btn.addEventListener('click', async () => {
            if (estadoModalBloqueo.ocupado) return;
            estadoModalBloqueo.ocupado = true;
            try {
              const ahoraBloqueada = await alternarBloqueoHoraAsync(fecha, hora, estaBloqueada);
              mostrarToast(`${hora} ${ahoraBloqueada ? 'bloqueada (No disponible)' : 'liberada'}.`, 'info');
              await cargarYRenderizarModalBloqueo(fecha);
              await cargarTurnos();
            } catch (err) {
              mostrarToast(err.message, 'error');
            } finally {
              estadoModalBloqueo.ocupado = false;
              actualizarBotonCancelarTurnosBloqueo();
            }
          });
        }
        bloqueoGrid.appendChild(btn);
      });
    }
  }

  if (turnosCount) {
    turnosCount.textContent = turnosFecha.length === 1
      ? '1 turno activo o pendiente este día'
      : `${turnosFecha.length} turnos activos o pendientes este día`;
  }
  if (selectAllWrap) {
    selectAllWrap.style.display = turnosFecha.length > 0 ? 'inline-flex' : 'none';
  }
  if (turnosActions) {
    turnosActions.style.display = turnosFecha.length > 0 ? 'flex' : 'none';
  }
  if (turnosList) {
    turnosList.innerHTML = '';
    if (turnosFecha.length === 0) {
      const msg = document.createElement('p');
      msg.className = 'field-hint';
      msg.style.margin = '4px 0 0';
      msg.textContent = 'No hay usuarios con turnos activos o pendientes en esta fecha.';
      turnosList.appendChild(msg);
    } else {
      turnosFecha.forEach((t) => {
        const idStr = String(t.id);
        const marcado = estadoModalBloqueo.seleccionados.has(idStr);
        const label = document.createElement('label');
        label.className = 'bloqueo-turno-item' + (marcado ? ' is-selected' : '');
        const srv = buscarServicioPorId(t.servicioId);
        const nombreSrv = srv ? srv.nombre : (t.servicioNombre || 'Servicio');
        const badgeEstado = t.estado === 'pendiente' ? 'Pendiente' : 'Confirmado';
        label.innerHTML = `
          <input type="checkbox" class="bloqueo-turno-chk" data-turno-id="${esc(idStr)}" ${marcado ? 'checked' : ''} />
          <span class="bloqueo-turno-hora">${esc(t.hora)}</span>
          <span class="bloqueo-turno-info">
            <strong>${esc(t.cliente || 'Cliente')}</strong>
            <small>${esc(nombreSrv)} · ${esc(badgeEstado)}</small>
          </span>
        `;
        const chk = label.querySelector('.bloqueo-turno-chk');
        chk?.addEventListener('change', () => {
          if (chk.checked) {
            estadoModalBloqueo.seleccionados.add(idStr);
          } else {
            estadoModalBloqueo.seleccionados.delete(idStr);
          }
          label.classList.toggle('is-selected', chk.checked);
          actualizarBotonCancelarTurnosBloqueo();
        });
        turnosList.appendChild(label);
      });
    }
  }
  actualizarBotonCancelarTurnosBloqueo();
}

async function cargarYRenderizarModalBloqueo(fecha = estadoModalBloqueo.fecha) {
  const fechaNorm = normalizarFecha(fecha);
  estadoModalBloqueo.fecha = fechaNorm;
  try {
    estadoModalBloqueo.disp = await cargarDisponibilidadFecha(fechaNorm);
  } catch {
    estadoModalBloqueo.disp = { diaCerrado: false, horasBloqueadas: [] };
  }
  renderizarContenidoModalBloqueo();
}

async function abrirModalBloqueo(fechaInicial = estadoPanel.fechaActual) {
  const modal = document.getElementById('modalBloqueoHorario');
  if (!modal) return;
  estadoModalBloqueo.seleccionados.clear();
  modal.classList.add('active');
  await cargarYRenderizarModalBloqueo(fechaInicial);
}

function cerrarModalBloqueo() {
  const modal = document.getElementById('modalBloqueoHorario');
  if (modal) modal.classList.remove('active');
}

function poblarSelectServiciosManual() {
  if (!manualServicioSelect) return;
  manualServicioSelect.innerHTML = '';
  obtenerServiciosCatalogo({ incluirInactivos: false }).forEach(s => {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = `${s.nombre} (${formatearCOP(s.precio)})`;
    manualServicioSelect.appendChild(opt);
  });
}

/* ==========================================================================
 * PESTAÑAS, BLOQUEO COLAPSABLE, GANANCIAS, SERVICIOS, CUENTA Y NOTIFICACIONES
 * ========================================================================== */

function configurarPestanasBarbero() {
  const tabsContainer = document.getElementById('barberoBottomNav');
  const tabs = document.querySelectorAll('#barberoBottomNav [data-tab]');
  const btnHeaderCuenta = document.getElementById('btnHeaderCuenta');
  const paneles = {
    agenda: document.getElementById('tabAgenda'),
    solicitudes: document.getElementById('tabSolicitudes'),
    clientes: document.getElementById('tabClientes'),
    ganancias: document.getElementById('tabGanancias'),
    servicios: document.getElementById('tabServicios'),
    cuenta: document.getElementById('tabCuenta')
  };

  const activarPestana = (target = 'agenda') => {
    estadoPanel.tabActiva = target;
    tabs.forEach((b) => {
      const activo = b.dataset.tab === target;
      b.classList.toggle('active', activo);
      b.setAttribute('aria-selected', activo ? 'true' : 'false');
    });
    if (btnHeaderCuenta) {
      const esCuenta = target === 'cuenta';
      btnHeaderCuenta.classList.toggle('is-active', esCuenta);
      btnHeaderCuenta.setAttribute('aria-pressed', esCuenta ? 'true' : 'false');
    }
    Object.entries(paneles).forEach(([k, el]) => {
      if (!el) return;
      const activo = k === target;
      el.hidden = !activo;
      if (activo) {
        el.removeAttribute('hidden');
        el.style.display = 'block';
      } else {
        el.setAttribute('hidden', '');
        el.style.display = 'none';
      }
      el.classList.toggle('active', activo);
    });
    if (target === 'agenda') actualizarTextoFechaTitulo();
    if (target === 'clientes') renderizarClientes();
    if (target === 'ganancias') renderizarGanancias();
    if (target === 'servicios') {
      renderizarServiciosBarbero();
      cargarServiciosAsync({ incluirInactivos: true })
        .then(() => {
          poblarSelectServiciosManual();
          renderizarServiciosBarbero();
        })
        .catch(() => {});
    }
    if (target === 'cuenta') cargarDatosCuentaBarbero();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  window.__activarPestanaBarbero = activarPestana;

  if (tabsContainer) {
    tabsContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tab]');
      if (!btn) return;
      activarPestana(btn.dataset.tab || 'agenda');
    });
  }

  if (btnHeaderCuenta) {
    btnHeaderCuenta.addEventListener('click', () => {
      activarPestana('cuenta');
    });
  }
}

function configurarEventosBloqueoColapsable() {
  const btnAbrir = document.getElementById('btnToggleBloqueoPanel');
  const modal = document.getElementById('modalBloqueoHorario');
  const btnCerrar = document.getElementById('btnCerrarModalBloqueo');
  const btnAceptar = document.getElementById('btnAceptarModalBloqueo');
  const fechaInput = document.getElementById('bloqueoModalFecha');
  const btnHoy = document.getElementById('btnBloqueoModalHoy');
  const btnBloquearRango = document.getElementById('btnBloquearRango');
  const btnLiberarRango = document.getElementById('btnLiberarRango');
  const chkTodos = document.getElementById('chkBloqueoTodosTurnos');
  const btnCancelarSel = document.getElementById('btnBloqueoCancelarSeleccionados');

  if (btnAbrir) {
    btnAbrir.addEventListener('click', () => {
      abrirModalBloqueo(estadoPanel.fechaActual);
    });
  }
  btnCerrar?.addEventListener('click', cerrarModalBloqueo);
  btnAceptar?.addEventListener('click', cerrarModalBloqueo);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) cerrarModalBloqueo();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal?.classList.contains('active')) {
      cerrarModalBloqueo();
    }
  });

  fechaInput?.addEventListener('change', async () => {
    estadoModalBloqueo.seleccionados.clear();
    await cargarYRenderizarModalBloqueo(fechaInput.value || hoyLocalISO());
  });

  btnHoy?.addEventListener('click', async () => {
    estadoModalBloqueo.seleccionados.clear();
    await cargarYRenderizarModalBloqueo(hoyLocalISO());
  });

  if (btnCerrarDia) {
    btnCerrarDia.addEventListener('click', async () => {
      if (estadoModalBloqueo.ocupado) return;
      estadoModalBloqueo.ocupado = true;
      try {
        const fecha = estadoModalBloqueo.fecha;
        const actualmenteCerrado = btnCerrarDia.dataset.cerrado === '1';
        const cerrado = await alternarDiaCerradoAsync(fecha, actualmenteCerrado);
        mostrarToast(
          cerrado ? `Día ${fecha} cerrado para nuevas citas.` : `Día ${fecha} reabierto.`,
          'info'
        );
        await cargarYRenderizarModalBloqueo(fecha);
        await cargarTurnos();
      } catch (err) {
        mostrarToast(err.message, 'error');
      } finally {
        estadoModalBloqueo.ocupado = false;
        actualizarBotonCancelarTurnosBloqueo();
      }
    });
  }

  const aplicarRangoBloqueo = async (bloquear) => {
    if (estadoModalBloqueo.ocupado) return;
    const inicio = document.getElementById('bloqueoRangoInicio')?.value;
    const fin = document.getElementById('bloqueoRangoFin')?.value;
    if (!inicio || !fin) return;
    const minIni = horaAMinutos(inicio);
    const minFin = horaAMinutos(fin);
    const desde = Math.min(minIni, minFin);
    const hasta = Math.max(minIni, minFin);

    const fecha = estadoModalBloqueo.fecha;
    const slotsDia = generarSlotsDisponibles(HORARIOS_CONFIG.intervaloMinutos, fecha);
    const bloqueadas = new Set(estadoModalBloqueo.disp?.horasBloqueadas || []);
    const ocupadas = new Set(obtenerTurnosAfectablesFecha(fecha).map((t) => t.hora));

    const objetivos = slotsDia.filter((h) => {
      const m = horaAMinutos(h);
      if (m < desde || m > hasta) return false;
      if (ocupadas.has(h)) return false;
      return bloquear ? !bloqueadas.has(h) : bloqueadas.has(h);
    });

    if (objetivos.length === 0) {
      mostrarToast(
        bloquear
          ? 'No hay horas libres para bloquear en ese rango (si hay turnos, selecciónalos abajo).'
          : 'No hay horas bloqueadas para liberar en ese rango.',
        'info'
      );
      return;
    }

    estadoModalBloqueo.ocupado = true;
    try {
      for (const hora of objetivos) {
        await alternarBloqueoHoraAsync(fecha, hora, !bloquear);
      }
      mostrarToast(
        `${objetivos.length} hora(s) ${bloquear ? 'bloqueada(s)' : 'liberada(s)'} en el rango.`,
        'info'
      );
      await cargarYRenderizarModalBloqueo(fecha);
      await cargarTurnos();
    } catch (err) {
      mostrarToast(err.message, 'error');
    } finally {
      estadoModalBloqueo.ocupado = false;
      actualizarBotonCancelarTurnosBloqueo();
    }
  };

  btnBloquearRango?.addEventListener('click', () => aplicarRangoBloqueo(true));
  btnLiberarRango?.addEventListener('click', () => aplicarRangoBloqueo(false));

  chkTodos?.addEventListener('change', () => {
    const turnos = obtenerTurnosAfectablesFecha(estadoModalBloqueo.fecha);
    estadoModalBloqueo.seleccionados.clear();
    if (chkTodos.checked) {
      turnos.forEach((t) => estadoModalBloqueo.seleccionados.add(String(t.id)));
    }
    renderizarContenidoModalBloqueo();
  });

  btnCancelarSel?.addEventListener('click', async () => {
    if (estadoModalBloqueo.ocupado) return;
    const ids = Array.from(estadoModalBloqueo.seleccionados);
    if (ids.length === 0) return;
    const fecha = estadoModalBloqueo.fecha;
    const turnos = obtenerTurnosAfectablesFecha(fecha).filter((t) => ids.includes(String(t.id)));
    if (turnos.length === 0) return;

    if (!confirm(`¿Cancelar ${turnos.length} turno(s) seleccionado(s) y bloquear sus horarios en ${fecha}?`)) {
      return;
    }

    estadoModalBloqueo.ocupado = true;
    actualizarBotonCancelarTurnosBloqueo();
    try {
      const bloqueadas = new Set(estadoModalBloqueo.disp?.horasBloqueadas || []);
      const horasPorBloquear = new Set();
      for (const t of turnos) {
        await actualizarEstadoReservaAsync(t.id, 'cancelado');
        if (t.hora && !bloqueadas.has(t.hora)) {
          horasPorBloquear.add(t.hora);
        }
      }
      for (const hora of horasPorBloquear) {
        try {
          await alternarBloqueoHoraAsync(fecha, hora, false);
        } catch {
          // Si la hora ya no aplica o está fuera de grilla, continuar
        }
      }
      estadoModalBloqueo.seleccionados.clear();
      mostrarToast(`${turnos.length} turno(s) cancelado(s) y horario(s) bloqueado(s).`, 'success');
      await cargarTurnos();
      await cargarYRenderizarModalBloqueo(fecha);
    } catch (err) {
      mostrarToast(err?.message || 'No se pudieron cancelar los turnos seleccionados.', 'error');
    } finally {
      estadoModalBloqueo.ocupado = false;
      actualizarBotonCancelarTurnosBloqueo();
    }
  });
}

function normalizarFechaGananciasISO(iso, fallback = hoyLocalISO()) {
  const txt = String(iso || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(txt)) return fallback;
  const [y, m, d] = txt.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime()) || dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== m || dt.getUTCDate() !== d) {
    return fallback;
  }
  return txt;
}

function sumarDiasISO(iso, deltaDias) {
  const base = normalizarFechaGananciasISO(iso);
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + (Number(deltaDias) || 0)));
  return dt.toISOString().slice(0, 10);
}

function obtenerRangoSemanaISO(iso) {
  const base = normalizarFechaGananciasISO(iso);
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const diaSem = dt.getUTCDay() === 0 ? 7 : dt.getUTCDay();
  const lunes = sumarDiasISO(base, -(diaSem - 1));
  const domingo = sumarDiasISO(lunes, 6);
  return { desde: lunes, hasta: domingo };
}

function normalizarMesYM(ym, fallback = hoyLocalISO().slice(0, 7)) {
  const txt = String(ym || '').trim();
  if (!/^\d{4}-\d{2}$/.test(txt)) return fallback;
  const [, m] = txt.split('-').map(Number);
  if (m < 1 || m > 12) return fallback;
  return txt;
}

function sumarMesesYM(ym, deltaMeses) {
  const base = normalizarMesYM(ym);
  const [y, m] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + (Number(deltaMeses) || 0), 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function obtenerRangoMesISO(ym) {
  const base = normalizarMesYM(ym);
  const [y, m] = base.split('-').map(Number);
  const ultimoDia = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    ym: base,
    anio: y,
    mes: m,
    desde: `${base}-01`,
    hasta: `${base}-${String(ultimoDia).padStart(2, '0')}`
  };
}

function formatearCortaISO(iso) {
  const base = normalizarFechaGananciasISO(iso);
  return `${base.slice(8, 10)}/${base.slice(5, 7)}`;
}

function formatearMesAnioES(ym) {
  const meses = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  const base = normalizarMesYM(ym);
  const [y, m] = base.split('-').map(Number);
  return `${meses[m - 1] || base} ${y}`;
}

function actualizarVisibilidadControlesGanancias() {
  const p = estadoPanel.periodoGanancias;
  const diaWrap = document.getElementById('gananciasDiaWrap');
  const semWrap = document.getElementById('gananciasSemanaWrap');
  const mesWrap = document.getElementById('gananciasMesWrap');
  const rangoWrap = document.getElementById('gananciasRangoWrap');
  if (diaWrap) diaWrap.hidden = p !== 'dia';
  if (semWrap) semWrap.hidden = p !== 'semana';
  if (mesWrap) mesWrap.hidden = p !== 'mes';
  if (rangoWrap) rangoWrap.hidden = p !== 'personalizado';
}

function configurarEventosGanancias() {
  const botones = document.querySelectorAll('.ganancias-periodos button[data-periodo]');
  const btnAplicar = document.getElementById('btnAplicarRangoGanancias');
  const desdeInput = document.getElementById('gananciasDesde');
  const hastaInput = document.getElementById('gananciasHasta');

  const diaInput = document.getElementById('gananciasDiaInput');
  const btnDiaPrev = document.getElementById('btnGanDiaPrev');
  const btnDiaNext = document.getElementById('btnGanDiaNext');
  const btnDiaHoy = document.getElementById('btnGanDiaHoy');

  const semInput = document.getElementById('gananciasSemanaInput');
  const btnSemPrev = document.getElementById('btnGanSemPrev');
  const btnSemNext = document.getElementById('btnGanSemNext');
  const btnSemHoy = document.getElementById('btnGanSemHoy');

  const mesInput = document.getElementById('gananciasMesInput');
  const btnMesPrev = document.getElementById('btnGanMesPrev');
  const btnMesNext = document.getElementById('btnGanMesNext');
  const btnMesHoy = document.getElementById('btnGanMesHoy');

  const hoy = hoyLocalISO();
  estadoPanel.gananciasDia = normalizarFechaGananciasISO(estadoPanel.gananciasDia, hoy);
  estadoPanel.gananciasSemanaRef = normalizarFechaGananciasISO(estadoPanel.gananciasSemanaRef, hoy);
  estadoPanel.gananciasMes = normalizarMesYM(estadoPanel.gananciasMes, hoy.slice(0, 7));

  if (diaInput) diaInput.value = estadoPanel.gananciasDia;
  if (semInput) semInput.value = estadoPanel.gananciasSemanaRef;
  if (mesInput) mesInput.value = estadoPanel.gananciasMes;
  if (desdeInput && !desdeInput.value) desdeInput.value = hoy;
  if (hastaInput && !hastaInput.value) hastaInput.value = hoy;

  actualizarVisibilidadControlesGanancias();

  botones.forEach((btn) => {
    btn.addEventListener('click', () => {
      estadoPanel.periodoGanancias = btn.dataset.periodo || 'dia';
      botones.forEach((b) => b.classList.toggle('active', b === btn));
      actualizarVisibilidadControlesGanancias();
      renderizarGanancias();
    });
  });

  if (diaInput) {
    diaInput.addEventListener('change', () => {
      estadoPanel.gananciasDia = normalizarFechaGananciasISO(diaInput.value, hoyLocalISO());
      diaInput.value = estadoPanel.gananciasDia;
      renderizarGanancias();
    });
  }
  if (btnDiaPrev) {
    btnDiaPrev.addEventListener('click', () => {
      estadoPanel.gananciasDia = sumarDiasISO(estadoPanel.gananciasDia, -1);
      if (diaInput) diaInput.value = estadoPanel.gananciasDia;
      renderizarGanancias();
    });
  }
  if (btnDiaNext) {
    btnDiaNext.addEventListener('click', () => {
      estadoPanel.gananciasDia = sumarDiasISO(estadoPanel.gananciasDia, 1);
      if (diaInput) diaInput.value = estadoPanel.gananciasDia;
      renderizarGanancias();
    });
  }
  if (btnDiaHoy) {
    btnDiaHoy.addEventListener('click', () => {
      estadoPanel.gananciasDia = hoyLocalISO();
      if (diaInput) diaInput.value = estadoPanel.gananciasDia;
      renderizarGanancias();
    });
  }

  if (semInput) {
    semInput.addEventListener('change', () => {
      estadoPanel.gananciasSemanaRef = normalizarFechaGananciasISO(semInput.value, hoyLocalISO());
      semInput.value = estadoPanel.gananciasSemanaRef;
      renderizarGanancias();
    });
  }
  if (btnSemPrev) {
    btnSemPrev.addEventListener('click', () => {
      estadoPanel.gananciasSemanaRef = sumarDiasISO(estadoPanel.gananciasSemanaRef, -7);
      if (semInput) semInput.value = estadoPanel.gananciasSemanaRef;
      renderizarGanancias();
    });
  }
  if (btnSemNext) {
    btnSemNext.addEventListener('click', () => {
      estadoPanel.gananciasSemanaRef = sumarDiasISO(estadoPanel.gananciasSemanaRef, 7);
      if (semInput) semInput.value = estadoPanel.gananciasSemanaRef;
      renderizarGanancias();
    });
  }
  if (btnSemHoy) {
    btnSemHoy.addEventListener('click', () => {
      estadoPanel.gananciasSemanaRef = hoyLocalISO();
      if (semInput) semInput.value = estadoPanel.gananciasSemanaRef;
      renderizarGanancias();
    });
  }

  if (mesInput) {
    mesInput.addEventListener('change', () => {
      estadoPanel.gananciasMes = normalizarMesYM(mesInput.value, hoyLocalISO().slice(0, 7));
      mesInput.value = estadoPanel.gananciasMes;
      renderizarGanancias();
    });
  }
  if (btnMesPrev) {
    btnMesPrev.addEventListener('click', () => {
      estadoPanel.gananciasMes = sumarMesesYM(estadoPanel.gananciasMes, -1);
      if (mesInput) mesInput.value = estadoPanel.gananciasMes;
      renderizarGanancias();
    });
  }
  if (btnMesNext) {
    btnMesNext.addEventListener('click', () => {
      estadoPanel.gananciasMes = sumarMesesYM(estadoPanel.gananciasMes, 1);
      if (mesInput) mesInput.value = estadoPanel.gananciasMes;
      renderizarGanancias();
    });
  }
  if (btnMesHoy) {
    btnMesHoy.addEventListener('click', () => {
      estadoPanel.gananciasMes = hoyLocalISO().slice(0, 7);
      if (mesInput) mesInput.value = estadoPanel.gananciasMes;
      renderizarGanancias();
    });
  }

  if (btnAplicar) {
    btnAplicar.addEventListener('click', () => renderizarGanancias());
  }
}

function renderizarGanancias() {
  const hoy = hoyLocalISO();
  let desde = hoy;
  let hasta = hoy;

  if (estadoPanel.periodoGanancias === 'dia' || estadoPanel.periodoGanancias === 'hoy') {
    const dia = normalizarFechaGananciasISO(
      document.getElementById('gananciasDiaInput')?.value || estadoPanel.gananciasDia,
      hoy
    );
    estadoPanel.gananciasDia = dia;
    desde = dia;
    hasta = dia;
  } else if (estadoPanel.periodoGanancias === 'semana') {
    const ref = normalizarFechaGananciasISO(
      document.getElementById('gananciasSemanaInput')?.value || estadoPanel.gananciasSemanaRef,
      hoy
    );
    estadoPanel.gananciasSemanaRef = ref;
    const rango = obtenerRangoSemanaISO(ref);
    desde = rango.desde;
    hasta = rango.hasta;
    const semLabel = document.getElementById('gananciasSemanaLabel');
    if (semLabel) {
      semLabel.textContent = `Lun ${formatearCortaISO(desde)} – Dom ${formatearCortaISO(hasta)}/${hasta.slice(0, 4)}`;
    }
  } else if (estadoPanel.periodoGanancias === 'mes') {
    const ym = normalizarMesYM(
      document.getElementById('gananciasMesInput')?.value || estadoPanel.gananciasMes,
      hoy.slice(0, 7)
    );
    estadoPanel.gananciasMes = ym;
    const rango = obtenerRangoMesISO(ym);
    desde = rango.desde;
    hasta = rango.hasta;
    const mesLabel = document.getElementById('gananciasMesLabel');
    if (mesLabel) {
      mesLabel.textContent = formatearMesAnioES(ym);
    }
  } else if (estadoPanel.periodoGanancias === 'personalizado') {
    const dRaw = normalizarFechaGananciasISO(document.getElementById('gananciasDesde')?.value, hoy);
    const hRaw = normalizarFechaGananciasISO(document.getElementById('gananciasHasta')?.value, hoy);
    desde = dRaw <= hRaw ? dRaw : hRaw;
    hasta = dRaw <= hRaw ? hRaw : dRaw;
  }

  const enRango = todasReservasCache.filter((r) => r.fecha >= desde && r.fecha <= hasta);
  const atendidos = enRango.filter((r) => r.estado === 'completado');
  const confirmados = enRango.filter((r) => r.estado === 'confirmado');

  const totalRecaudado = atendidos.reduce((s, r) => s + (Number(r.precio) || 0) + (Number(r.domicilioRecargo) || 0), 0);
  const totalDomicilios = atendidos.reduce((s, r) => s + (Number(r.domicilioRecargo) || 0), 0);
  const proyeccion = confirmados.reduce((s, r) => s + (Number(r.precio) || 0) + (Number(r.domicilioRecargo) || 0), 0);

  const elTotal = document.getElementById('ganTotalRecaudado');
  const elCant = document.getElementById('ganCantidadServicios');
  const elDom = document.getElementById('ganTotalDomicilios');
  const elProy = document.getElementById('ganProyeccion');
  if (elTotal) elTotal.textContent = formatearCOP(totalRecaudado);
  if (elCant) elCant.textContent = String(atendidos.length);
  if (elDom) elDom.textContent = formatearCOP(totalDomicilios);
  if (elProy) elProy.textContent = formatearCOP(proyeccion);

  renderizarGraficoGanancias(atendidos, confirmados, estadoPanel.periodoGanancias, desde, hasta);

  const desgloseEl = document.getElementById('gananciasDesglose');
  if (desgloseEl) {
    if (atendidos.length === 0) {
      desgloseEl.innerHTML = '<p style="color: var(--text-muted); font-size: 0.9rem;">No hay turnos atendidos en este período.</p>';
    } else {
      const porServicio = new Map();
      atendidos.forEach((r) => {
        const nombre = r.servicioNombre || r.servicioId || 'Servicio';
        const item = porServicio.get(nombre) || { nombre, cantidad: 0, total: 0, domicilios: 0 };
        const recargo = Number(r.domicilioRecargo) || 0;
        item.cantidad += 1;
        item.domicilios += recargo;
        item.total += (Number(r.precio) || 0) + recargo;
        porServicio.set(nombre, item);
      });

      desgloseEl.innerHTML = Array.from(porServicio.values())
        .sort((a, b) => b.total - a.total)
        .map((item) => `
          <div class="ganancia-row">
            <span><strong>${esc(item.nombre)}</strong> · ${item.cantidad} servicio(s)${item.domicilios > 0 ? ` · Dom. ${esc(formatearCOP(item.domicilios))}` : ''}</span>
            <strong style="color: var(--primary);">${esc(formatearCOP(item.total))}</strong>
          </div>
        `).join('');
    }
  }

  const turnosListaEl = document.getElementById('gananciasTurnosLista');
  if (turnosListaEl) {
    if (atendidos.length === 0) {
      turnosListaEl.innerHTML = '<p style="color: var(--text-muted); font-size: 0.9rem;">Sin turnos contabilizados en este período.</p>';
    } else {
      const ordenados = [...atendidos].sort((a, b) => {
        const ka = `${a.fecha || ''} ${a.hora || ''}`;
        const kb = `${b.fecha || ''} ${b.hora || ''}`;
        return kb.localeCompare(ka);
      });
      turnosListaEl.innerHTML = ordenados.map((r) => {
        const montoTurno = (Number(r.precio) || 0) + (Number(r.domicilioRecargo) || 0);
        const esDom = (Number(r.domicilioRecargo) || 0) > 0;
        const fechaCorta = r.fecha ? formatearCortaISO(r.fecha) : '';
        const nombreCliente = r.cliente || r.clienteNombre || 'Cliente';
        return `
          <div class="ganancia-row">
            <span><strong>${esc(nombreCliente)}</strong> · ${esc(r.servicioNombre || r.servicioId || 'Servicio')}${esDom ? ' (Domicilio)' : ''} · ${esc(fechaCorta)} ${esc(r.hora || '')}</span>
            <strong style="color: var(--primary);">${esc(formatearCOP(montoTurno))}</strong>
          </div>
        `;
      }).join('');
    }
  }
}

function formatearCortoCOP(valor) {
  const num = Number(valor) || 0;
  if (num <= 0) return '$0';
  if (num >= 1000000) {
    const m = num / 1000000;
    return `$${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (num >= 1000) {
    return `$${Math.round(num / 1000)}k`;
  }
  return `$${Math.round(num)}`;
}

function construirSerieGanancias(atendidos, confirmados, periodo, desde, hasta) {
  const monto = (r) => (Number(r.precio) || 0) + (Number(r.domicilioRecargo) || 0);
  const listaConf = Array.isArray(confirmados) ? confirmados : [];
  const hoy = hoyLocalISO();

  if (periodo === 'dia' || periodo === 'hoy') {
    const franjas = [
      { label: '09h', detalle: '09:00 – 11:00', min: 0, max: 11, total: 0, cantidad: 0, proyeccion: 0, cantidadProy: 0 },
      { label: '11h', detalle: '11:00 – 13:00', min: 11, max: 13, total: 0, cantidad: 0, proyeccion: 0, cantidadProy: 0 },
      { label: '13h', detalle: '13:00 – 15:00', min: 13, max: 15, total: 0, cantidad: 0, proyeccion: 0, cantidadProy: 0 },
      { label: '15h', detalle: '15:00 – 17:00', min: 15, max: 17, total: 0, cantidad: 0, proyeccion: 0, cantidadProy: 0 },
      { label: '17h', detalle: '17:00 – 19:00', min: 17, max: 19, total: 0, cantidad: 0, proyeccion: 0, cantidadProy: 0 },
      { label: '19h', detalle: '19:00 – 21:00', min: 19, max: 25, total: 0, cantidad: 0, proyeccion: 0, cantidadProy: 0 }
    ];
    const ubicarFranja = (r) => {
      const hh = parseInt(String(r.hora || '09:00').split(':')[0], 10);
      const hora = Number.isFinite(hh) ? hh : 9;
      return franjas.find((f) => hora >= f.min && hora < f.max) || franjas[franjas.length - 1];
    };
    atendidos.forEach((r) => {
      const bucket = ubicarFranja(r);
      bucket.total += monto(r);
      bucket.cantidad += 1;
    });
    listaConf.forEach((r) => {
      const bucket = ubicarFranja(r);
      bucket.proyeccion += monto(r);
      bucket.cantidadProy += 1;
    });
    let idxActual = franjas.length - 1;
    if (desde > hoy) {
      idxActual = 0;
    } else if (desde === hoy) {
      const horaAhora = new Date().getHours();
      const idx = franjas.findIndex((f) => horaAhora >= f.min && horaAhora < f.max);
      idxActual = idx >= 0 ? idx : franjas.length - 1;
    }
    const etiquetaDia = desde === hoy ? 'Hoy' : `${formatearCortaISO(desde)}/${desde.slice(0, 4)}`;
    return { subtitulo: `${etiquetaDia} · por franja horaria (09:00–20:00)`, puntos: franjas, idxActual };
  }

  if (periodo === 'semana') {
    const diasNombres = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
    const puntos = diasNombres.map((nombre, i) => {
      const iso = sumarDiasISO(desde, i);
      return {
        iso,
        label: nombre,
        detalle: `${nombre} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`,
        total: 0,
        cantidad: 0,
        proyeccion: 0,
        cantidadProy: 0
      };
    });
    const mapa = new Map(puntos.map((p) => [p.iso, p]));
    atendidos.forEach((r) => {
      const p = mapa.get(r.fecha);
      if (p) {
        p.total += monto(r);
        p.cantidad += 1;
      }
    });
    listaConf.forEach((r) => {
      const p = mapa.get(r.fecha);
      if (p) {
        p.proyeccion += monto(r);
        p.cantidadProy += 1;
      }
    });
    let idxActual = puntos.length - 1;
    if (desde > hoy) idxActual = 0;
    else if (hoy >= desde && hoy <= hasta) {
      const idx = puntos.findIndex((p) => p.iso === hoy);
      if (idx >= 0) idxActual = idx;
    }
    return { subtitulo: `Semana ${formatearCortaISO(desde)} – ${formatearCortaISO(hasta)} · Lunes a Domingo`, puntos, idxActual };
  }

  if (periodo === 'mes') {
    const [anioStr, mesStr] = desde.split('-');
    const anio = parseInt(anioStr, 10);
    const mes = parseInt(mesStr, 10);
    const ultimoDia = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
    const rangos = [
      [1, 7],
      [8, 14],
      [15, 21],
      [22, 28]
    ];
    if (ultimoDia > 28) rangos.push([29, ultimoDia]);
    const puntos = rangos.map(([d1, d2], idx) => ({
      d1,
      d2,
      label: `Sem ${idx + 1}`,
      detalle: `${String(d1).padStart(2, '0')}/${mesStr} – ${String(d2).padStart(2, '0')}/${mesStr}`,
      total: 0,
      cantidad: 0,
      proyeccion: 0,
      cantidadProy: 0
    }));
    atendidos.forEach((r) => {
      const dia = parseInt(String(r.fecha || '').slice(8, 10), 10);
      const bucket = puntos.find((b) => dia >= b.d1 && dia <= b.d2);
      if (bucket) {
        bucket.total += monto(r);
        bucket.cantidad += 1;
      }
    });
    listaConf.forEach((r) => {
      const dia = parseInt(String(r.fecha || '').slice(8, 10), 10);
      const bucket = puntos.find((b) => dia >= b.d1 && dia <= b.d2);
      if (bucket) {
        bucket.proyeccion += monto(r);
        bucket.cantidadProy += 1;
      }
    });
    let idxActual = puntos.length - 1;
    const mesDesde = desde.slice(0, 7);
    const mesHoy = hoy.slice(0, 7);
    if (mesDesde > mesHoy) idxActual = 0;
    else if (mesDesde === mesHoy) {
      const diaHoy = parseInt(hoy.slice(8, 10), 10);
      const idx = puntos.findIndex((b) => diaHoy >= b.d1 && diaHoy <= b.d2);
      if (idx >= 0) idxActual = idx;
    }
    return { subtitulo: `${formatearMesAnioES(`${anioStr}-${mesStr}`)} · por semanas`, puntos, idxActual };
  }

  // Rango personalizado
  const fInicio = desde <= hasta ? desde : hasta;
  const fFin = desde <= hasta ? hasta : desde;
  const dIni = new Date(`${fInicio}T12:00:00`);
  const dFin = new Date(`${fFin}T12:00:00`);
  const diffDias = Math.max(1, Math.round((dFin - dIni) / 86400000) + 1);

  if (diffDias <= 10) {
    const puntos = [];
    for (let i = 0; i < diffDias; i += 1) {
      const d = new Date(dIni);
      d.setDate(dIni.getDate() + i);
      const iso = hoyLocalISO(d);
      const corta = `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
      puntos.push({ iso, label: corta, detalle: corta, total: 0, cantidad: 0, proyeccion: 0, cantidadProy: 0 });
    }
    const mapa = new Map(puntos.map((p) => [p.iso, p]));
    atendidos.forEach((r) => {
      const p = mapa.get(r.fecha);
      if (p) {
        p.total += monto(r);
        p.cantidad += 1;
      }
    });
    listaConf.forEach((r) => {
      const p = mapa.get(r.fecha);
      if (p) {
        p.proyeccion += monto(r);
        p.cantidadProy += 1;
      }
    });
    let idxActual = puntos.length - 1;
    if (fInicio > hoy) idxActual = 0;
    else if (hoy >= fInicio && hoy <= fFin) {
      const idx = puntos.findIndex((p) => p.iso === hoy);
      if (idx >= 0) idxActual = idx;
    }
    return { subtitulo: `Del ${fInicio} al ${fFin} · por día`, puntos, idxActual };
  }

  const numTramos = 7;
  const paso = Math.ceil(diffDias / numTramos);
  const puntos = [];
  for (let start = 0; start < diffDias; start += paso) {
    const end = Math.min(diffDias - 1, start + paso - 1);
    const d1 = new Date(dIni);
    d1.setDate(dIni.getDate() + start);
    const d2 = new Date(dIni);
    d2.setDate(dIni.getDate() + end);
    const iso1 = hoyLocalISO(d1);
    const iso2 = hoyLocalISO(d2);
    const c1 = `${iso1.slice(8, 10)}/${iso1.slice(5, 7)}`;
    const c2 = `${iso2.slice(8, 10)}/${iso2.slice(5, 7)}`;
    puntos.push({
      iso1,
      iso2,
      label: c1,
      detalle: c1 === c2 ? c1 : `${c1} – ${c2}`,
      total: 0,
      cantidad: 0,
      proyeccion: 0,
      cantidadProy: 0
    });
  }
  atendidos.forEach((r) => {
    const bucket = puntos.find((b) => r.fecha >= b.iso1 && r.fecha <= b.iso2);
    if (bucket) {
      bucket.total += monto(r);
      bucket.cantidad += 1;
    }
  });
  listaConf.forEach((r) => {
    const bucket = puntos.find((b) => r.fecha >= b.iso1 && r.fecha <= b.iso2);
    if (bucket) {
      bucket.proyeccion += monto(r);
      bucket.cantidadProy += 1;
    }
  });
  let idxActual = puntos.length - 1;
  if (fInicio > hoy) idxActual = 0;
  else if (hoy >= fInicio && hoy <= fFin) {
    const idx = puntos.findIndex((b) => hoy >= b.iso1 && hoy <= b.iso2);
    if (idx >= 0) idxActual = idx;
  }
  return { subtitulo: `Del ${fInicio} al ${fFin} · agrupado`, puntos, idxActual };
}

function calcularEscalaRedondaCOP(maxVal) {
  if (!Number.isFinite(maxVal) || maxVal <= 0) {
    return { escalaMax: 1, valores: [0] };
  }
  const pasos = [
    5000, 10000, 20000, 25000, 50000,
    100000, 200000, 250000, 500000,
    1000000, 2000000, 5000000
  ];
  let paso = pasos[pasos.length - 1];
  let intervalos = 3;
  for (const p of pasos) {
    if (p * 2 >= maxVal) {
      paso = p;
      intervalos = 2;
      break;
    }
    if (p * 3 >= maxVal) {
      paso = p;
      intervalos = 3;
      break;
    }
  }
  const escalaMax = paso * intervalos;
  const valores = [];
  for (let i = 0; i <= intervalos; i += 1) {
    valores.push(paso * i);
  }
  return { escalaMax, valores };
}

function renderizarGraficoGanancias(atendidos, confirmados, periodo, desde, hasta) {
  const svgHost = document.getElementById('gananciasChartSvgHost');
  const emptyEl = document.getElementById('gananciasChartEmpty');
  const tooltipEl = document.getElementById('gananciasChartTooltip');
  const subtitleEl = document.getElementById('gananciasChartSubtitle');
  if (!svgHost) return;

  const { subtitulo, puntos, idxActual } = construirSerieGanancias(atendidos, confirmados, periodo, desde, hasta);
  if (subtitleEl) subtitleEl.textContent = subtitulo;
  if (tooltipEl) tooltipEl.hidden = true;

  const maxVal = puntos.reduce((m, p) => Math.max(m, p.total + p.proyeccion), 0);
  const tieneDatos = maxVal > 0;
  const hayProyeccion = puntos.some((p) => p.proyeccion > 0);
  if (emptyEl) emptyEl.hidden = tieneDatos;

  const W = 460;
  const H = 160;
  const padL = 58;
  const padR = 14;
  const padT = 14;
  const padB = 26;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const baseY = padT + chartH;
  const { escalaMax, valores } = tieneDatos
    ? calcularEscalaRedondaCOP(maxVal)
    : { escalaMax: 1, valores: [0] };

  const n = Math.max(1, puntos.length);
  const slotW = chartW / n;
  const barW = Math.min(34, slotW * 0.56);

  const coords = puntos.map((p, i) => {
    const cx = padL + slotW * i + slotW / 2;
    const ratio = tieneDatos ? Math.max(0, Math.min(1, p.total / escalaMax)) : 0;
    const barH = ratio * chartH;
    const cy = baseY - barH;
    const totalProy = p.total + p.proyeccion;
    const ratioProy = tieneDatos ? Math.max(0, Math.min(1, totalProy / escalaMax)) : 0;
    const barHProy = ratioProy * chartH;
    const cyProy = baseY - barHProy;
    return {
      ...p,
      idx: i,
      cx,
      cy,
      barH,
      cyProy,
      barHProy,
      totalProy,
      barX: cx - barW / 2,
      slotX: padL + slotW * i
    };
  });

  const yTicks = valores.map((val) => ({
    y: baseY - (val / escalaMax) * chartH,
    label: formatearCOP(val)
  }));

  const gridSvg = yTicks.map((t) => `
    <line class="ganancias-chart-grid" x1="${padL}" y1="${t.y.toFixed(1)}" x2="${W - padR}" y2="${t.y.toFixed(1)}" />
    <text class="ganancias-chart-ylabel" x="${padL - 6}" y="${(t.y + 3).toFixed(1)}" text-anchor="end">${esc(t.label)}</text>
  `).join('');

  // Índice hasta donde llega lo Recaudado (al menos hasta el período actual o el último punto con recaudado)
  let ultimoRecaudadoIdx = -1;
  coords.forEach((c, i) => {
    if (c.total > 0) ultimoRecaudadoIdx = i;
  });
  const corteRecaudadoIdx = Math.min(coords.length - 1, Math.max(idxActual ?? 0, ultimoRecaudadoIdx));
  const coordsRecaudado = coords.slice(0, corteRecaudadoIdx + 1);
  const linePath = coordsRecaudado.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.cx.toFixed(1)},${c.cy.toFixed(1)}`).join(' ');
  const areaPath = coordsRecaudado.length > 0
    ? `${linePath} L${coordsRecaudado[coordsRecaudado.length - 1].cx.toFixed(1)},${baseY.toFixed(1)} L${coordsRecaudado[0].cx.toFixed(1)},${baseY.toFixed(1)} Z`
    : '';

  // Tramo de proyección desde el período actual (o primer punto con proyección si es antes) hacia adelante
  let projPath = '';
  if (hayProyeccion && coords.length > 0) {
    const inicioProj = Math.min(idxActual ?? 0, coords.findIndex((c) => c.proyeccion > 0));
    const startIdx = inicioProj >= 0 ? inicioProj : 0;
    const coordsProj = coords.slice(startIdx);
    if (coordsProj.length >= 2) {
      projPath = coordsProj.map((c, i) => {
        const y = i === 0 && c.proyeccion === 0 ? c.cy : c.cyProy;
        return `${i === 0 ? 'M' : 'L'}${c.cx.toFixed(1)},${y.toFixed(1)}`;
      }).join(' ');
    }
  }

  const colsSvg = coords.map((c) => {
    const r = c.barH > 4 ? 4 : 0;
    const barPath = c.barH > 0
      ? `M${c.barX.toFixed(1)},${baseY.toFixed(1)} L${c.barX.toFixed(1)},${(c.cy + r).toFixed(1)} Q${c.barX.toFixed(1)},${c.cy.toFixed(1)} ${(c.barX + r).toFixed(1)},${c.cy.toFixed(1)} L${(c.barX + barW - r).toFixed(1)},${c.cy.toFixed(1)} Q${(c.barX + barW).toFixed(1)},${c.cy.toFixed(1)} ${(c.barX + barW).toFixed(1)},${(c.cy + r).toFixed(1)} L${(c.barX + barW).toFixed(1)},${baseY.toFixed(1)} Z`
      : '';
    const projH = Math.max(0, c.cy - c.cyProy);
    const projBarPath = c.proyeccion > 0 && projH > 0
      ? `M${c.barX.toFixed(1)},${c.cy.toFixed(1)} L${c.barX.toFixed(1)},${c.cyProy.toFixed(1)} L${(c.barX + barW).toFixed(1)},${c.cyProy.toFixed(1)} L${(c.barX + barW).toFixed(1)},${c.cy.toFixed(1)} Z`
      : '';
    const mostrarDotRec = c.idx <= corteRecaudadoIdx;
    return `
      <g class="ganancias-chart-col" data-idx="${c.idx}">
        ${projBarPath ? `<path class="ganancias-chart-bar-proj" d="${projBarPath}" fill="url(#ganProjGrad)" stroke="rgba(239, 68, 68, 0.55)" stroke-width="1" stroke-dasharray="3 2" />` : ''}
        ${barPath ? `<path class="ganancias-chart-bar" d="${barPath}" fill="url(#ganBarGrad)" />` : ''}
        ${mostrarDotRec ? `<circle class="ganancias-chart-dot" cx="${c.cx.toFixed(1)}" cy="${c.cy.toFixed(1)}" r="${tieneDatos ? 3.5 : 2.5}" opacity="${tieneDatos ? 1 : 0.45}" />` : ''}
        ${c.proyeccion > 0 ? `<circle class="ganancias-chart-dot-proj" cx="${c.cx.toFixed(1)}" cy="${c.cyProy.toFixed(1)}" r="3.5" />` : ''}
        <text class="ganancias-chart-xlabel" x="${c.cx.toFixed(1)}" y="${H - 6}">${esc(c.label)}</text>
        <rect class="ganancias-chart-hit" x="${c.slotX.toFixed(1)}" y="${padT}" width="${slotW.toFixed(1)}" height="${chartH + padB}" />
      </g>
    `;
  }).join('');

  svgHost.innerHTML = `
    <svg class="ganancias-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de recaudado y proyección de citas confirmadas">
      <defs>
        <linearGradient id="ganBarGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.68" />
          <stop offset="100%" stop-color="#1d4ed8" stop-opacity="0.18" />
        </linearGradient>
        <linearGradient id="ganProjGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ef4444" stop-opacity="0.45" />
          <stop offset="100%" stop-color="#dc2626" stop-opacity="0.12" />
        </linearGradient>
        <linearGradient id="ganAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#f8fafc" stop-opacity="0.22" />
          <stop offset="100%" stop-color="#f8fafc" stop-opacity="0.0" />
        </linearGradient>
      </defs>
      ${gridSvg}
      ${tieneDatos && areaPath ? `<path d="${areaPath}" fill="url(#ganAreaGrad)" />` : ''}
      ${linePath ? `<path d="${linePath}" fill="none" stroke="#f8fafc" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity="${tieneDatos ? 1 : 0.35}" />` : ''}
      ${projPath ? `<path d="${projPath}" fill="none" stroke="#ef4444" stroke-width="2.2" stroke-dasharray="5 4" stroke-linecap="round" stroke-linejoin="round" />` : ''}
      ${colsSvg}
    </svg>
  `;

  const svgEl = svgHost.querySelector('.ganancias-chart-svg');
  if (!svgEl || !tooltipEl) return;

  const seleccionarColumna = (idx) => {
    const p = coords[idx];
    if (!p) return;
    svgEl.querySelectorAll('.ganancias-chart-col').forEach((col) => {
      col.classList.toggle('is-active', Number(col.dataset.idx) === idx);
    });
    const cortesTxt = p.cantidad === 1 ? '1 corte' : `${p.cantidad} cortes`;
    const proyTxt = p.proyeccion > 0
      ? ` · Proy: +${formatearCOP(p.proyeccion)} (${p.cantidadProy} conf.)`
      : '';
    tooltipEl.innerHTML = `<strong>${esc(p.detalle)}</strong>Recaudado: ${esc(formatearCOP(p.total))} (${esc(cortesTxt)})${esc(proyTxt)}`;
    tooltipEl.hidden = false;
  };

  const limpiarSeleccion = () => {
    svgEl.querySelectorAll('.ganancias-chart-col.is-active').forEach((col) => col.classList.remove('is-active'));
    tooltipEl.hidden = true;
  };

  svgEl.querySelectorAll('.ganancias-chart-col').forEach((col) => {
    const idx = Number(col.dataset.idx);
    col.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'touch') seleccionarColumna(idx);
    });
    col.addEventListener('click', (e) => {
      e.stopPropagation();
      seleccionarColumna(idx);
    });
  });

  svgEl.addEventListener('mouseleave', () => limpiarSeleccion());
}

function abrirModalServicio(servicio = null) {
  const modal = document.getElementById('modalServicio');
  const form = document.getElementById('formServicioBarbero');
  const titulo = document.getElementById('modalServicioTitulo');
  const idInput = document.getElementById('srvIdEdit');
  const nombreInput = document.getElementById('srvNombre');
  const precioInput = document.getElementById('srvPrecio');
  const durInput = document.getElementById('srvDuracion');
  const descInput = document.getElementById('srvDescripcion');
  const activoSelect = document.getElementById('srvActivo');
  const btnGuardar = document.getElementById('btnGuardarServicio');
  if (!modal || !form) return;

  form.reset();
  if (servicio) {
    if (titulo) titulo.textContent = 'Editar servicio';
    if (idInput) idInput.value = servicio.id || '';
    if (nombreInput) nombreInput.value = servicio.nombre || '';
    if (precioInput) precioInput.value = String(servicio.precio ?? 0);
    if (durInput) durInput.value = String(servicio.duracionMinutos || 30);
    if (descInput) descInput.value = servicio.descripcion || '';
    if (activoSelect) activoSelect.value = servicio.activo === false ? 'false' : 'true';
    if (btnGuardar) btnGuardar.textContent = 'Guardar cambios';
  } else {
    if (titulo) titulo.textContent = 'Crear servicio';
    if (idInput) idInput.value = '';
    if (durInput) durInput.value = '30';
    if (activoSelect) activoSelect.value = 'true';
    if (btnGuardar) btnGuardar.textContent = 'Guardar servicio';
  }

  modal.classList.add('active');
  setTimeout(() => nombreInput?.focus(), 60);
}

function cerrarModalServicio() {
  const modal = document.getElementById('modalServicio');
  if (modal) modal.classList.remove('active');
}

function configurarEventosServicios() {
  const modal = document.getElementById('modalServicio');
  const form = document.getElementById('formServicioBarbero');
  const btnCrear = document.getElementById('btnCrearServicio');
  const btnCerrar = document.getElementById('btnCerrarModalServicio');
  const idInput = document.getElementById('srvIdEdit');
  const nombreInput = document.getElementById('srvNombre');
  const precioInput = document.getElementById('srvPrecio');
  const durInput = document.getElementById('srvDuracion');
  const descInput = document.getElementById('srvDescripcion');
  const activoSelect = document.getElementById('srvActivo');
  const btnGuardar = document.getElementById('btnGuardarServicio');
  if (!form) return;

  if (btnCrear) {
    btnCrear.addEventListener('click', () => abrirModalServicio(null));
  }
  if (btnCerrar) {
    btnCerrar.addEventListener('click', cerrarModalServicio);
  }
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) cerrarModalServicio();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal?.classList.contains('active')) {
      cerrarModalServicio();
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (btnGuardar) btnGuardar.disabled = true;
    try {
      await guardarServicioBarberoAsync({
        id: idInput?.value || undefined,
        nombre: nombreInput?.value || '',
        precio: precioInput?.value || 0,
        duracionMinutos: durInput?.value || 30,
        descripcion: descInput?.value || '',
        activo: activoSelect ? activoSelect.value !== 'false' : true
      });
      mostrarToast('Servicio guardado y sincronizado.', 'success');
      cerrarModalServicio();
      await cargarServiciosAsync({ incluirInactivos: true });
      poblarSelectServiciosManual();
      renderizarServiciosBarbero();
    } catch (err) {
      mostrarToast(err.message || 'No se pudo guardar el servicio.', 'error');
    } finally {
      if (btnGuardar) btnGuardar.disabled = false;
    }
  });
}

function renderizarServiciosBarbero() {
  const listaEl = document.getElementById('serviciosBarberoLista');
  if (!listaEl) return;
  const servicios = obtenerServiciosCatalogo({ incluirInactivos: true });
  if (servicios.length === 0) {
    listaEl.innerHTML = '<p style="color: var(--text-muted);">No hay servicios registrados.</p>';
    return;
  }

  listaEl.innerHTML = servicios.map((s) => `
    <div class="servicio-admin-card ${s.activo === false ? 'is-inactive' : ''}">
      <div>
        <strong>${esc(s.nombre)}</strong>
        <span class="tag-badge ${s.activo === false ? 'cancelado' : 'completado'}" style="margin-left: 6px;">
          ${s.activo === false ? 'Inactivo' : 'Activo'}
        </span>
        <div style="font-size: 0.84rem; color: var(--text-muted); margin-top: 4px;">
          ${esc(formatearCOP(s.precio))} · ${esc(s.duracionMinutos)} min
          ${s.descripcion ? ` · ${esc(s.descripcion)}` : ''}
        </div>
      </div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">
        <button type="button" class="nav-btn" data-srv-edit="${esc(s.id)}">✏️ Editar</button>
        <button type="button" class="nav-btn" data-srv-toggle="${esc(s.id)}" data-srv-activo="${s.activo === false ? '0' : '1'}">
          ${s.activo === false ? 'Activar' : 'Desactivar'}
        </button>
      </div>
    </div>
  `).join('');

  listaEl.querySelectorAll('[data-srv-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = servicios.find((x) => x.id === btn.dataset.srvEdit);
      if (!s) return;
      abrirModalServicio(s);
    });
  });

  listaEl.querySelectorAll('[data-srv-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.srvToggle;
      const activoActual = btn.dataset.srvActivo === '1';
      try {
        await alternarActivoServicioAsync(id, !activoActual);
        mostrarToast(`Servicio ${!activoActual ? 'activado' : 'desactivado'}.`, 'info');
        await cargarServiciosAsync({ incluirInactivos: true });
        poblarSelectServiciosManual();
        renderizarServiciosBarbero();
      } catch (err) {
        mostrarToast(err.message || 'No se pudo cambiar el estado.', 'error');
      }
    });
  });
}

async function cargarDatosCuentaBarbero() {
  sincronizarEnlacesPortalCuenta();
  const nombreIn = document.getElementById('cuentaNombre');
  const emailIn = document.getElementById('cuentaEmail');
  const pistaIn = document.getElementById('cuentaPistaPassword');
  if (!emailIn) return;
  const actual = obtenerBarberoActualSupabase();
  if (actual) {
    if (nombreIn && !nombreIn.value) nombreIn.value = actual.nombre || 'Frank';
    emailIn.value = actual.email || '';
  }
  const [perfil] = await Promise.all([
    obtenerPerfilBarberoAsync().catch(() => null),
    sincronizarWhatsappActivoAsync().catch(() => null)
  ]);
  if (perfil) {
    if (nombreIn && perfil.nombre) nombreIn.value = perfil.nombre;
    if (perfil.email) emailIn.value = perfil.email;
    if (pistaIn) pistaIn.value = perfil.pista_password || '';
  }
  sincronizarEnlacesPortalCuenta();
}

const DIAS_SEMANA_UI = [
  { dia: 1, nombre: 'Lunes' },
  { dia: 2, nombre: 'Martes' },
  { dia: 3, nombre: 'Miércoles' },
  { dia: 4, nombre: 'Jueves' },
  { dia: 5, nombre: 'Viernes' },
  { dia: 6, nombre: 'Sábado' },
  { dia: 0, nombre: 'Domingo' }
];

function generarOpcionesHoraSelect(desdeMin, hastaMin, valorSeleccionado) {
  const opts = [];
  for (let m = desdeMin; m <= hastaMin; m += 30) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    const val = `${hh}:${mm}`;
    const h12 = Math.floor(m / 60) > 12 ? Math.floor(m / 60) - 12 : Math.floor(m / 60);
    const ampm = Math.floor(m / 60) >= 12 ? 'PM' : 'AM';
    const label = `${val} (${h12}:${mm} ${ampm})`;
    const sel = val === valorSeleccionado ? ' selected' : '';
    opts.push(`<option value="${val}"${sel}>${label}</option>`);
  }
  return opts.join('');
}

function renderizarHorarioSemanalConfig(semanalOverride = null) {
  const cont = document.getElementById('horarioSemanalLista');
  if (!cont) return;
  const semanal = semanalOverride || obtenerHorarioSemanal();
  cont.innerHTML = DIAS_SEMANA_UI.map(({ dia, nombre }) => {
    const cfg = semanal[dia] || HORARIO_SEMANAL_DEFAULT[dia];
    const activo = Boolean(cfg.activo);
    return `
      <div class="horario-dia-row ${activo ? '' : 'is-cerrado'}" data-dia-row="${dia}">
        <label class="horario-dia-toggle">
          <input type="checkbox" class="horario-dia-activo" data-dia="${dia}" ${activo ? 'checked' : ''}>
          <span>${nombre}</span>
        </label>
        ${activo ? `
          <select class="form-select horario-dia-select horario-dia-apertura" data-dia="${dia}" aria-label="Apertura ${nombre}">
            ${generarOpcionesHoraSelect(7 * 60, 12 * 60, cfg.apertura)}
          </select>
          <select class="form-select horario-dia-select horario-dia-cierre" data-dia="${dia}" aria-label="Cierre ${nombre}">
            ${generarOpcionesHoraSelect(12 * 60, 20 * 60, cfg.cierre)}
          </select>
        ` : `
          <span class="horario-dia-badge-off">Cerrado / Descanso</span>
        `}
      </div>
    `;
  }).join('');

  if (cont.dataset.bound !== '1') {
    cont.dataset.bound = '1';
    cont.addEventListener('change', (e) => {
      const chk = e.target.closest('.horario-dia-activo');
      if (!chk) return;
      const dia = Number(chk.dataset.dia);
      const actual = leerHorarioSemanalFormulario();
      actual[dia] = {
        ...(actual[dia] || HORARIO_SEMANAL_DEFAULT[dia]),
        activo: chk.checked
      };
      renderizarHorarioSemanalConfig(actual);
    });
  }
}

function leerHorarioSemanalFormulario() {
  const actual = obtenerHorarioSemanal();
  const cont = document.getElementById('horarioSemanalLista');
  if (!cont) return actual;
  for (const { dia } of DIAS_SEMANA_UI) {
    const chk = cont.querySelector(`.horario-dia-activo[data-dia="${dia}"]`);
    const ap = cont.querySelector(`.horario-dia-apertura[data-dia="${dia}"]`);
    const ci = cont.querySelector(`.horario-dia-cierre[data-dia="${dia}"]`);
    actual[dia] = {
      activo: chk ? chk.checked : actual[dia].activo,
      apertura: ap ? ap.value : actual[dia].apertura,
      cierre: ci ? ci.value : actual[dia].cierre
    };
  }
  return actual;
}

function abrirModalQrPortal() {
  const modal = document.getElementById('modalQrPortal');
  const wrap = document.getElementById('qrCanvasWrap');
  const urlLabel = document.getElementById('qrPortalUrlLabel');
  const urlClientes = obtenerUrlPortalClientesActual();
  if (!modal || !wrap) return;
  try {
    wrap.innerHTML = generarQRSvg(urlClientes, { size: 220, margin: 4 });
    if (urlLabel) urlLabel.textContent = urlClientes;
    modal.classList.add('active');
  } catch (err) {
    mostrarToast(err?.message || 'No se pudo generar el código QR.', 'error');
  }
}

function descargarQrComoPng() {
  const svgEl = document.querySelector('#qrCanvasWrap svg');
  if (!svgEl) return;
  const svgText = new XMLSerializer().serializeToString(svgEl);
  const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = 'frankbarber-qr-reservas.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    mostrarToast('QR descargado en PNG.', 'success');
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    mostrarToast('No se pudo exportar el QR.', 'error');
  };
  img.src = url;
}

function configurarEventosCuenta() {
  sincronizarEnlacesPortalCuenta();

  const btnCompartir = document.getElementById('btnCuentaCompartir');
  if (btnCompartir) {
    btnCompartir.addEventListener('click', compartirEnlacePortalClientes);
  }

  const btnWaLink = document.getElementById('btnCuentaWhatsappLink');
  if (btnWaLink) {
    btnWaLink.addEventListener('click', () => {
      const urlClientes = obtenerUrlPortalClientesActual();
      const texto = encodeURIComponent(`Reserva tu turno en ${NEGOCIO_CONFIG.nombre} aquí: ${urlClientes}`);
      window.open(`https://wa.me/?text=${texto}`, '_blank', 'noopener,noreferrer');
    });
  }

  const btnQr = document.getElementById('btnCuentaGenerarQr');
  if (btnQr) {
    btnQr.addEventListener('click', abrirModalQrPortal);
  }

  const modalQr = document.getElementById('modalQrPortal');
  const btnCerrarQr = document.getElementById('btnCerrarModalQr');
  if (btnCerrarQr && modalQr) {
    btnCerrarQr.addEventListener('click', () => modalQr.classList.remove('active'));
    modalQr.addEventListener('click', (e) => {
      if (e.target === modalQr) modalQr.classList.remove('active');
    });
  }

  const btnCopiarQr = document.getElementById('btnCopiarDesdeQr');
  if (btnCopiarQr) {
    btnCopiarQr.addEventListener('click', async () => {
      const urlClientes = obtenerUrlPortalClientesActual();
      try {
        await copiarTextoAlPortapapeles(urlClientes);
        mostrarToast('Enlace de reservas copiado.', 'success');
      } catch {
        mostrarToast(`Copia este enlace: ${urlClientes}`, 'info');
      }
    });
  }

  const btnDescargarQr = document.getElementById('btnDescargarQr');
  if (btnDescargarQr) {
    btnDescargarQr.addEventListener('click', descargarQrComoPng);
  }

  const btnCuentaLogout = document.getElementById('btnCuentaLogout');
  if (btnCuentaLogout) {
    btnCuentaLogout.addEventListener('click', cerrarSesionPanel);
  }

  const vincularModalCuenta = (modalId, closeIds, onOpen) => {
    const modal = document.getElementById(modalId);
    if (!modal) return { abrir: () => {}, cerrar: () => {} };
    const abrir = () => {
      if (typeof onOpen === 'function') onOpen();
      modal.classList.add('active');
    };
    const cerrar = () => modal.classList.remove('active');
    closeIds.forEach((id) => {
      document.getElementById(id)?.addEventListener('click', cerrar);
    });
    modal.addEventListener('click', (e) => {
      if (e.target === modal) cerrar();
    });
    return { abrir, cerrar, modal };
  };

  const modalDatosCtrl = vincularModalCuenta(
    'modalDatosSeguridad',
    ['btnCerrarModalDatosSeguridad', 'btnCancelarModalDatosSeguridad'],
    () => {
      const passEl = document.getElementById('cuentaPasswordNueva');
      if (passEl) {
        passEl.value = '';
        if (passEl.type !== 'password') {
          document.getElementById('btnToggleCuentaPassword')?.click();
        }
      }
      cargarDatosCuentaBarbero().catch(() => {});
    }
  );
  document.getElementById('btnAbrirModalDatosSeguridad')?.addEventListener('click', modalDatosCtrl.abrir);

  const modalHorarioCtrl = vincularModalCuenta(
    'modalHorarioSemanal',
    ['btnCerrarModalHorarioSemanal', 'btnCancelarModalHorarioSemanal'],
    () => {
      renderizarHorarioSemanalConfig();
    }
  );
  document.getElementById('btnAbrirModalHorarioSemanal')?.addEventListener('click', modalHorarioCtrl.abrir);

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (modalDatosCtrl.modal?.classList.contains('active')) modalDatosCtrl.cerrar();
    if (modalHorarioCtrl.modal?.classList.contains('active')) modalHorarioCtrl.cerrar();
    if (modalQr?.classList.contains('active')) modalQr.classList.remove('active');
  });

  const formHorario = document.getElementById('formHorarioSemanal');
  if (formHorario) {
    formHorario.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnGuardarHorarioSemanal');
      const nuevo = leerHorarioSemanalFormulario();
      for (const { dia, nombre } of DIAS_SEMANA_UI) {
        if (nuevo[dia].activo && horaAMinutos(nuevo[dia].cierre) <= horaAMinutos(nuevo[dia].apertura)) {
          mostrarToast(`En ${nombre}, la hora de cierre debe ser mayor a la de apertura.`, 'error');
          return;
        }
      }
      if (btn) btn.disabled = true;
      try {
        await guardarHorarioSemanalAsync(nuevo);
        renderizarHorarioSemanalConfig();
        await cargarTurnos();
        modalHorarioCtrl.cerrar();
        mostrarToast('Horario semanal guardado y sincronizado.', 'success');
      } catch (err) {
        mostrarToast(err?.message || 'No se pudo guardar el horario semanal.', 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }

  const btnRestaurarHorario = document.getElementById('btnRestaurarHorarioBase');
  if (btnRestaurarHorario) {
    btnRestaurarHorario.addEventListener('click', async () => {
      btnRestaurarHorario.disabled = true;
      try {
        await guardarHorarioSemanalAsync(HORARIO_SEMANAL_DEFAULT);
        renderizarHorarioSemanalConfig();
        await cargarTurnos();
        mostrarToast('Horario base (09:00–20:00) restaurado.', 'info');
      } catch (err) {
        mostrarToast(err?.message || 'No se pudo restaurar el horario base.', 'error');
      } finally {
        btnRestaurarHorario.disabled = false;
      }
    });
  }

  const form = document.getElementById('formCuentaBarbero');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btnGuardarCuenta');
      const nombre = document.getElementById('cuentaNombre')?.value.trim() || '';
      const email = document.getElementById('cuentaEmail')?.value.trim() || '';
      const password = document.getElementById('cuentaPasswordNueva')?.value || '';
      const pistaPassword = document.getElementById('cuentaPistaPassword')?.value.trim() || '';
      if (password && password.length < 6) {
        mostrarToast('La nueva contraseña debe tener al menos 6 caracteres.', 'error');
        return;
      }
      if (btn) btn.disabled = true;
      try {
        await actualizarCuentaBarberoAsync({ email, password: password || undefined, pistaPassword, nombre });
        const passEl = document.getElementById('cuentaPasswordNueva');
        if (passEl) passEl.value = '';
        actualizarCabeceraBarbero(true);
        sincronizarEnlacesPortalCuenta();
        modalDatosCtrl.cerrar();
        mostrarToast('Cuenta y seguridad actualizadas.', 'success');
      } catch (err) {
        mostrarToast(err.message || 'No se pudieron guardar los cambios.', 'error');
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }
}

function esTurnoColaPrioritaria(reserva) {
  if (!reserva || reserva.estado !== 'pendiente') return false;
  const creadoMs = reserva.creadoEn ? Date.parse(reserva.creadoEn) : NaN;
  if (!Number.isFinite(creadoMs)) return false;
  if (!estadoBarberoActivo && estadoBarberoDesde) {
    const desdeMs = Date.parse(estadoBarberoDesde);
    if (Number.isFinite(desdeMs) && creadoMs >= desdeMs) return true;
  }
  const ventana = obtenerVentanaColaPrioritaria();
  if (ventana && ventana.desde) {
    const desdeMs = Date.parse(ventana.desde);
    if (Number.isFinite(desdeMs) && creadoMs >= desdeMs) return true;
  }
  return false;
}

function aplicarEstadoBarberoBtnUI(activo, desde = null) {
  estadoBarberoActivo = Boolean(activo);
  estadoBarberoDesde = desde || null;
  const botones = [
    document.getElementById('btnEstadoBarbero'),
    document.getElementById('btnCuentaEstadoBarbero')
  ].filter(Boolean);
  botones.forEach((btn) => {
    const label = btn.querySelector('.status-label');
    btn.classList.remove('is-activo', 'is-inactivo');
    if (estadoBarberoActivo) {
      btn.classList.add('is-activo');
      btn.setAttribute('aria-pressed', 'true');
      btn.title = 'Estás Activo (recibiendo alertas). Toca para pasar a Inactivo.';
      if (label) label.textContent = 'Activo';
    } else {
      btn.classList.add('is-inactivo');
      btn.setAttribute('aria-pressed', 'false');
      btn.title = 'Estás Inactivo (alertas silenciadas). Toca para volver a Activo.';
      if (label) label.textContent = 'Inactivo';
    }
  });
  const descEl = document.getElementById('cuentaEstadoDesc');
  if (descEl) {
    descEl.textContent = estadoBarberoActivo
      ? 'Activo: recibiendo turnos y alertas normalmente.'
      : 'Inactivo: alertas silenciadas; los nuevos turnos quedan en cola prioritaria.';
  }
}

async function sincronizarEstadoBarberoPanel() {
  try {
    const res = await obtenerEstadoBarberoAsync();
    aplicarEstadoBarberoBtnUI(res?.activo !== false, res?.desde || null);
  } catch (_) {
    aplicarEstadoBarberoBtnUI(true, null);
  }
}

function configurarNotificacionesBarbero() {
  const botones = [
    document.getElementById('btnEstadoBarbero'),
    document.getElementById('btnCuentaEstadoBarbero')
  ].filter(Boolean);
  if (botones.length === 0) return;

  const alternar = async () => {
    const siguiente = !estadoBarberoActivo;
    botones.forEach((b) => { b.disabled = true; });
    try {
      const res = await cambiarEstadoBarberoAsync(siguiente);
      aplicarEstadoBarberoBtnUI(res?.activo !== false, res?.desde || null);
      if (siguiente) {
        if ('Notification' in window && Notification.permission === 'default') {
          Notification.requestPermission().catch(() => {});
        }
        reproducirAvisoSonoro();
        mostrarToast('Jornada activa: alertas habilitadas y turnos en pausa colocados de primero.', 'success');
        await cargarTurnos();
      } else {
        mostrarToast('Modo Inactivo: alertas silenciadas. Las nuevas reservas quedarán en cola prioritaria.', 'info');
      }
    } catch (err) {
      mostrarToast(err?.message || 'No se pudo cambiar tu estado de disponibilidad.', 'error');
    } finally {
      botones.forEach((b) => { b.disabled = false; });
    }
  };

  botones.forEach((btn) => {
    if (btn.dataset.bound === '1') return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', alternar);
  });
}

function reproducirAvisoSonoro() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch (_) {}
}

function notificarNuevoTurno(reserva) {
  if (!estadoBarberoActivo) return;
  reproducirAvisoSonoro();
  const msg = `Nuevo turno: ${reserva.cliente} (${reserva.fecha} ${reserva.hora})`;
  mostrarToast(msg, 'success');
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification('Frank Barber • Nuevo turno', {
        body: msg,
        tag: `frankbarber-${reserva.id || `${reserva.fecha}-${reserva.hora}`}`
      });
    } catch (_) {}
  }
}

function iniciarNotificacionesTiempoReal() {
  detenerNotificacionesTiempoReal();
  if (!esModoSupabase()) return;

  // Polling de respaldo cada 25s
  pollingTimer = setInterval(() => {
    if (tieneSesionBarberoSupabase()) {
      cargarTurnos();
    }
  }, 25000);

  // Suscripción Supabase Realtime por WebSocket
  try {
    const wsUrl = SUPABASE_CONFIG.url.replace(/^https:/, 'wss:') + `/realtime/v1/websocket?apikey=${encodeURIComponent(SUPABASE_CONFIG.anonKey)}&vsn=1.0.0`;
    realtimeWs = new WebSocket(wsUrl);
    let ref = 1;
    realtimeWs.onopen = () => {
      realtimeWs.send(JSON.stringify({
        topic: 'realtime:public:reservas',
        event: 'phx_join',
        payload: {
          config: {
            postgres_changes: [{ event: 'INSERT', schema: 'public', table: 'reservas' }]
          }
        },
        ref: String(ref++)
      }));
      realtimeHeartbeat = setInterval(() => {
        if (realtimeWs && realtimeWs.readyState === WebSocket.OPEN) {
          realtimeWs.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(ref++) }));
        }
      }, 25000);
    };
    realtimeWs.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.event === 'postgres_changes' && msg.payload?.data?.type === 'INSERT') {
          cargarTurnos();
        }
      } catch (_) {}
    };
  } catch (_) {}
}

function detenerNotificacionesTiempoReal() {
  if (pollingTimer) {
    clearInterval(pollingTimer);
    pollingTimer = null;
  }
  if (realtimeHeartbeat) {
    clearInterval(realtimeHeartbeat);
    realtimeHeartbeat = null;
  }
  if (realtimeWs) {
    try { realtimeWs.close(); } catch (_) {}
    realtimeWs = null;
  }
}

function mostrarToast(mensaje, tipo = 'info') {
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${tipo}`;
  const icono = document.createElement('span');
  icono.textContent = tipo === 'success' ? '✅' : tipo === 'error' ? '⚠️' : 'ℹ️';
  const texto = document.createElement('span');
  texto.textContent = String(mensaje);
  toast.append(icono, texto);

  container.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 3500);
}

function registrarServiceWorker() {
  registrarServiceWorkerActualizable();
}

/* ==========================================================================
   PESTAÑA CLIENTES, HISTORIAL Y FIDELIDAD SELECTIVA
   ========================================================================== */

function normalizarClaveCliente(reserva) {
  const telNorm = normalizarTelefonoCO(reserva?.telefono || '');
  if (telNorm) return telNorm;
  const digitos = String(reserva?.telefono || '').replace(/\D/g, '');
  if (digitos.length >= 7) return `tel:${digitos}`;
  const nombre = String(reserva?.cliente || 'cliente').trim().toLowerCase().replace(/\s+/g, ' ');
  return `nom:${nombre}`;
}

function formatearFechaCortaCliente(fechaISO) {
  if (!fechaISO || !/^\d{4}-\d{2}-\d{2}$/.test(fechaISO)) return fechaISO || '—';
  const [y, m, d] = fechaISO.split('-');
  return `${d}/${m}/${y}`;
}

function calcularFrecuenciaCliente(visitasValidas = []) {
  const ordenadas = [...visitasValidas].sort((a, b) =>
    a.fecha.localeCompare(b.fecha) || String(a.hora || '').localeCompare(String(b.hora || ''))
  );
  const totalValidas = ordenadas.length;
  const completadas = ordenadas.filter((r) => r.estado === 'completado').length;

  if (totalValidas === 0) {
    return {
      diasPromedio: null,
      etiqueta: 'Sin visitas aún',
      esRecurrenteSugerido: false
    };
  }

  if (totalValidas === 1) {
    return {
      diasPromedio: null,
      etiqueta: '1 visita registrada / ocasional',
      esRecurrenteSugerido: false
    };
  }

  const fechasUnicas = Array.from(new Set(ordenadas.map((r) => r.fecha).filter(Boolean))).sort();
  if (fechasUnicas.length < 2) {
    return {
      diasPromedio: 0,
      etiqueta: `${totalValidas} visitas (mismo día)`,
      esRecurrenteSugerido: completadas >= 2
    };
  }

  let sumaDias = 0;
  for (let i = 1; i < fechasUnicas.length; i++) {
    const msA = new Date(`${fechasUnicas[i - 1]}T12:00:00`).getTime();
    const msB = new Date(`${fechasUnicas[i]}T12:00:00`).getTime();
    sumaDias += Math.max(0, Math.round((msB - msA) / 86400000));
  }
  const diasPromedio = Math.round(sumaDias / (fechasUnicas.length - 1));

  let etiqueta;
  if (diasPromedio <= 1) {
    etiqueta = 'Cada ~1 día';
  } else if (diasPromedio < 14) {
    etiqueta = `Cada ~${diasPromedio} días`;
  } else {
    const semanas = Math.max(2, Math.round(diasPromedio / 7));
    etiqueta = `Cada ~${diasPromedio} días (~${semanas} sem.)`;
  }

  // Sugerencia meramente informativa para revisión manual del barbero (nunca auto-inscribe)
  const esRecurrenteSugerido = completadas >= 2 || (totalValidas >= 2 && diasPromedio <= 45);
  return {
    diasPromedio,
    etiqueta,
    esRecurrenteSugerido
  };
}

function consolidarClientesDesdeReservas(reservas = [], mapaFieles = {}, mapaManuales = {}) {
  const mapa = new Map();

  reservas.forEach((r) => {
    const clave = normalizarClaveCliente(r);
    let entry = mapa.get(clave);
    if (!entry) {
      entry = {
        clave,
        nombre: String(r.cliente || 'Cliente').trim(),
        telefono: normalizarTelefonoCO(r.telefono) || String(r.telefono || '').trim(),
        citas: [],
        ultimaFechaCita: '',
        esManual: false,
        creadoEn: ''
      };
      mapa.set(clave, entry);
    }

    entry.citas.push(r);
    const fechaHora = `${r.fecha || ''} ${r.hora || ''}`;
    if (fechaHora >= entry.ultimaFechaCita) {
      entry.ultimaFechaCita = fechaHora;
      if (r.cliente && String(r.cliente).trim()) {
        entry.nombre = String(r.cliente).trim();
      }
      const telActual = normalizarTelefonoCO(r.telefono) || String(r.telefono || '').trim();
      if (telActual) entry.telefono = telActual;
    }
  });

  Object.entries(mapaManuales || {}).forEach(([clave, reg]) => {
    if (!reg || typeof reg !== 'object') return;
    const tel = normalizarTelefonoCO(reg.telefono || clave) || String(reg.telefono || '').trim();
    const claveReal = tel || clave;
    const existing = mapa.get(claveReal);
    if (existing) {
      existing.esManual = true;
      if (!existing.nombre || existing.nombre === 'Cliente') {
        existing.nombre = String(reg.nombre || 'Cliente').trim();
      }
      if (!existing.telefono && tel) existing.telefono = tel;
      if (!existing.creadoEn && reg.creadoEn) existing.creadoEn = reg.creadoEn;
    } else {
      mapa.set(claveReal, {
        clave: claveReal,
        nombre: String(reg.nombre || 'Cliente').trim() || 'Cliente',
        telefono: tel,
        citas: [],
        ultimaFechaCita: '',
        esManual: true,
        creadoEn: reg.creadoEn || ''
      });
    }
  });

  const clientes = [];
  mapa.forEach((entry) => {
    const citasDesc = [...entry.citas].sort((a, b) =>
      String(b.fecha || '').localeCompare(String(a.fecha || '')) ||
      String(b.hora || '').localeCompare(String(a.hora || ''))
    );
    const citasNoCanceladas = citasDesc.filter((r) => r.estado !== 'cancelado');
    const completadas = citasDesc.filter((r) => r.estado === 'completado').length;
    const ultimaVisita = (citasNoCanceladas[0] || citasDesc[0])?.fecha
      || (entry.creadoEn ? String(entry.creadoEn).slice(0, 10) : '');
    const frecuencia = calcularFrecuenciaCliente(citasNoCanceladas);
    const registroFiel = mapaFieles[entry.clave] || null;
    const esFiel = Boolean(registroFiel);
    const esSugerido = !esFiel && frecuencia.esRecurrenteSugerido;

    clientes.push({
      clave: entry.clave,
      nombre: entry.nombre,
      telefono: entry.telefono,
      citas: citasDesc,
      totalCitas: citasDesc.length,
      activas: citasNoCanceladas.length,
      completadas,
      ultimaVisita,
      frecuencia,
      esFiel,
      esManual: Boolean(entry.esManual),
      marcadoFielEn: registroFiel?.marcadoEn || null,
      esSugerido
    });
  });

  return clientes;
}

function configurarEventosClientes() {
  const inputBuscar = document.getElementById('clientesBuscarInput');
  const filtroWrap = document.getElementById('clientesFiltroTipo');
  const ordenSelect = document.getElementById('clientesOrdenSelect');
  const lista = document.getElementById('clientesLista');

  if (inputBuscar) {
    inputBuscar.addEventListener('input', () => {
      estadoPanel.busquedaClientes = inputBuscar.value.trim();
      renderizarClientes();
    });
  }

  if (filtroWrap) {
    filtroWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-filtro]');
      if (!btn) return;
      estadoPanel.filtroClientes = btn.dataset.filtro || 'todos';
      filtroWrap.querySelectorAll('button[data-filtro]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      renderizarClientes();
    });
  }

  if (ordenSelect) {
    ordenSelect.addEventListener('change', () => {
      estadoPanel.ordenClientes = ordenSelect.value || 'ultima';
      renderizarClientes();
    });
  }

  if (lista) {
    lista.addEventListener('click', async (e) => {
      const btnFiel = e.target.closest('[data-action="toggle-fiel"]');
      if (btnFiel) {
        const clave = btnFiel.dataset.clave;
        const nombre = btnFiel.dataset.nombre || '';
        const telefono = btnFiel.dataset.telefono || '';
        const marcar = btnFiel.dataset.fiel !== 'true';
        if (!clave) return;
        btnFiel.disabled = true;
        try {
          await alternarClienteFielAsync({ clave, nombre, telefono, fiel: marcar });
          mostrarToast(
            marcar
              ? `${nombre || 'Cliente'} marcado como cliente fiel.`
              : `${nombre || 'Cliente'} quitado de fidelidad.`,
            'success'
          );
          renderizarClientes();
        } catch (err) {
          mostrarToast(err?.message || 'No se pudo actualizar fidelidad.', 'error');
        } finally {
          btnFiel.disabled = false;
        }
        return;
      }

      const btnHist = e.target.closest('[data-action="toggle-historial"]');
      if (btnHist) {
        const clave = btnHist.dataset.clave;
        if (!clave) return;
        if (estadoPanel.clientesHistorialAbierto.has(clave)) {
          estadoPanel.clientesHistorialAbierto.delete(clave);
        } else {
          estadoPanel.clientesHistorialAbierto.add(clave);
        }
        renderizarClientes();
      }
    });
  }

  const btnAbrirClienteManual = document.getElementById('btnAgregarClienteManual');
  const modalClienteManual = document.getElementById('modalClienteManual');
  const btnCerrarClienteManual = document.getElementById('btnCerrarModalClienteManual');
  const formClienteManual = document.getElementById('formClienteManual');
  const inputNombreManual = document.getElementById('clienteManualNombre');
  const inputTelefonoManual = document.getElementById('clienteManualTelefono');
  const btnGuardarClienteManual = document.getElementById('btnGuardarClienteManual');

  const cerrarModalClienteManual = () => {
    if (modalClienteManual) modalClienteManual.classList.remove('active');
  };

  if (btnAbrirClienteManual && modalClienteManual) {
    btnAbrirClienteManual.addEventListener('click', () => {
      if (formClienteManual) formClienteManual.reset();
      modalClienteManual.classList.add('active');
      if (inputNombreManual) inputNombreManual.focus();
    });
  }

  if (btnCerrarClienteManual) {
    btnCerrarClienteManual.addEventListener('click', cerrarModalClienteManual);
  }

  if (modalClienteManual) {
    modalClienteManual.addEventListener('click', (e) => {
      if (e.target === modalClienteManual) cerrarModalClienteManual();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modalClienteManual.classList.contains('active')) {
        cerrarModalClienteManual();
      }
    });
  }

  if (formClienteManual) {
    formClienteManual.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nombre = inputNombreManual ? inputNombreManual.value : '';
      const telefono = inputTelefonoManual ? inputTelefonoManual.value : '';
      if (btnGuardarClienteManual) btnGuardarClienteManual.disabled = true;
      try {
        const res = await guardarClienteManualAsync({ nombre, telefono });
        cerrarModalClienteManual();
        renderizarClientes();
        mostrarToast(`Cliente "${res.cliente.nombre}" agregado.`, 'success');
      } catch (err) {
        mostrarToast(err?.message || 'No se pudo guardar el cliente.', 'error');
      } finally {
        if (btnGuardarClienteManual) btnGuardarClienteManual.disabled = false;
      }
    });
  }
}

function renderizarClientes() {
  const lista = document.getElementById('clientesLista');
  const vacioMsg = document.getElementById('clientesVacioMsg');
  const metTotal = document.getElementById('cliTotalClientes');
  const metFieles = document.getElementById('cliTotalFieles');
  const metSugeridos = document.getElementById('cliTotalSugeridos');
  const metVisitas = document.getElementById('cliTotalVisitasAtendidas');
  if (!lista) return;

  const mapaFieles = obtenerClientesFielesLocal();
  const mapaManuales = obtenerClientesManualesLocal();
  const todosClientes = consolidarClientesDesdeReservas(todasReservasCache, mapaFieles, mapaManuales);

  const totalFieles = todosClientes.filter((c) => c.esFiel).length;
  const totalSugeridos = todosClientes.filter((c) => c.esSugerido).length;
  const totalAtendidas = todosClientes.reduce((acc, c) => acc + c.completadas, 0);

  if (metTotal) metTotal.textContent = String(todosClientes.length);
  if (metFieles) metFieles.textContent = String(totalFieles);
  if (metSugeridos) metSugeridos.textContent = String(totalSugeridos);
  if (metVisitas) metVisitas.textContent = String(totalAtendidas);

  let filtrados = todosClientes;
  const q = (estadoPanel.busquedaClientes || '').toLowerCase();
  const qDigits = q.replace(/\D/g, '');
  if (q) {
    filtrados = filtrados.filter((c) => {
      const nom = c.nombre.toLowerCase();
      const tel = c.telefono.toLowerCase();
      const telDigits = tel.replace(/\D/g, '');
      return nom.includes(q) || tel.includes(q) || (qDigits && telDigits.includes(qDigits));
    });
  }

  if (estadoPanel.filtroClientes === 'fieles') {
    filtrados = filtrados.filter((c) => c.esFiel);
  } else if (estadoPanel.filtroClientes === 'sugeridos') {
    filtrados = filtrados.filter((c) => c.esSugerido);
  } else if (estadoPanel.filtroClientes === 'ocasionales') {
    filtrados = filtrados.filter((c) => c.activas <= 1 && !c.esFiel);
  }

  const orden = estadoPanel.ordenClientes || 'ultima';
  filtrados = [...filtrados].sort((a, b) => {
    if (orden === 'visitas') {
      return (b.completadas - a.completadas) || (b.totalCitas - a.totalCitas) || b.ultimaVisita.localeCompare(a.ultimaVisita);
    }
    if (orden === 'nombre') {
      return a.nombre.localeCompare(b.nombre, 'es');
    }
    return b.ultimaVisita.localeCompare(a.ultimaVisita) || (b.completadas - a.completadas);
  });

  if (filtrados.length === 0) {
    lista.innerHTML = '';
    if (vacioMsg) vacioMsg.style.display = 'block';
    return;
  }

  if (vacioMsg) vacioMsg.style.display = 'none';

  const estadoTexto = {
    pendiente: 'Pendiente',
    confirmado: 'Confirmado',
    completado: 'Atendida',
    cancelado: 'Cancelada'
  };

  lista.innerHTML = filtrados.map((c) => {
    const abierto = estadoPanel.clientesHistorialAbierto.has(c.clave);
    const telHref = c.telefono ? `tel:${esc(c.telefono)}` : '';
    const waDigits = c.telefono ? c.telefono.replace(/\D/g, '') : '';
    const badgeEstado = c.esFiel
      ? '<span class="cliente-badge cliente-badge-fiel">★ Fiel</span>'
      : '<span class="cliente-badge cliente-badge-ocasional">Ocasional</span>';
    const badgeSugerido = c.esSugerido
      ? '<span class="cliente-badge cliente-badge-sugerido" title="Sugerencia por recurrencia: revisa si deseas marcarlo manualmente">Recurrente</span>'
      : '';
    const badgeManual = c.esManual && c.totalCitas === 0
      ? '<span class="cliente-badge cliente-badge-manual" title="Agregado manualmente">Manual</span>'
      : '';

    const historialHtml = abierto
      ? `<div class="cliente-historial-lista">
          ${c.citas.slice(0, 12).map((cita) => {
            const srv = buscarServicioPorId(cita.servicioId);
            const srvNombre = srv ? srv.nombre : (cita.servicioId || 'Servicio');
            const estLabel = estadoTexto[cita.estado] || cita.estado || '—';
            return `
              <div class="cliente-historial-item">
                <div>
                  <span class="cliente-historial-fecha">${esc(formatearFechaCortaCliente(cita.fecha))} • ${esc(cita.hora || '')}</span>
                  <span class="cliente-historial-meta"> — ${esc(srvNombre)}</span>
                </div>
                <span class="badge-estado estado-${esc(cita.estado)}">${esc(estLabel)}</span>
              </div>
            `;
          }).join('')}
          ${c.citas.length > 12 ? `<div class="cliente-historial-meta" style="font-size: 0.76rem;">Mostrando las 12 citas más recientes de ${c.citas.length}.</div>` : ''}
        </div>`
      : '';

    return `
      <article class="cliente-card cliente-card-compact ${c.esFiel ? 'is-fiel' : ''}">
        <div class="cliente-compact-row">
          <div class="cliente-identidad">
            <div class="cliente-nombre-row">
              <h3 class="cliente-nombre">${esc(c.nombre)}</h3>
              ${badgeEstado}
              ${badgeSugerido}
              ${badgeManual}
            </div>
            <div class="cliente-compact-sub">
              ${c.telefono ? `<a href="${telHref}">${esc(c.telefono)}</a>` : '<span>Sin teléfono</span>'}
              ${waDigits.length >= 10 ? `<span aria-hidden="true">·</span><a href="https://wa.me/${esc(waDigits)}" target="_blank" rel="noopener noreferrer">WA</a>` : ''}
              <span aria-hidden="true">·</span>
              <span>${c.totalCitas} ${c.totalCitas === 1 ? 'visita' : 'visitas'}</span>
              <span aria-hidden="true">·</span>
              <span>${esc(c.frecuencia.etiqueta)}</span>
            </div>
          </div>
          <div class="cliente-acciones">
            <button
              type="button"
              class="nav-btn btn-fidelidad ${c.esFiel ? 'is-fiel' : ''}"
              data-action="toggle-fiel"
              data-clave="${esc(c.clave)}"
              data-nombre="${esc(c.nombre)}"
              data-telefono="${esc(c.telefono)}"
              data-fiel="${c.esFiel ? 'true' : 'false'}"
              aria-pressed="${c.esFiel ? 'true' : 'false'}"
              title="${c.esFiel ? 'Quitar fidelidad' : 'Marcar como cliente fiel'}"
            >
              ${c.esFiel ? '★ Fiel' : '☆ Marcar fiel'}
            </button>
            <button
              type="button"
              class="nav-btn btn-cliente-historial"
              data-action="toggle-historial"
              data-clave="${esc(c.clave)}"
              aria-expanded="${abierto ? 'true' : 'false'}"
              title="${c.totalCitas === 0 ? 'Sin citas registradas' : 'Ver historial de citas'}"
              ${c.totalCitas === 0 ? 'disabled' : ''}
            >
              ${abierto ? '▴' : `▾ ${c.totalCitas}`}
            </button>
          </div>
        </div>
        ${historialHtml}
      </article>
    `;
  }).join('');
}
