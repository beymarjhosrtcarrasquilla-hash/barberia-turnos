import {
  NEGOCIO_CONFIG,
  SERVICIOS,
  esModoSupabase,
  cargarDisponibilidadFecha,
  obtenerReservasBarberoAsync,
  crearReservaManualBarberoAsync,
  actualizarReservaAsync,
  actualizarEstadoReservaAsync,
  alternarBloqueoHoraAsync,
  alternarDiaCerradoAsync,
  tieneSesionBarberoSupabase,
  iniciarSesionBarberoSupabase,
  cerrarSesionBarberoSupabase,
  formatearFechaISO,
  normalizarFecha,
  normalizarEstadoReserva,
  formatearCOP,
  generarSlotsDisponibles,
  verificarPinBarbero,
  pinConfigurado,
  configurarPinBarbero,
  segundosBloqueoRestantes,
  escaparHTML,
  guardarSesionBarbero,
  inicializarContactoNegocio,
  inicializarModalSoporte
} from './storage.js';

// Estado del panel del barbero
const LIMITE_RECIENTES = 4;
const estadoPanel = {
  fechaActual: formatearFechaISO(new Date()),
  alcance: 'dia', // 'dia' | 'todos'
  filtroEstado: 'todos', // 'todos', 'activos', 'completados', 'cancelados'
  mostrarTodas: true,
  seleccionados: new Set()
};
let turnosVisiblesActuales = [];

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
const turnosBulkBar = document.getElementById('turnosBulkBar');
const chkSeleccionarVisibles = document.getElementById('chkSeleccionarVisibles');
const bulkVisiblesCount = document.getElementById('bulkVisiblesCount');
const bulkActionsWrap = document.getElementById('bulkActionsWrap');
const bulkSelectedCount = document.getElementById('bulkSelectedCount');
const btnBulkCompletar = document.getElementById('btnBulkCompletar');
const btnBulkPendiente = document.getElementById('btnBulkPendiente');
const btnBulkLimpiar = document.getElementById('btnBulkLimpiar');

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
document.addEventListener('DOMContentLoaded', () => {
  verificarAutenticacion();
  configurarEventosAuth();
  configurarEventosAgenda();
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
  registrarServiceWorker();
});

function configurarCompartirClientes() {
  const urlClientes = NEGOCIO_CONFIG.urlPublica || 'https://fran-barbe.pages.dev';
  const btnCopiar = document.getElementById('btnCopiarEnlace');
  if (!btnCopiar) return;

  const htmlOriginal = btnCopiar.innerHTML;
  const htmlCopiado = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  let timerFeedback = null;

  btnCopiar.addEventListener('click', async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(urlClientes);
      } else {
        const tmp = document.createElement('textarea');
        tmp.value = urlClientes;
        tmp.setAttribute('readonly', '');
        tmp.style.position = 'fixed';
        tmp.style.opacity = '0';
        document.body.appendChild(tmp);
        tmp.focus();
        tmp.select();
        tmp.setSelectionRange(0, urlClientes.length);
        const copiado = document.execCommand('copy');
        document.body.removeChild(tmp);
        if (!copiado) {
          throw new Error('execCommand copy failed');
        }
      }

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

/**
 * Control de acceso por PIN
 */
function actualizarCabeceraBarbero(autenticado) {
  const btnCopiar = document.getElementById('btnCopiarEnlace');
  if (btnCopiar) {
    btnCopiar.style.display = autenticado ? 'inline-flex' : 'none';
  }
  if (btnLogout) {
    btnLogout.style.display = autenticado ? 'inline-flex' : 'none';
  }
}

function verificarAutenticacion() {
  if (tieneSesionBarberoSupabase()) {
    authSection.style.display = 'none';
    adminContent.style.display = 'block';
    actualizarCabeceraBarbero(true);
    cargarTurnos();
  } else {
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

function configurarEventosAuth() {
  if (esModoSupabase()) {
    if (pinTitulo) pinTitulo.textContent = 'Acceso Barbero';
    if (pinSubtitulo) pinSubtitulo.textContent = 'Inicia sesión con tu correo y contraseña autorizados.';
    if (supabaseAuthForm) {
      supabaseAuthForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (authMensaje) authMensaje.textContent = '';
        if (authSubmitBtn) authSubmitBtn.disabled = true;
        try {
          await iniciarSesionBarberoSupabase(barberoEmail.value, barberoPassword.value);
          barberoPassword.value = '';
          verificarAutenticacion();
          mostrarToast('Sesión iniciada en Supabase.', 'success');
        } catch (err) {
          if (authMensaje) authMensaje.textContent = err.message;
          mostrarToast(err.message, 'error');
        } finally {
          if (authSubmitBtn) authSubmitBtn.disabled = false;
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

  btnLogout.addEventListener('click', async () => {
    await cerrarSesionBarberoSupabase();
    verificarAutenticacion();
    mostrarToast('Sesión cerrada.', 'info');
  });
}

function aplicarAlcanceTurnos(nuevoAlcance) {
  estadoPanel.alcance = nuevoAlcance === 'todos' ? 'todos' : 'dia';
  estadoPanel.seleccionados.clear();
  if (filtroAlcanceSelect) filtroAlcanceSelect.value = estadoPanel.alcance;
  actualizarTextoFechaTitulo();
  cargarTurnos();
}

function aplicarFiltroEstado(nuevoFiltro) {
  estadoPanel.filtroEstado = nuevoFiltro || 'todos';
  estadoPanel.seleccionados.clear();
  if (filtroEstadoSelect) filtroEstadoSelect.value = estadoPanel.filtroEstado;
  filtroPills.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.filtro === estadoPanel.filtroEstado);
  });
  cargarTurnos();
}

function actualizarBarraSeleccion() {
  if (!turnosBulkBar) return;
  const totalVisibles = turnosVisiblesActuales.length;
  if (totalVisibles === 0) {
    turnosBulkBar.style.display = 'none';
    return;
  }

  turnosBulkBar.style.display = 'flex';
  if (bulkVisiblesCount) bulkVisiblesCount.textContent = String(totalVisibles);

  const visiblesIds = new Set(turnosVisiblesActuales.map(t => String(t.id)));
  for (const id of Array.from(estadoPanel.seleccionados)) {
    if (!visiblesIds.has(id)) estadoPanel.seleccionados.delete(id);
  }

  const seleccionadas = turnosVisiblesActuales.filter(t => estadoPanel.seleccionados.has(String(t.id)));
  const nSel = seleccionadas.length;

  if (bulkActionsWrap) bulkActionsWrap.style.display = nSel > 0 ? 'flex' : 'none';
  if (bulkSelectedCount) bulkSelectedCount.textContent = `${nSel} selec.`;
  if (chkSeleccionarVisibles) {
    chkSeleccionarVisibles.checked = nSel > 0 && nSel === totalVisibles;
    chkSeleccionarVisibles.indeterminate = nSel > 0 && nSel < totalVisibles;
  }
  if (btnBulkLimpiar) btnBulkLimpiar.style.display = nSel > 0 ? 'inline-flex' : 'none';

  const hayParaCompletar = seleccionadas.some(t => t.estado !== 'completado' && t.estado !== 'cancelado');
  const hayParaPendiente = seleccionadas.some(t => t.estado === 'completado');

  if (btnBulkCompletar) btnBulkCompletar.disabled = !hayParaCompletar;
  if (btnBulkPendiente) btnBulkPendiente.disabled = !hayParaPendiente;
}

async function ejecutarCambioEstadoLote(nuevoEstado) {
  const seleccionadas = turnosVisiblesActuales.filter(t => estadoPanel.seleccionados.has(String(t.id)));
  const elegibles = nuevoEstado === 'completado'
    ? seleccionadas.filter(t => t.estado !== 'completado' && t.estado !== 'cancelado')
    : seleccionadas.filter(t => t.estado === 'completado');

  if (elegibles.length === 0) return;

  try {
    for (const turno of elegibles) {
      await actualizarEstadoReservaAsync(turno.id, nuevoEstado);
    }
    estadoPanel.seleccionados.clear();
    mostrarToast(
      nuevoEstado === 'completado'
        ? `${elegibles.length} turno(s) marcados como completados.`
        : `${elegibles.length} turno(s) pasados a no completados.`,
      'success'
    );
    await cargarTurnos();
  } catch (err) {
    mostrarToast(err.message, 'error');
  }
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
  estadoPanel.seleccionados.clear();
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

  btnHoy.addEventListener('click', () => {
    seleccionarFechaAgenda(formatearFechaISO(new Date()));
  });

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

  if (chkSeleccionarVisibles) {
    chkSeleccionarVisibles.addEventListener('change', (e) => {
      const marcar = e.target.checked;
      estadoPanel.seleccionados.clear();
      if (marcar) {
        turnosVisiblesActuales.forEach(t => estadoPanel.seleccionados.add(String(t.id)));
      }
      document.querySelectorAll('.turno-select-check').forEach(chk => {
        chk.checked = marcar;
        const card = chk.closest('.turno-card');
        if (card) card.classList.toggle('is-selected', marcar);
      });
      actualizarBarraSeleccion();
    });
  }

  if (btnBulkCompletar) {
    btnBulkCompletar.addEventListener('click', () => ejecutarCambioEstadoLote('completado'));
  }

  if (btnBulkPendiente) {
    btnBulkPendiente.addEventListener('click', () => ejecutarCambioEstadoLote('confirmado'));
  }

  if (btnBulkLimpiar) {
    btnBulkLimpiar.addEventListener('click', () => {
      estadoPanel.seleccionados.clear();
      document.querySelectorAll('.turno-select-check').forEach(chk => {
        chk.checked = false;
        const card = chk.closest('.turno-card');
        if (card) card.classList.remove('is-selected');
      });
      actualizarBarraSeleccion();
    });
  }

  if (btnCerrarDia) {
    btnCerrarDia.addEventListener('click', async () => {
      try {
        const actualmenteCerrado = btnCerrarDia.dataset.cerrado === '1';
        const cerrado = await alternarDiaCerradoAsync(estadoPanel.fechaActual, actualmenteCerrado);
        mostrarToast(
          cerrado ? `Día ${estadoPanel.fechaActual} cerrado para nuevas citas.` : `Día ${estadoPanel.fechaActual} reabierto.`,
          'info'
        );
        await cargarTurnos();
      } catch (err) {
        mostrarToast(err.message, 'error');
      }
    });
  }

  // Modal Turno Manual
  btnNuevoTurnoManual.addEventListener('click', () => {
    manualFechaInput.value = estadoPanel.fechaActual;
    modalManual.classList.add('active');
  });

  btnCerrarModalManual.addEventListener('click', () => {
    modalManual.classList.remove('active');
  });

  formManual.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cliente = document.getElementById('manualCliente').value.trim();
    const telefono = document.getElementById('manualTelefono').value.trim();
    const servicioId = manualServicioSelect.value;
    const fecha = manualFechaInput.value;
    const hora = manualHoraInput.value;
    const notas = document.getElementById('manualNotas').value.trim();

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
  const d = new Date(estadoPanel.fechaActual + 'T00:00:00');
  d.setDate(d.getDate() + offset);
  seleccionarFechaAgenda(formatearFechaISO(d));
}

function actualizarTextoFechaTitulo() {
  const [anio, mes, dia] = estadoPanel.fechaActual.split('-');
  const hoyISO = formatearFechaISO(new Date());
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
  const esPendiente = (r) => r.estado === 'pendiente';
  const todasDelDia = normalizadas.filter(r => r.fecha === fechaObjetivo);
  const reservasDia = todasDelDia.filter(r => !esPendiente(r));
  const reservasBase = estadoPanel.alcance === 'todos'
    ? normalizadas.filter(r => !esPendiente(r))
    : reservasDia;
  const solicitudesPendientes = normalizadas
    .filter(esPendiente)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora));

  renderizarBloqueos(todasDelDia, disp);
  renderizarSolicitudesPendientes(solicitudesPendientes);

  // Calcular métricas del día (independiente de los filtros)
  actualizarMetricas(reservasDia);

  // Aplicar filtro de estado
  let filtradas = reservasBase;
  if (estadoPanel.filtroEstado === 'activos') {
    filtradas = reservasBase.filter(r => r.estado !== 'completado' && r.estado !== 'cancelado');
  } else if (estadoPanel.filtroEstado === 'completados') {
    filtradas = reservasBase.filter(r => r.estado === 'completado');
  } else if (estadoPanel.filtroEstado === 'cancelados') {
    filtradas = reservasBase.filter(r => r.estado === 'cancelado');
  }

  // Ordenar cronológicamente (por fecha y hora cuando se muestran todos)
  filtradas.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora));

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
    .reduce((sum, r) => sum + (r.precio || 0), 0);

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
  const hoy = new Date();
  const hoyISO = formatearFechaISO(hoy);
  const manana = new Date(hoy);
  manana.setDate(manana.getDate() + 1);
  const mananaISO = formatearFechaISO(manana);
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
function renderizarSolicitudesPendientes(solicitudes) {
  if (!solicitudesSection || !solicitudesList) return;

  const total = solicitudes.length;
  if (solicitudesBadge) {
    solicitudesBadge.textContent = String(total);
    solicitudesBadge.classList.toggle('is-empty', total === 0);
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
    const { waConsultarUrl, waConfirmarUrl } = construirUrlsWhatsAppSolicitud(s.cliente, s.telefono, s.fecha, s.hora);
    const fechaLabel = formatearEtiquetaFechaSolicitud(s.fecha);

    card.innerHTML = `
      <div class="solicitud-info">
        <div class="solicitud-top">
          <span class="solicitud-cliente">${esc(s.cliente)}</span>
          <span class="tag-badge pendiente">pendiente</span>
          <span class="solicitud-fecha-badge">📅 ${esc(fechaLabel)} · ⏰ ${esc(s.hora)}</span>
        </div>
        <div class="solicitud-meta">
          <span>✂️ ${esc(s.servicioNombre)} (${esc(formatearCOP(s.precio))} · ${esc(s.duracionMinutos || 30)} min)</span> ·
          <span>📞 ${esc(s.telefono)}</span>
        </div>
        ${s.notas ? `<p class="solicitud-nota">${esc(s.notas)}</p>` : ''}
        <div class="solicitud-edit-row">
          <label class="solicitud-edit-label">
            <span>Hora:</span>
            <input type="time" class="form-input solicitud-edit-input" data-sol-field="hora" value="${esc(s.hora)}" step="60" required>
          </label>
          <label class="solicitud-edit-label">
            <span>Fecha:</span>
            <input type="date" class="form-input solicitud-edit-input" data-sol-field="fecha" value="${esc(s.fecha)}" required>
          </label>
          <label class="solicitud-edit-label">
            <span>Min:</span>
            <input type="number" class="form-input solicitud-edit-input solicitud-duracion-input" data-sol-field="duracion" min="10" max="180" step="5" value="${esc(s.duracionMinutos || 30)}">
          </label>
        </div>
      </div>

      <div class="solicitud-actions">
        <button type="button" class="nav-btn action-btn btn-solicitud-confirmar" data-sol-action="confirmar">
          ✓ Confirmar
        </button>
        ${waConsultarUrl ? `
          <a href="${esc(waConsultarUrl)}" target="_blank" rel="noopener noreferrer" class="nav-btn action-btn action-whatsapp-alt" data-sol-wa="consultar" title="Preguntar por WhatsApp si le parece bien el horario">
            💬 ¿Te parece bien?
          </a>
        ` : ''}
        ${waConfirmarUrl ? `
          <button type="button" class="nav-btn action-btn action-whatsapp" data-sol-action="confirmar-wa" title="Confirmar cita y enviar mensaje directo de confirmación por WhatsApp">
            💬 Confirmar directo
          </button>
        ` : ''}
        <button type="button" class="nav-btn action-btn btn-solicitud-rechazar" data-sol-action="rechazar">
          ✕ Rechazar
        </button>
      </div>
    `;

    const horaInput = card.querySelector('[data-sol-field="hora"]');
    const fechaInput = card.querySelector('[data-sol-field="fecha"]');
    const duracionInput = card.querySelector('[data-sol-field="duracion"]');
    const linkConsultar = card.querySelector('[data-sol-wa="consultar"]');

    const leerCamposEditados = () => {
      const hora = String(horaInput?.value || s.hora).slice(0, 5);
      const fecha = String(fechaInput?.value || s.fecha);
      const duracionMinutos = Number(duracionInput?.value) || s.duracionMinutos || 30;
      return { hora, fecha, duracionMinutos };
    };

    const sincronizarLinksWhatsApp = () => {
      const { hora, fecha } = leerCamposEditados();
      const urls = construirUrlsWhatsAppSolicitud(s.cliente, s.telefono, fecha, hora);
      if (linkConsultar && urls.waConsultarUrl) {
        linkConsultar.href = urls.waConsultarUrl;
      }
    };

    if (horaInput) horaInput.addEventListener('input', sincronizarLinksWhatsApp);
    if (fechaInput) fechaInput.addEventListener('change', sincronizarLinksWhatsApp);

    const confirmarSolicitud = async ({ abrirWhatsAppDirecto = false } = {}) => {
      const { hora, fecha, duracionMinutos } = leerCamposEditados();
      if (!/^\d{2}:\d{2}$/.test(hora) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
        mostrarToast('Ingresa una fecha y hora válidas antes de confirmar.', 'error');
        return;
      }
      const btnConfirmar = card.querySelector('[data-sol-action="confirmar"]');
      const btnConfirmarWa = card.querySelector('[data-sol-action="confirmar-wa"]');
      if (btnConfirmar) btnConfirmar.disabled = true;
      if (btnConfirmarWa) btnConfirmarWa.disabled = true;
      try {
        await actualizarReservaAsync(s.id, {
          estado: 'confirmado',
          fecha,
          hora,
          duracionMinutos,
          notas: s.notas
        });
        mostrarToast(`Cita de ${s.cliente} confirmada para ${fecha} a las ${hora}.`, 'success');
        mostrarBannerConfirmacionSolicitud({ cliente: s.cliente, telefono: s.telefono, fecha, hora });
        if (abrirWhatsAppDirecto) {
          const { waConfirmarUrl: urlFinal } = construirUrlsWhatsAppSolicitud(s.cliente, s.telefono, fecha, hora);
          if (urlFinal) window.open(urlFinal, '_blank', 'noopener,noreferrer');
        }
        await cargarTurnos();
      } catch (err) {
        if (btnConfirmar) btnConfirmar.disabled = false;
        if (btnConfirmarWa) btnConfirmarWa.disabled = false;
        mostrarToast(err.message, 'error');
      }
    };

    const btnConfirmar = card.querySelector('[data-sol-action="confirmar"]');
    if (btnConfirmar) {
      btnConfirmar.addEventListener('click', () => confirmarSolicitud({ abrirWhatsAppDirecto: false }));
    }

    const btnConfirmarWa = card.querySelector('[data-sol-action="confirmar-wa"]');
    if (btnConfirmarWa) {
      btnConfirmarWa.addEventListener('click', () => confirmarSolicitud({ abrirWhatsAppDirecto: true }));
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
    actualizarBarraSeleccion();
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
    const estaSeleccionado = estadoPanel.seleccionados.has(String(t.id));
    const telWa = normalizarTelefonoWhatsApp(t.telefono);
    const msgRecordatorio = encodeURIComponent(
      `Hola ${t.cliente}, te recordamos tu turno en ${NEGOCIO_CONFIG.nombre} el ${t.fecha} a las ${t.hora} (${t.servicioNombre}). ¡Te esperamos!`
    );
    const waUrl = telWa ? `https://wa.me/${telWa}?text=${msgRecordatorio}` : '';
    card.className = `turno-card ${estadoSeguro}${estaSeleccionado ? ' is-selected' : ''}`;

    card.innerHTML = `
      <div class="turno-select-wrap">
        <input type="checkbox" class="turno-select-check" data-select-id="${idSeguro}" aria-label="Seleccionar turno de ${esc(t.cliente)}" ${estaSeleccionado ? 'checked' : ''}>
        <div class="turno-time">
          <span class="turno-hora">${esc(t.hora)}</span>
          ${estadoPanel.alcance === 'todos' ? `<span class="turno-fecha-tag">${esc(formatearEtiquetaFechaSolicitud(t.fecha))}</span>` : ''}
          <span class="turno-duracion">${esc(Number(t.duracionMinutos) || 30)} min</span>
        </div>
      </div>

      <div class="turno-client">
        <div class="turno-client-top">
          <span class="turno-client-name">${esc(t.cliente)}</span>
          <span class="tag-badge ${estadoSeguro}">${esc(estadoSeguro === 'completado' ? 'atendido' : estadoSeguro)}</span>
        </div>
        <div class="turno-client-contact">
          <span>${esc(t.telefono)}</span>
        </div>
        ${t.notas ? `<p class="turno-nota">${esc(t.notas)}</p>` : ''}
      </div>

      <div class="turno-service">
        <div class="turno-service-name">${esc(t.servicioNombre)}</div>
        <div class="turno-service-meta">${esc(formatearCOP(t.precio))}</div>
      </div>

      <div class="turno-actions">
        ${estadoSeguro !== 'completado' && estadoSeguro !== 'cancelado' ? `
          <button type="button" class="nav-btn action-btn action-atendido" data-action="completar" data-id="${idSeguro}" title="Marcar como atendido y sumar a Caja del Día">
            ✓ Atendido
          </button>
        ` : ''}

        ${estadoSeguro === 'completado' ? `
          <button type="button" class="nav-btn action-btn action-pendiente" data-action="pendiente" data-id="${idSeguro}" title="Volver a estado no completado">
            ↺ No completado
          </button>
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
        `}
      </div>
    `;

    const chkSelect = card.querySelector('.turno-select-check');
    if (chkSelect) {
      chkSelect.addEventListener('change', (e) => {
        const key = String(t.id);
        if (e.target.checked) {
          estadoPanel.seleccionados.add(key);
        } else {
          estadoPanel.seleccionados.delete(key);
        }
        card.classList.toggle('is-selected', e.target.checked);
        actualizarBarraSeleccion();
      });
    }

    // Eventos de botones de acción
    const btnComp = card.querySelector('[data-action="completar"]');
    if (btnComp) {
      btnComp.addEventListener('click', async () => {
        try {
          await actualizarEstadoReservaAsync(t.id, 'completado');
          mostrarToast(`Turno de ${t.cliente} marcado como completado.`, 'success');
          await cargarTurnos();
        } catch (err) {
          mostrarToast(err.message, 'error');
        }
      });
    }

    const btnPend = card.querySelector('[data-action="pendiente"]');
    if (btnPend) {
      btnPend.addEventListener('click', async () => {
        try {
          await actualizarEstadoReservaAsync(t.id, 'confirmado');
          mostrarToast(`Turno de ${t.cliente} pasado a no completado.`, 'info');
          await cargarTurnos();
        } catch (err) {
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

    turnosList.appendChild(card);
  });
  actualizarBarraSeleccion();
}

/**
 * Bloqueo rápido: cada franja del día se marca/desmarca como No disponible
 */
function renderizarBloqueos(reservasDia = [], disp = { diaCerrado: false, horasBloqueadas: [] }) {
  if (!bloqueoGrid) return;
  const fecha = estadoPanel.fechaActual;
  const diaCerrado = Boolean(disp.diaCerrado);

  if (btnCerrarDia) {
    btnCerrarDia.dataset.cerrado = diaCerrado ? '1' : '0';
    btnCerrarDia.textContent = diaCerrado ? 'Reabrir día' : 'Cerrar día completo';
    btnCerrarDia.style.color = diaCerrado ? 'var(--success)' : 'var(--danger)';
    btnCerrarDia.style.borderColor = diaCerrado ? 'var(--success)' : 'rgba(239, 68, 68, 0.35)';
  }
  if (bloqueoSubtitulo) {
    bloqueoSubtitulo.innerHTML = diaCerrado
      ? 'Este día está marcado como <strong>Cerrado</strong>. Los clientes no verán horarios disponibles hasta que lo reabras.'
      : 'Toca una hora para marcarla como <strong>No disponible</strong> (almuerzo, diligencia). Los clientes no la verán. Vuelve a tocarla para liberarla. Las horas con turno activo no se pueden bloquear.';
  }
  bloqueoGrid.style.opacity = diaCerrado ? '0.45' : '1';
  bloqueoGrid.style.pointerEvents = diaCerrado ? 'none' : 'auto';

  const ocupadas = new Set(
    reservasDia
      .filter(r => r.fecha === fecha && r.estado !== 'cancelado')
      .map(r => r.hora)
  );
  const bloqueadas = new Set(disp.horasBloqueadas || []);
  bloqueoGrid.textContent = '';
  generarSlotsDisponibles().forEach(hora => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'slot-btn' + (bloqueadas.has(hora) ? ' bloqueado' : '');
    btn.textContent = hora;
    btn.dataset.hora = hora;
    if (ocupadas.has(hora)) {
      btn.disabled = true;
      btn.title = 'Con turno activo';
    } else {
      const estaBloqueada = bloqueadas.has(hora);
      btn.title = estaBloqueada ? 'Bloqueado: clic para liberar' : 'Libre: clic para bloquear';
      if (estaBloqueada) btn.setAttribute('aria-pressed', 'true');
      btn.addEventListener('click', async () => {
        try {
          const ahoraBloqueada = await alternarBloqueoHoraAsync(fecha, hora, estaBloqueada);
          mostrarToast(`${hora} ${ahoraBloqueada ? 'bloqueada (No disponible)' : 'liberada'}.`, 'info');
          await cargarTurnos();
        } catch (err) {
          mostrarToast(err.message, 'error');
        }
      });
    }
    bloqueoGrid.appendChild(btn);
  });
}

function poblarSelectServiciosManual() {
  manualServicioSelect.innerHTML = '';
  SERVICIOS.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = `${s.nombre} (${formatearCOP(s.precio)})`;
    manualServicioSelect.appendChild(opt);
  });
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
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(err => {
      console.log('ServiceWorker barbero no disponible:', err);
    });
  }
}
