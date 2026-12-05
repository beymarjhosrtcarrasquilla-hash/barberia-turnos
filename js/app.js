import {
  NEGOCIO_CONFIG,
  HORARIOS_CONFIG,
  obtenerServiciosCatalogo,
  cargarServiciosAsync,
  calcularDistanciaKm,
  calcularRecargoDomicilio,
  esCoordenadaBaseBarberia,
  construirUrlMapsDomicilio,
  generarSlotsDisponibles,
  esHoraEnHorarioAtencion,
  obtenerHorarioDia,
  sincronizarHorarioSemanalAsync,
  horaAMinutos,
  sumarMinutosAHora,
  construirOcupacionesDetalle,
  cargarDisponibilidadFecha,
  crearReservaAsync,
  consultarCitasPorTelefonoAsync,
  cancelarReservaClienteAsync,
  obtenerWhatsappActivo,
  sincronizarWhatsappActivoAsync,
  obtenerRolPortalCliente,
  esModoPruebasCliente,
  obtenerUrlPortalPorRol,
  obtenerEstadoBarberoAsync,
  formatearFechaISO,
  hoyLocalISO,
  formatearCOP,
  escaparHTML,
  inicializarContactoNegocio,
  inicializarModalSoporte,
  registrarServiceWorkerActualizable
} from './storage.js';

// Estado de la reserva en curso
const estadoReserva = {
  servicioSeleccionado: null,
  fechaSeleccionada: null,
  horaSeleccionada: null,
  horaOcupadaSeleccionada: null,
  duracionSeleccionada: 30,
  modalidad: 'barberia',
  domicilioDireccion: '',
  domicilioDistanciaKm: 0.5,
  domicilioRecargo: 0,
  domicilioLat: null,
  domicilioLng: null
};

// Elementos DOM
const serviciosContainer = document.getElementById('serviciosGrid');
const fechaInput = document.getElementById('fechaInput');
const slotsContainer = document.getElementById('slotsContainer');
const slotsVacioMsg = document.getElementById('slotsVacio');
const disponibilidadOcupados = document.getElementById('disponibilidadOcupados');
const horaFlexibleInput = document.getElementById('horaFlexibleInput');
let disponibilidadFechaActual = { diaCerrado: false, horasOcupadas: [], horasBloqueadas: [], ocupacionesDetalle: [] };
let detalleOcupadosExpandido = false;
let slotsRenderSeq = 0;
let autoAvancePaso1Timer = null;
let enviandoReserva = false;
let reverseGeoSeq = 0;
let capaMapaActiva = 'calles';
const duracionSelect = document.getElementById('duracionSelect');
const bookingForm = document.getElementById('bookingForm');
const btnSubmit = document.getElementById('btnSubmit');

// Elementos de resumen en vivo
const summaryServicio = document.getElementById('summaryServicio');
const summaryFecha = document.getElementById('summaryFecha');
const summaryHora = document.getElementById('summaryHora');
const summaryCliente = document.getElementById('summaryCliente');
const summaryModalidad = document.getElementById('summaryModalidad');
const summaryDomicilioWrap = document.getElementById('summaryDomicilioWrap');
const summaryDomicilio = document.getElementById('summaryDomicilio');
const summaryPrecio = document.getElementById('summaryPrecio');
const btnPaso4Calendar = document.getElementById('btnPaso4Calendar');
const wizardPasoIndicador = document.getElementById('wizardPasoIndicador');
let pasoWizardActual = 1;

// Navegación portal en 2 secciones
const portalInicio = document.getElementById('portalInicio');
const portalReservaWrap = document.getElementById('portalReservaWrap');
const seccionConsulta = document.getElementById('seccionConsulta');
const btnIrSepararTurno = document.getElementById('btnIrSepararTurno');
const btnIrConsultarCita = document.getElementById('btnIrConsultarCita');
const btnVolverInicioReserva = document.getElementById('btnVolverInicioReserva');
const btnVolverInicioConsulta = document.getElementById('btnVolverInicioConsulta');
const btnCambiarAConsulta = document.getElementById('btnCambiarAConsulta');
const btnCambiarAReserva = document.getElementById('btnCambiarAReserva');

// Domicilio progresivo y modal mapa grande
const btnModBarberia = document.getElementById('btnModBarberia');
const btnModDomicilio = document.getElementById('btnModDomicilio');
const domicilioPanel = document.getElementById('domicilioPanel');
const domicilioDireccionInput = document.getElementById('domicilioDireccion');
const btnBuscarDireccionDomicilio = document.getElementById('btnBuscarDireccionDomicilio');
const domicilioResultadosInline = document.getElementById('domicilioResultadosInline');
const btnAbrirMapaGrande = document.getElementById('btnAbrirMapaGrande');
const domicilioMiniMapaWrap = document.getElementById('domicilioMiniMapaWrap');
const domicilioMiniDistancia = document.getElementById('domicilioMiniDistancia');
const domicilioMiniRecargo = document.getElementById('domicilioMiniRecargo');
const domicilioDistanciaLabel = document.getElementById('domicilioDistanciaLabel');
const domicilioTarifaInfo = document.getElementById('domicilioTarifaInfo');
const btnUsarMiUbicacion = document.getElementById('btnUsarMiUbicacion');
const domicilioMapaModal = document.getElementById('domicilioMapaModal');
const btnCerrarMapaModal = document.getElementById('btnCerrarMapaModal');
const btnConfirmarUbicacionMapa = document.getElementById('btnConfirmarUbicacionMapa');
const btnCancelarUbicacionMapa = document.getElementById('btnCancelarUbicacionMapa');
const modalDomicilioBuscarInput = document.getElementById('modalDomicilioBuscarInput');
const btnModalBuscarDireccion = document.getElementById('btnModalBuscarDireccion');
const modalDomicilioResultados = document.getElementById('modalDomicilioResultados');
const modalDomicilioDireccionDetectada = document.getElementById('modalDomicilioDireccionDetectada');
const btnModalCentrarBarberia = document.getElementById('btnModalCentrarBarberia');
const btnMapaCapaCalles = document.getElementById('btnMapaCapaCalles');
const btnMapaCapaSatelite = document.getElementById('btnMapaCapaSatelite');
const btnModalMiUbicacion = document.getElementById('btnModalMiUbicacion');
const modalDomicilioDistancia = document.getElementById('modalDomicilioDistancia');
const modalDomicilioRecargo = document.getElementById('modalDomicilioRecargo');
let mapaLeaflet = null;
let marcadorCliente = null;
let miniMapaLeaflet = null;
let marcadorMiniCliente = null;
let leafletCargando = false;
let ultimaUbicacionPendiente = null;

// Modal de confirmación
const confirmacionModal = document.getElementById('confirmacionModal');
const ticketCliente = document.getElementById('ticketCliente');
const ticketServicio = document.getElementById('ticketServicio');
const ticketFechaHora = document.getElementById('ticketFechaHora');
const ticketTotal = document.getElementById('ticketTotal');
const btnWhatsApp = document.getElementById('btnWhatsApp');
const btnCalendar = document.getElementById('btnCalendar');
const btnCerrarModal = document.getElementById('btnCerrarModal');

// Consulta / cancelación solo con teléfono (sin código)
const consultaForm = document.getElementById('consultaForm');
const consultaTelefono = document.getElementById('consultaTelefono');
const consultaResultado = document.getElementById('consultaResultado');

/**
 * Inicialización de la aplicación
 */
document.addEventListener('DOMContentLoaded', async () => {
  const qaBanner = document.getElementById('qaModeBanner');
  if (qaBanner) qaBanner.hidden = !esModoPruebasCliente();

  configurarNavegacionPortal();
  configurarWizardPasos();
  renderizarServicios();
  inicializarContactoNegocio();
  configurarAccesoDirectoWhatsApp();
  configurarCompartirWhatsApp();
  inicializarSelectorFecha();
  configurarConsultaCita();
  configurarDomicilioProgresivo();
  configurarEventosFormulario();
  configurarEstadoBarberoCliente();
  inicializarModalSoporte({ defaultOrigen: 'cliente', onToast: mostrarToast });
  actualizarResumen();
  registrarServiceWorker();

  // Resolver primero WhatsApp/barberoId del rol activo (?modo=pruebas vs producción) antes de consultar agenda
  await sincronizarWhatsappActivoAsync();

  // Sincronizar servicios reales, horario semanal y estado del barbero específico desde Supabase
  await Promise.all([
    cargarServiciosAsync({ incluirInactivos: false }),
    sincronizarHorarioSemanalAsync(),
    sincronizarEstadoBarberoCliente()
  ]);
  inicializarContactoNegocio();
  configurarAccesoDirectoWhatsApp();
  configurarCompartirWhatsApp();
  renderizarServicios();
  await renderizarSlotsHorarios();
  actualizarResumen();
});

let estadoBarberoClienteActual = true;

function aplicarEstadoBarberoClienteUI(activo) {
  estadoBarberoClienteActual = Boolean(activo);
  const pill = document.getElementById('estadoBarberoCliente');
  if (!pill) return;
  const label = pill.querySelector('.status-label');
  pill.classList.remove('is-loading', 'is-activo', 'is-inactivo');
  if (estadoBarberoClienteActual) {
    pill.classList.add('is-activo');
    if (label) label.textContent = 'Activo • Respondiendo al momento';
    pill.title = 'El barbero está activo trabajando y respondiendo solicitudes al momento.';
  } else {
    pill.classList.add('is-inactivo');
    if (label) label.textContent = 'Inactivo • Fuera de turno';
    pill.title = 'Fuera de turno: puedes reservar igual y tu turno quedará primero cuando el barbero active su jornada.';
  }
}

async function sincronizarEstadoBarberoCliente() {
  try {
    const res = await obtenerEstadoBarberoAsync();
    aplicarEstadoBarberoClienteUI(res?.activo !== false);
  } catch (_) {
    aplicarEstadoBarberoClienteUI(true);
  }
}

function configurarEstadoBarberoCliente() {
  const pill = document.getElementById('estadoBarberoCliente');
  if (pill && pill.dataset.bound !== '1') {
    pill.dataset.bound = '1';
    pill.addEventListener('click', () => {
      if (estadoBarberoClienteActual) {
        mostrarToast('Frank está activo trabajando y respondiendo solicitudes al momento.', 'success');
      } else {
        mostrarToast('El barbero está fuera de turno. Puedes reservar igual y tu cita quedará de primero al retomar jornada.', 'info');
      }
    });
  }
  setInterval(() => {
    if (document.visibilityState === 'visible') {
      sincronizarEstadoBarberoCliente();
    }
  }, 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      sincronizarEstadoBarberoCliente();
    }
  });
}

/**
 * Muestra únicamente el paso activo del asistente (1..4) y oculta los demás.
 */
function mostrarPasoWizard(paso) {
  const numero = Math.min(4, Math.max(1, Number(paso) || 1));
  pasoWizardActual = numero;

  document.querySelectorAll('#bookingForm .wizard-paso[data-paso]').forEach((el) => {
    const esActivo = Number(el.dataset.paso) === numero;
    el.hidden = !esActivo;
    el.style.display = esActivo ? 'block' : 'none';
    el.classList.toggle('is-active', esActivo);
  });

  if (wizardPasoIndicador) {
    wizardPasoIndicador.textContent = `Paso ${numero} de 4`;
  }

  document.querySelectorAll('.wizard-progress-step[data-progreso-paso]').forEach((stepEl) => {
    const p = Number(stepEl.dataset.progresoPaso);
    stepEl.classList.toggle('is-active', p === numero);
    stepEl.classList.toggle('is-done', p < numero);
  });

  if (numero === 4) {
    actualizarResumen();
  }

  if (portalReservaWrap && !portalReservaWrap.hidden) {
    portalReservaWrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

/**
 * Configura los botones Continuar y Atrás de los 4 pasos con validación en español.
 */
function configurarWizardPasos() {
  const btnPaso2Atras = document.getElementById('btnPaso2Atras');
  const btnPaso2Continuar = document.getElementById('btnPaso2Continuar');
  const btnPaso3Atras = document.getElementById('btnPaso3Atras');
  const btnPaso3Continuar = document.getElementById('btnPaso3Continuar');
  const btnPaso4Atras = document.getElementById('btnPaso4Atras');

  btnPaso2Atras?.addEventListener('click', () => mostrarPasoWizard(1));

  btnPaso2Continuar?.addEventListener('click', () => {
    if (!estadoReserva.fechaSeleccionada) {
      mostrarToast('Selecciona una fecha para continuar.', 'error');
      fechaInput?.focus();
      return;
    }
    if (disponibilidadFechaActual.diaCerrado) {
      mostrarToast('La barbería no atiende en esta fecha (día cerrado). Elige otro día.', 'error');
      fechaInput?.focus();
      return;
    }
    if (estadoReserva.horaOcupadaSeleccionada) {
      mostrarToast('La hora elegida ya está ocupada. Selecciona una franja libre.', 'error');
      return;
    }
    if (!estadoReserva.horaSeleccionada) {
      mostrarToast('Selecciona una hora disponible para continuar.', 'error');
      return;
    }
    mostrarPasoWizard(3);
  });

  btnPaso3Atras?.addEventListener('click', () => mostrarPasoWizard(2));

  btnPaso3Continuar?.addEventListener('click', () => {
    const nombreInput = document.getElementById('clienteNombre');
    const telefonoInput = document.getElementById('clienteTelefono');
    const nombre = nombreInput?.value.trim() || '';
    const telefono = telefonoInput?.value.trim() || '';
    const domicilioDir = domicilioDireccionInput?.value.trim() || '';
    const ubicacionMapa = obtenerUbicacionMapaDomicilio();

    if (!nombre) {
      mostrarToast('Ingresa tu nombre y apellido para continuar.', 'error');
      nombreInput?.focus();
      return;
    }
    if (!telefono) {
      mostrarToast('Ingresa tu número de teléfono o WhatsApp para continuar.', 'error');
      telefonoInput?.focus();
      return;
    }
    if (estadoReserva.modalidad === 'domicilio' && domicilioDir.length < 4) {
      if (ubicacionMapa) {
        const refAuto = `Ubicación en mapa (${ubicacionMapa.lat.toFixed(5)}, ${ubicacionMapa.lng.toFixed(5)})`;
        if (domicilioDireccionInput) domicilioDireccionInput.value = refAuto;
        estadoReserva.domicilioDireccion = refAuto;
      } else {
        mostrarToast('Ingresa tu dirección o marca tu ubicación en el mapa para el domicilio.', 'error');
        domicilioDireccionInput?.focus();
        return;
      }
    }
    mostrarPasoWizard(4);
  });

  btnPaso4Atras?.addEventListener('click', () => {
    mostrarPasoWizard(3);
  });
}

/**
 * Navegación del portal cliente en 2 secciones (Inicio ligero -> Apartar turno / Consultar cita)
 */
function configurarNavegacionPortal() {
  const mostrarInicio = () => {
    if (portalReservaWrap) portalReservaWrap.hidden = true;
    if (seccionConsulta) seccionConsulta.hidden = true;
    if (portalInicio) {
      portalInicio.hidden = false;
      portalInicio.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const abrirReserva = () => {
    if (portalInicio) portalInicio.hidden = true;
    if (seccionConsulta) seccionConsulta.hidden = true;
    if (portalReservaWrap) {
      portalReservaWrap.hidden = false;
      mostrarPasoWizard(1);
    }
  };

  const abrirConsulta = () => {
    if (portalInicio) portalInicio.hidden = true;
    if (portalReservaWrap) portalReservaWrap.hidden = true;
    if (seccionConsulta) {
      seccionConsulta.hidden = false;
      seccionConsulta.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => consultaTelefono?.focus(), 200);
    }
  };

  btnIrSepararTurno?.addEventListener('click', abrirReserva);
  btnIrConsultarCita?.addEventListener('click', abrirConsulta);
  btnVolverInicioReserva?.addEventListener('click', mostrarInicio);
  btnVolverInicioConsulta?.addEventListener('click', mostrarInicio);
  btnCambiarAConsulta?.addEventListener('click', abrirConsulta);
  btnCambiarAReserva?.addEventListener('click', abrirReserva);
}

/**
 * Configura los accesos directos de WhatsApp ([data-negocio-wa]) con el número activo y mensaje inicial
 */
function configurarAccesoDirectoWhatsApp() {
  const waActivo = obtenerWhatsappActivo();
  const baseUrl = waActivo?.whatsappUrl || NEGOCIO_CONFIG.whatsappUrl;
  if (!baseUrl) return;
  const mensaje = encodeURIComponent(
    `Hola ${NEGOCIO_CONFIG.nombre}, quiero información o apartar un turno.`
  );
  const hrefFinal = `${baseUrl}?text=${mensaje}`;
  document.querySelectorAll('[data-negocio-wa]').forEach((el) => {
    el.href = hrefFinal;
    if (waActivo?.telefonoVisible) {
      el.title = `WhatsApp (${waActivo.telefonoVisible})`;
      el.setAttribute('aria-label', `Escribir por WhatsApp (${waActivo.telefonoVisible})`);
    }
  });
}

/**
 * Configura el botón de compartir por WhatsApp en el Portal del Cliente
 */
function configurarCompartirWhatsApp() {
  const btnShareWa = document.getElementById('btnCompartirWhatsApp');
  if (!btnShareWa) return;
  const urlPublica = obtenerUrlPortalPorRol(obtenerRolPortalCliente());
  const mensaje = encodeURIComponent(
    `Agenda tu corte en ${NEGOCIO_CONFIG.nombre} (Cali) aquí: ${urlPublica}`
  );
  btnShareWa.href = `https://wa.me/?text=${mensaje}`;
}

/**
 * Sección "¿Ya tienes cita?": consulta o cancela únicamente con teléfono (sin pedir código)
 */
function configurarConsultaCita() {
  if (!consultaForm) return;

  const describirModalidad = (reserva) => {
    if (reserva.modalidad === 'domicilio') {
      const dir = reserva.domicilioDireccion || 'Dirección por confirmar';
      const rec = formatearCOP(reserva.domicilioRecargo || 0);
      return `A domicilio — ${dir} (Recargo: ${rec})`;
    }
    return `En barbería (${NEGOCIO_CONFIG.direccion || NEGOCIO_CONFIG.ubicacion})`;
  };

  const construirUrlWhatsAppCita = (reserva) => {
    const waActivo = obtenerWhatsappActivo();
    const msg = encodeURIComponent(
      construirMensajeComprobanteWhatsApp(
        reserva,
        `Hola, confirmo/consulto mi turno en ${NEGOCIO_CONFIG.nombre}.`
      )
    );
    return `${waActivo.whatsappUrl}?text=${msg}`;
  };

  const mostrar = (reservas, mensaje, tipo = 'info') => {
    consultaResultado.textContent = '';
    if (mensaje) {
      const p = document.createElement('p');
      p.className = `consulta-msg ${tipo}`;
      p.textContent = mensaje;
      consultaResultado.appendChild(p);
    }
    const listaCitas = Array.isArray(reservas) ? reservas : (reservas ? [reservas] : []);
    if (listaCitas.length === 0) return;

    listaCitas.forEach((reserva) => {
      const card = document.createElement('div');
      card.className = 'consulta-cita-card';
      card.style.cssText = 'border: 1px solid var(--border); border-radius: 10px; padding: 12px; margin-top: 10px; background: rgba(255,255,255,0.02);';

      const lista = document.createElement('ul');
      lista.className = 'consulta-detalle';
      const filas = [
        ['Servicio', reserva.servicioNombre],
        ['Fecha y hora', `${reserva.fecha} a las ${formatearHoraAMPM(reserva.hora)}`],
        ['Modalidad', describirModalidad(reserva)],
        ['Total', `${formatearCOP(reserva.precio)} COP`],
        ['Estado', reserva.estado]
      ];
      filas.forEach(([k, v]) => {
        const li = document.createElement('li');
        const b = document.createElement('strong');
        b.textContent = `${k}: `;
        li.append(b, document.createTextNode(String(v)));
        lista.appendChild(li);
      });
      card.appendChild(lista);

      const acciones = document.createElement('div');
      acciones.style.cssText = 'display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px;';

      const linkWa = document.createElement('a');
      linkWa.href = construirUrlWhatsAppCita(reserva);
      linkWa.target = '_blank';
      linkWa.rel = 'noopener noreferrer';
      linkWa.className = 'btn-secondary';
      linkWa.style.cssText = 'display: inline-flex; align-items: center; justify-content: center; gap: 6px; text-decoration: none; color: #60a5fa; border-color: rgba(59, 130, 246, 0.45); flex: 1; min-width: 180px;';
      linkWa.textContent = '💬 Enviar / confirmar por WhatsApp';
      acciones.appendChild(linkWa);

      if (reserva.estado !== 'cancelado') {
        const linkCal = document.createElement('a');
        linkCal.href = construirUrlGoogleCalendar(reserva);
        linkCal.target = '_blank';
        linkCal.rel = 'noopener noreferrer';
        linkCal.className = 'btn-secondary';
        linkCal.style.cssText = 'display: inline-flex; align-items: center; justify-content: center; gap: 6px; text-decoration: none; flex: 1; min-width: 165px;';
        linkCal.textContent = '📅 Añadir a calendario';
        acciones.appendChild(linkCal);
      }

      if (reserva.estado === 'confirmado' || reserva.estado === 'pendiente') {
        const btnCambio = document.createElement('button');
        btnCambio.type = 'button';
        btnCambio.className = 'btn-secondary';
        btnCambio.style.cssText = 'flex: 1; min-width: 165px; color: #f8fafc; border-color: rgba(59, 130, 246, 0.55); background: rgba(29, 78, 216, 0.14);';
        btnCambio.textContent = '🕒 Pedir cambio de horario';
        acciones.appendChild(btnCambio);

        const panelCambio = document.createElement('div');
        panelCambio.className = 'consulta-cambio-panel';
        panelCambio.hidden = true;
        panelCambio.innerHTML = `
          <div class="consulta-cambio-header">
            <strong>Solicitar cambio de horario</strong>
            <span>Propón el nuevo día y hora para enviar al barbero por WhatsApp</span>
          </div>
          <div class="consulta-cambio-grid">
            <div>
              <label class="form-label" style="font-size: 0.78rem;">Nueva fecha</label>
              <input type="date" class="form-input consulta-cambio-fecha" value="${escaparHTML(reserva.fecha || '')}" min="${escaparHTML(hoyLocalISO())}">
            </div>
            <div>
              <label class="form-label" style="font-size: 0.78rem;">Nueva hora</label>
              <input type="time" class="form-input consulta-cambio-hora" value="${escaparHTML(String(reserva.hora || '09:00').slice(0, 5))}" step="60">
            </div>
          </div>
          <div style="margin-top: 8px;">
            <label class="form-label" style="font-size: 0.78rem;">Nota opcional</label>
            <input type="text" class="form-input consulta-cambio-nota" maxlength="160" placeholder="Ej. Se me presentó un compromiso, ¿podemos moverlo?">
          </div>
          <div class="consulta-cambio-actions">
            <button type="button" class="btn-primary-large consulta-cambio-enviar" style="margin-top: 0; padding: 9px 14px; font-size: 0.86rem;">
              💬 Solicitar cambio por WhatsApp
            </button>
            <button type="button" class="btn-secondary consulta-cambio-cerrar" style="padding: 9px 12px; font-size: 0.84rem;">
              Cerrar
            </button>
          </div>
        `;

        btnCambio.addEventListener('click', () => {
          panelCambio.hidden = !panelCambio.hidden;
          if (!panelCambio.hidden) {
            panelCambio.querySelector('.consulta-cambio-fecha')?.focus();
          }
        });

        panelCambio.querySelector('.consulta-cambio-cerrar')?.addEventListener('click', () => {
          panelCambio.hidden = true;
        });

        panelCambio.querySelector('.consulta-cambio-enviar')?.addEventListener('click', () => {
          const nuevaFecha = String(panelCambio.querySelector('.consulta-cambio-fecha')?.value || '').trim();
          const nuevaHora = String(panelCambio.querySelector('.consulta-cambio-hora')?.value || '').slice(0, 5);
          const notaCambio = String(panelCambio.querySelector('.consulta-cambio-nota')?.value || '').trim();
          if (!/^\d{4}-\d{2}-\d{2}$/.test(nuevaFecha) || !/^\d{2}:\d{2}$/.test(nuevaHora)) {
            alert('Por favor selecciona una nueva fecha y hora válidas.');
            return;
          }
          const waActivo = obtenerWhatsappActivo();
          const telCliente = consultaTelefono.value.trim();
          const msgCambio = encodeURIComponent(
            `Hola ${NEGOCIO_CONFIG.nombre}, solicito un cambio de horario para mi cita:\n` +
            `✂️ Servicio: ${reserva.servicioNombre}\n` +
            `📌 Cita actual: ${reserva.fecha} a las ${reserva.hora} hs\n` +
            `🕒 Nuevo horario solicitado: ${nuevaFecha} a las ${nuevaHora} hs\n` +
            (notaCambio ? `📝 Nota: ${notaCambio}\n` : '') +
            `📱 Teléfono: ${telCliente}\n` +
            (reserva.codigo ? `🔖 Código: ${reserva.codigo}\n` : '') +
            `¿Me confirmas si hay disponibilidad? ¡Gracias!`
          );
          window.open(`${waActivo.whatsappUrl}?text=${msgCambio}`, '_blank', 'noopener,noreferrer');
          panelCambio.hidden = true;
        });

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-secondary';
        btn.style.cssText = 'flex: 1; min-width: 140px; color: var(--danger); border-color: rgba(239, 68, 68, 0.35);';
        btn.textContent = 'Cancelar mi cita';
        btn.addEventListener('click', async () => {
          if (!confirm('¿Seguro que deseas cancelar tu cita?')) return;
          btn.disabled = true;
          try {
            await cancelarReservaClienteAsync(reserva.codigo, consultaTelefono.value);
            const actualizadas = await consultarCitasPorTelefonoAsync(consultaTelefono.value);
            mostrar(actualizadas, 'Tu cita fue cancelada y el horario quedó libre.', 'success');
            await renderizarSlotsHorarios();
          } catch (err) {
            mostrar(listaCitas, err.message, 'error');
          } finally {
            btn.disabled = false;
          }
        });
        acciones.appendChild(btn);
        card.appendChild(acciones);
        card.appendChild(panelCambio);
      } else {
        card.appendChild(acciones);
      }

      consultaResultado.appendChild(card);
    });
  };

  consultaForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const lista = await consultarCitasPorTelefonoAsync(consultaTelefono.value);
      if (!lista || lista.length === 0) {
        mostrar([], 'No encontramos citas registradas con ese número de teléfono.', 'error');
      } else {
        mostrar(lista, '', 'info');
      }
    } catch (err) {
      mostrar([], err.message, 'error');
    }
  });
}

/**
 * Renderiza el catálogo de servicios
 */
function renderizarServicios() {
  const servicios = obtenerServiciosCatalogo({ incluirInactivos: false });
  const idActual = estadoReserva.servicioSeleccionado?.id;
  serviciosContainer.innerHTML = '';

  if (servicios.length === 0) {
    serviciosContainer.innerHTML = '<p style="color: var(--text-muted);">No hay servicios activos en este momento.</p>';
    estadoReserva.servicioSeleccionado = null;
    return;
  }

  let seleccionado = idActual ? servicios.find((s) => s.id === idActual) || null : null;
  estadoReserva.servicioSeleccionado = seleccionado;
  if (seleccionado) {
    estadoReserva.duracionSeleccionada = seleccionado.duracionMinutos || 30;
    if (duracionSelect) {
      const val = String(estadoReserva.duracionSeleccionada);
      if (!Array.from(duracionSelect.options).some((o) => o.value === val)) {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = `${val} min`;
        duracionSelect.appendChild(opt);
      }
      duracionSelect.value = val;
    }
  }

  servicios.forEach((servicio) => {
    const esSel = Boolean(seleccionado && servicio.id === seleccionado.id);
    const card = document.createElement('div');
    card.className = 'service-card' + (esSel ? ' selected' : '');
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.dataset.id = servicio.id;

    card.innerHTML = `
      <div class="service-top">
        <h3 class="service-title">${escaparHTML(servicio.nombre)}</h3>
        <p class="service-desc">${escaparHTML(servicio.descripcion || '')}</p>
      </div>
      <div class="service-bottom">
        <div class="service-duration">${escaparHTML(servicio.duracionMinutos)} min</div>
        <div class="service-price">${escaparHTML(formatearCOP(servicio.precio))}</div>
      </div>
    `;

    card.addEventListener('click', () => seleccionarServicio(servicio, card));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        seleccionarServicio(servicio, card);
      }
    });
    serviciosContainer.appendChild(card);
  });
}

function seleccionarServicio(servicio, cardElement) {
  estadoReserva.servicioSeleccionado = servicio;
  estadoReserva.duracionSeleccionada = servicio.duracionMinutos || 30;
  if (duracionSelect) {
    duracionSelect.value = String(estadoReserva.duracionSeleccionada);
  }
  document.querySelectorAll('.service-card').forEach(c => c.classList.remove('selected'));
  cardElement.classList.add('selected');
  actualizarResumen();
  clearTimeout(autoAvancePaso1Timer);
  autoAvancePaso1Timer = setTimeout(() => {
    if (pasoWizardActual === 1 && estadoReserva.servicioSeleccionado) {
      mostrarPasoWizard(2);
    }
  }, 160);
}

function obtenerFechaInicialValida() {
  let iso = hoyLocalISO();
  const d = new Date(`${iso}T12:00:00`);
  if (d.getDay() === 0) {
    d.setDate(d.getDate() + 1);
    iso = formatearFechaISO(d);
  }
  return iso;
}

/**
 * Inicializa el campo de fecha restringiendo fechas pasadas y domingos
 */
function inicializarSelectorFecha() {
  const sincronizarRangoYFecha = (forzarHoy = false) => {
    const hoyValido = obtenerFechaInicialValida();
    fechaInput.min = hoyLocalISO();

    const maxDate = new Date(`${hoyLocalISO()}T12:00:00`);
    maxDate.setDate(maxDate.getDate() + 30);
    fechaInput.max = formatearFechaISO(maxDate);

    if (forzarHoy || !fechaInput.value || fechaInput.value < fechaInput.min) {
      fechaInput.value = hoyValido;
      estadoReserva.fechaSeleccionada = hoyValido;
    }
  };

  sincronizarRangoYFecha(true);

  fechaInput.addEventListener('change', (e) => {
    const fechaElegida = new Date(e.target.value + 'T00:00:00');
    if (fechaElegida.getDay() === 0) {
      mostrarToast('Los domingos la barbería permanece cerrada. Por favor elige de lunes a sábado.', 'error');
      fechaElegida.setDate(fechaElegida.getDate() + 1);
      const nuevaFecha = formatearFechaISO(fechaElegida);
      fechaInput.value = nuevaFecha;
      estadoReserva.fechaSeleccionada = nuevaFecha;
    } else {
      estadoReserva.fechaSeleccionada = e.target.value;
    }
    estadoReserva.horaSeleccionada = null;
    estadoReserva.horaOcupadaSeleccionada = null;
    renderizarSlotsHorarios();
    actualizarResumen();
  });

  // Si cambia el día mientras la pestaña está abierta, actualizar fecha mínima y activa
  const verificarCambioDia = () => {
    const minAnterior = fechaInput.min;
    const hoyActual = hoyLocalISO();
    if (minAnterior && minAnterior !== hoyActual) {
      sincronizarRangoYFecha(estadoReserva.fechaSeleccionada < hoyActual);
      renderizarSlotsHorarios();
      actualizarResumen();
    }
  };
  window.addEventListener('focus', verificarCambioDia);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') verificarCambioDia();
  });
}

function formatearHoraAMPM(hora24) {
  const raw = String(hora24 || '').trim();
  const match = raw.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return raw;
  let horas = Number(match[1]);
  const minutos = match[2];
  if (!Number.isFinite(horas) || horas < 0 || horas > 23) return raw;
  const periodo = horas >= 12 ? 'PM' : 'AM';
  horas = horas % 12 || 12;
  return `${horas}:${minutos} ${periodo}`;
}

function formatearHoraCortaAMPM(horaEntera) {
  const h = Number(horaEntera);
  if (!Number.isFinite(h) || h < 0 || h > 23) return String(horaEntera);
  const periodo = h >= 12 ? 'p' : 'a';
  const h12 = h % 12 || 12;
  return `${h12}${periodo}`;
}

/**
 * Renderiza los horarios disponibles detectando ocupación en tiempo real
 */
async function renderizarSlotsHorarios() {
  const seq = ++slotsRenderSeq;
  const fecha = estadoReserva.fechaSeleccionada;
  if (!fecha) {
    slotsContainer.innerHTML = '';
    slotsVacioMsg.style.display = 'block';
    return;
  }

  slotsVacioMsg.style.display = 'none';
  slotsVacioMsg.textContent = 'No hay turnos disponibles para esta fecha.';
  slotsContainer.innerHTML = '';

  const cfgDia = obtenerHorarioDia(fecha);
  const bloquesLabel = document.getElementById('bloquesHorarioLabel');
  const horaHint = document.getElementById('horaFlexibleHint');
  if (bloquesLabel) {
    bloquesLabel.textContent = cfgDia.activo
      ? `Horarios disponibles (${formatearHoraAMPM(cfgDia.apertura)} – ${formatearHoraAMPM(cfgDia.cierre)})`
      : 'Horarios disponibles (Día cerrado)';
  }
  if (horaHint) {
    horaHint.textContent = cfgDia.activo
      ? `Entre ${formatearHoraAMPM(cfgDia.apertura)} y ${formatearHoraAMPM(cfgDia.cierre)} para este día.`
      : 'Este día de la semana no hay atención.';
  }
  if (horaFlexibleInput) {
    horaFlexibleInput.min = cfgDia.apertura;
    horaFlexibleInput.max = cfgDia.cierre;
    horaFlexibleInput.disabled = !cfgDia.activo;
  }

  let diaCerrado = !cfgDia.activo;
  let horasOcupadas = [];
  let horasBloqueadas = [];
  let ocupacionesDetalle = [];
  try {
    const disp = await cargarDisponibilidadFecha(fecha);
    if (seq !== slotsRenderSeq) return;
    diaCerrado = diaCerrado || disp.diaCerrado;
    horasOcupadas = disp.horasOcupadas || [];
    horasBloqueadas = disp.horasBloqueadas || [];
    ocupacionesDetalle = Array.isArray(disp.ocupacionesDetalle)
      ? disp.ocupacionesDetalle
      : construirOcupacionesDetalle(horasOcupadas, horasBloqueadas);
  } catch (err) {
    if (seq !== slotsRenderSeq) return;
    console.warn('Error consultando disponibilidad en Supabase:', err);
    mostrarToast('No se pudo verificar disponibilidad en el servidor.', 'error');
  }

  if (seq !== slotsRenderSeq) return;
  slotsContainer.innerHTML = '';

  if (diaCerrado) {
    disponibilidadFechaActual = { diaCerrado: true, horasOcupadas, horasBloqueadas, ocupacionesDetalle: [] };
    if (disponibilidadOcupados) {
      disponibilidadOcupados.innerHTML = '<span class="disp-estado-cerrado">⛔ Día cerrado: el barbero no atiende en esta fecha.</span>';
    }
    slotsVacioMsg.textContent = !cfgDia.activo
      ? 'La barbería no atiende este día de la semana.'
      : 'La barbería no atiende en esta fecha (día cerrado).';
    slotsVacioMsg.style.display = 'block';
    estadoReserva.horaSeleccionada = null;
    if (horaFlexibleInput) horaFlexibleInput.value = '';
    actualizarResumen();
    return;
  }

  if (estadoReserva.horaSeleccionada && !esHoraEnHorarioAtencion(estadoReserva.horaSeleccionada, fecha)) {
    estadoReserva.horaSeleccionada = null;
    if (horaFlexibleInput) horaFlexibleInput.value = '';
  }

  disponibilidadFechaActual = { diaCerrado: false, horasOcupadas, horasBloqueadas, ocupacionesDetalle };
  detalleOcupadosExpandido = false;
  const tramos = obtenerTramosOcupados();

  const todosLosSlots = generarSlotsDisponibles(HORARIOS_CONFIG.intervaloMinutos, fecha);

  // Si la fecha seleccionada es hoy, bloquear horas que ya pasaron
  const ahora = new Date();
  const hoyISO = hoyLocalISO(ahora);
  const horaActualMinutos = ahora.getHours() * 60 + ahora.getMinutes();

  let primerDisponible = null;

  todosLosSlots.forEach(hora => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'slot-btn';
    btn.dataset.hora = hora;
    btn.textContent = formatearHoraAMPM(hora);

    const slotMinutos = horaAMinutos(hora);
    const tramoCubierto = tramos.find(t => slotMinutos >= t.inicioMin && slotMinutos < t.finMin);
    const esBloqueado = tramoCubierto ? tramoCubierto.tipo === 'bloqueado' : horasBloqueadas.includes(hora);
    const esOcupado = tramoCubierto ? tramoCubierto.tipo === 'ocupado' : horasOcupadas.includes(hora);
    const esPasado = (fecha === hoyISO && slotMinutos <= horaActualMinutos);

    if (esPasado) {
      btn.disabled = true;
      btn.title = 'Horario ya transcurrido';
    } else if (esBloqueado || esOcupado) {
      btn.classList.add(esBloqueado ? 'bloqueado' : 'is-ocupado');
      btn.setAttribute('aria-disabled', 'true');
      btn.title = 'Esta hora ya está ocupada';
      if (estadoReserva.horaOcupadaSeleccionada === hora) {
        btn.classList.add('selected-busy');
      }
      btn.addEventListener('click', () => {
        document.querySelectorAll('.slot-btn').forEach(b => b.classList.remove('selected', 'selected-busy'));
        btn.classList.add('selected-busy');
        estadoReserva.horaSeleccionada = null;
        estadoReserva.horaOcupadaSeleccionada = hora;
        if (horaFlexibleInput) horaFlexibleInput.value = hora;
        mostrarToast('Esta hora ya está ocupada', 'error');
        renderizarResumenDisponibilidad();
        actualizarResumen();
      });
    } else {
      if (!primerDisponible && !estadoReserva.horaSeleccionada) {
        primerDisponible = hora;
      }
      btn.addEventListener('click', () => {
        document.querySelectorAll('.slot-btn').forEach(b => b.classList.remove('selected', 'selected-busy'));
        btn.classList.add('selected');
        estadoReserva.horaSeleccionada = hora;
        estadoReserva.horaOcupadaSeleccionada = null;
        if (horaFlexibleInput) horaFlexibleInput.value = hora;
        renderizarResumenDisponibilidad();
        actualizarResumen();
      });
    }

    if (estadoReserva.horaSeleccionada === hora && !esPasado && !esBloqueado && !esOcupado) {
      btn.classList.add('selected');
    }

    slotsContainer.appendChild(btn);
  });

  if (slotsContainer.children.length === 0) slotsVacioMsg.style.display = 'block';

  // Autoseleccionar el primer disponible si no hay uno elegido
  if (!estadoReserva.horaSeleccionada && primerDisponible) {
    const primerBtn = Array.from(slotsContainer.children).find(b => b.dataset.hora === primerDisponible);
    if (primerBtn) {
      primerBtn.classList.add('selected');
      estadoReserva.horaSeleccionada = primerDisponible;
      if (horaFlexibleInput) horaFlexibleInput.value = primerDisponible;
    }
  } else if (estadoReserva.horaSeleccionada && horaFlexibleInput) {
    horaFlexibleInput.value = estadoReserva.horaSeleccionada;
  }

  renderizarResumenDisponibilidad();
  actualizarResumen();
}

function obtenerTramosOcupados() {
  const detalle = Array.isArray(disponibilidadFechaActual.ocupacionesDetalle) && disponibilidadFechaActual.ocupacionesDetalle.length > 0
    ? disponibilidadFechaActual.ocupacionesDetalle
    : construirOcupacionesDetalle(disponibilidadFechaActual.horasOcupadas, disponibilidadFechaActual.horasBloqueadas);

  return detalle
    .map((item) => {
      const inicioMin = horaAMinutos(item.hora);
      const dur = Number(item.duracionMinutos) || HORARIOS_CONFIG.intervaloMinutos || 30;
      const finMin = inicioMin + dur;
      return {
        ...item,
        duracionMinutos: dur,
        fin: item.fin || sumarMinutosAHora(item.hora, dur),
        inicioMin,
        finMin
      };
    })
    .filter((t) => t.inicioMin >= 0)
    .sort((a, b) => a.inicioMin - b.inicioMin);
}

function buscarConflictoHorario(hora, duracionMinutos = 30, tramos = obtenerTramosOcupados()) {
  const inicio = horaAMinutos(hora);
  if (inicio < 0) return null;
  const dur = Math.max(10, Number(duracionMinutos) || 30);
  const fin = inicio + dur;

  const tramoDentro = tramos.find((t) => inicio >= t.inicioMin && inicio < t.finMin);
  if (tramoDentro) {
    return { tipo: 'dentro', tramo: tramoDentro, libreDesde: tramoDentro.fin };
  }
  const tramoCruce = tramos.find((t) => inicio < t.finMin && fin > t.inicioMin);
  if (tramoCruce) {
    return { tipo: 'cruce', tramo: tramoCruce, libreDesde: tramoCruce.fin };
  }
  return null;
}

function renderizarLineaJornada(tramos) {
  const fecha = estadoReserva.fechaSeleccionada;
  const cfgDia = obtenerHorarioDia(fecha);
  const aperturaStr = cfgDia.apertura || HORARIOS_CONFIG.apertura;
  const cierreStr = cfgDia.cierre || HORARIOS_CONFIG.cierreFlexible || HORARIOS_CONFIG.cierre;
  const minInicio = horaAMinutos(aperturaStr);
  const minFin = horaAMinutos(cierreStr);
  const totalMin = Math.max(60, minFin - minInicio);

  const clampPct = (val) => Math.max(0, Math.min(100, val));
  const segsTramos = tramos.map((t) => {
    const left = clampPct(((t.inicioMin - minInicio) / totalMin) * 100);
    const right = clampPct(((t.finMin - minInicio) / totalMin) * 100);
    const width = Math.max(1.2, right - left);
    const clase = t.tipo === 'bloqueado' ? 'is-bloqueado' : 'is-ocupado';
    const prefijoEst = t.esEstimado ? '~' : '';
    const sufijoTipo = t.tipo === 'bloqueado' ? ' · bloqueo' : '';
    const etiqueta = `${formatearHoraAMPM(t.hora)} – ${formatearHoraAMPM(t.fin)} (${prefijoEst}${t.duracionMinutos} min${sufijoTipo}) · Libre desde ${formatearHoraAMPM(t.fin)}`;
    return `<span class="timeline-seg ${clase}" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%;" title="${escaparHTML(etiqueta)}" data-detalle="${escaparHTML(etiqueta)}" role="button" tabindex="0" aria-label="${escaparHTML(etiqueta)}"></span>`;
  }).join('');

  let segSeleccion = '';
  const horaSel = estadoReserva.horaSeleccionada;
  if (horaSel && esHoraEnHorarioAtencion(horaSel, fecha)) {
    const selIni = horaAMinutos(horaSel);
    const selFin = selIni + (Number(estadoReserva.duracionSeleccionada) || 30);
    const left = clampPct(((selIni - minInicio) / totalMin) * 100);
    const right = clampPct(((selFin - minInicio) / totalMin) * 100);
    const width = Math.max(1.5, right - left);
    const finStr = sumarMinutosAHora(horaSel, estadoReserva.duracionSeleccionada);
    segSeleccion = `<span class="timeline-seg is-seleccion" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%;" title="Tu selección: ${escaparHTML(formatearHoraAMPM(horaSel))} – ${escaparHTML(formatearHoraAMPM(finStr))} (${estadoReserva.duracionSeleccionada} min)"></span>`;
  }

  const horaPrimera = Math.ceil(minInicio / 60);
  const horaUltima = Math.floor(minFin / 60);
  const marcasHora = [];
  const etiquetasHora = [];
  for (let h = horaPrimera; h <= horaUltima; h += 1) {
    const pct = clampPct(((h * 60 - minInicio) / totalMin) * 100);
    if (pct > 0 && pct < 100) {
      marcasHora.push(`<span class="timeline-hour-mark" style="left:${pct.toFixed(2)}%;" aria-hidden="true"></span>`);
    }
    const labelH = formatearHoraCortaAMPM(h);
    etiquetasHora.push(`<span style="left:${pct.toFixed(2)}%;">${labelH}</span>`);
  }

  return `
    <div class="disponibilidad-timeline-wrap">
      <div class="disponibilidad-timeline" role="img" aria-label="Línea visual de disponibilidad de ${escaparHTML(formatearHoraAMPM(aperturaStr))} a ${escaparHTML(formatearHoraAMPM(cierreStr))}">
        ${marcasHora.join('')}
        ${segsTramos}
        ${segSeleccion}
      </div>
      <div class="timeline-ticks-hours">
        ${etiquetasHora.join('')}
      </div>
      <div class="timeline-legend">
        <span><i class="legend-dot is-libre"></i> Libre</span>
        <span><i class="legend-dot is-ocupado"></i> Ocupado</span>
        <span><i class="legend-dot is-bloqueado"></i> Bloqueado</span>
        ${horaSel ? '<span><i class="legend-dot is-seleccion"></i> Tu hora</span>' : ''}
      </div>
      <div class="timeline-detalle" id="timelineDetalle" aria-live="polite"></div>
    </div>
  `;
}

function renderizarEstadoHoraConsultada(tramos) {
  const fecha = estadoReserva.fechaSeleccionada;
  const cfgDia = obtenerHorarioDia(fecha);
  const aperturaStr = cfgDia.apertura || HORARIOS_CONFIG.apertura;
  const cierreStr = cfgDia.cierre || HORARIOS_CONFIG.cierreFlexible || '20:00';

  if (estadoReserva.horaOcupadaSeleccionada) {
    const h = estadoReserva.horaOcupadaSeleccionada;
    const conflicto = buscarConflictoHorario(h, estadoReserva.duracionSeleccionada, tramos);
    const libreTxt = conflicto?.libreDesde ? ` Libre desde las <strong>${escaparHTML(formatearHoraAMPM(conflicto.libreDesde))}</strong>.` : '';
    return `<div class="disponibilidad-consulta-estado is-busy" role="alert">⛔ <strong>Esta hora ya está ocupada</strong> (${escaparHTML(formatearHoraAMPM(h))}).${libreTxt}</div>`;
  }
  const horaConsultada = estadoReserva.horaSeleccionada || String(horaFlexibleInput?.value || '').slice(0, 5);
  const dur = Number(estadoReserva.duracionSeleccionada) || 30;
  if (!horaConsultada) {
    return `<div class="disp-tip">Elige una hora entre ${escaparHTML(formatearHoraAMPM(aperturaStr))} y ${escaparHTML(formatearHoraAMPM(cierreStr))}.</div>`;
  }
  if (!esHoraEnHorarioAtencion(horaConsultada, fecha)) {
    return `<div class="disponibilidad-consulta-estado is-busy" role="alert">⛔ Elige una hora entre ${escaparHTML(formatearHoraAMPM(aperturaStr))} y ${escaparHTML(formatearHoraAMPM(cierreStr))} para este día.</div>`;
  }

  const finConsultado = sumarMinutosAHora(horaConsultada, dur);
  const conflicto = buscarConflictoHorario(horaConsultada, dur, tramos);
  if (conflicto) {
    const { tramo, libreDesde, tipo } = conflicto;
    if (tipo === 'dentro') {
      return `<div class="disponibilidad-consulta-estado is-busy" role="alert">⛔ <strong>Esta hora ya está ocupada</strong> (${escaparHTML(formatearHoraAMPM(tramo.hora))} – ${escaparHTML(formatearHoraAMPM(tramo.fin))}). Libre desde las <strong>${escaparHTML(formatearHoraAMPM(libreDesde))}</strong>.</div>`;
    }
    return `<div class="disponibilidad-consulta-estado is-warn">⚠️ <strong>${escaparHTML(formatearHoraAMPM(horaConsultada))} – ${escaparHTML(formatearHoraAMPM(finConsultado))}</strong> (${dur} min) se cruza con un tramo ocupado (<strong>${escaparHTML(formatearHoraAMPM(tramo.hora))} – ${escaparHTML(formatearHoraAMPM(tramo.fin))}</strong>). Barbero libre desde las <strong>${escaparHTML(formatearHoraAMPM(libreDesde))}</strong>.</div>`;
  }

  return `<div class="disponibilidad-consulta-estado is-ok">✅ <strong>${escaparHTML(formatearHoraAMPM(horaConsultada))} – ${escaparHTML(formatearHoraAMPM(finConsultado))}</strong> (${dur} min) está disponible.</div>`;
}

function renderizarResumenDisponibilidad() {
  if (!disponibilidadOcupados) return;
  if (disponibilidadFechaActual.diaCerrado) {
    disponibilidadOcupados.innerHTML = '<span class="disp-estado-cerrado">⛔ Día cerrado: el barbero no atiende en esta fecha.</span>';
    return;
  }

  const cfgDia = obtenerHorarioDia(estadoReserva.fechaSeleccionada);
  const aperturaAMPM = formatearHoraAMPM(cfgDia.apertura || HORARIOS_CONFIG.apertura);
  const cierreAMPM = formatearHoraAMPM(cfgDia.cierre || HORARIOS_CONFIG.cierreFlexible || '20:00');
  const tramos = obtenerTramosOcupados();
  const timelineHtml = renderizarLineaJornada(tramos);
  const estadoHtml = renderizarEstadoHoraConsultada(tramos);

  if (tramos.length === 0) {
    disponibilidadOcupados.innerHTML = `
      <span class="disp-estado-libre">✅ Todo el rango (${escaparHTML(aperturaAMPM)} – ${escaparHTML(cierreAMPM)}) está libre por ahora. Puedes pedir cualquier hora.</span>
      ${timelineHtml}
      ${estadoHtml}
    `;
    return;
  }

  const chips = tramos.map((t) => {
    const sufijoTipo = t.tipo === 'bloqueado' ? ' · bloqueo' : '';
    const prefijoEst = t.esEstimado ? '~' : '';
    return `<span class="ocupado-chip ${t.tipo === 'bloqueado' ? 'is-bloqueado' : ''}">${escaparHTML(formatearHoraAMPM(t.hora))} – ${escaparHTML(formatearHoraAMPM(t.fin))} (${prefijoEst}${t.duracionMinutos} min${sufijoTipo}) · Libre desde ${escaparHTML(formatearHoraAMPM(t.fin))}</span>`;
  }).join('');

  const totalOcupados = tramos.length;
  const textoToggle = detalleOcupadosExpandido
    ? `▴ Ocultar detalle ocupado (${totalOcupados})`
    : `▾ Ver detalle ocupado (${totalOcupados})`;

  disponibilidadOcupados.innerHTML = `
    ${timelineHtml}
    ${estadoHtml}
    <div class="disponibilidad-detalle-wrap">
      <button
        type="button"
        id="btnToggleDetalleOcupado"
        class="btn-toggle-ocupados"
        aria-expanded="${detalleOcupadosExpandido ? 'true' : 'false'}"
        aria-controls="detalleOcupadosPanel"
      >${textoToggle}</button>
      <div id="detalleOcupadosPanel" class="disponibilidad-detalle-panel" ${detalleOcupadosExpandido ? '' : 'hidden'}>
        <div class="disp-label">⛔ Tramos ocupados / no disponibles este día:</div>
        <div class="disponibilidad-chips">${chips}</div>
      </div>
    </div>
  `;

  const btnToggle = disponibilidadOcupados.querySelector('#btnToggleDetalleOcupado');
  const detallePanel = disponibilidadOcupados.querySelector('#detalleOcupadosPanel');
  if (btnToggle && detallePanel) {
    btnToggle.addEventListener('click', () => {
      detalleOcupadosExpandido = !detalleOcupadosExpandido;
      btnToggle.setAttribute('aria-expanded', detalleOcupadosExpandido ? 'true' : 'false');
      btnToggle.textContent = detalleOcupadosExpandido
        ? `▴ Ocultar detalle ocupado (${totalOcupados})`
        : `▾ Ver detalle ocupado (${totalOcupados})`;
      detallePanel.hidden = !detalleOcupadosExpandido;
    });
  }

  const detalleEl = disponibilidadOcupados.querySelector('#timelineDetalle');
  if (detalleEl) {
    const segs = disponibilidadOcupados.querySelectorAll('.timeline-seg[data-detalle]');
    segs.forEach((seg) => {
      const mostrarDetalle = () => {
        segs.forEach((s) => s.classList.remove('is-active'));
        seg.classList.add('is-active');
        detalleEl.textContent = `⏱️ ${seg.getAttribute('data-detalle') || ''}`;
        detalleEl.classList.add('is-visible');
      };
      seg.addEventListener('click', mostrarDetalle);
      seg.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          mostrarDetalle();
        }
      });
    });
  }
}

function actualizarDomicilioUI(distanciaKm) {
  const km = Math.max(0.2, Math.min(15, Math.round((Number(distanciaKm) || 0.5) * 10) / 10));
  const recargo = calcularRecargoDomicilio(km);
  estadoReserva.domicilioDistanciaKm = km;
  estadoReserva.domicilioRecargo = estadoReserva.modalidad === 'domicilio' ? recargo : 0;
  if (domicilioDistanciaLabel) domicilioDistanciaLabel.textContent = `${km.toFixed(1)} km`;
  if (domicilioMiniDistancia) domicilioMiniDistancia.textContent = `${km.toFixed(1)} km`;
  if (domicilioMiniRecargo) domicilioMiniRecargo.textContent = formatearCOP(recargo);
  if (modalDomicilioDistancia) modalDomicilioDistancia.textContent = `${km.toFixed(1)} km`;
  if (modalDomicilioRecargo) modalDomicilioRecargo.textContent = formatearCOP(recargo);
  if (domicilioTarifaInfo) {
    const kmExtra = Math.max(0, Math.ceil(Math.max(0, km - 1)));
    domicilioTarifaInfo.innerHTML = kmExtra === 0
      ? `Dentro del barrio (0–1 km): <strong>${formatearCOP(recargo)}</strong> fijos.`
      : `Base barrio ($5.000) + ${kmExtra} km extra (${formatearCOP(kmExtra * 5000)}) = <strong>${formatearCOP(recargo)}</strong>.`;
  }
  actualizarResumen();
}

function sincronizarMarcadorMapa(mapa, marcadorActual, lat, lng, alArrastrar) {
  if (!mapa || !window.L) return marcadorActual;
  let marcador = marcadorActual;
  if (!marcador) {
    marcador = window.L.marker([lat, lng], { draggable: true }).addTo(mapa);
    marcador.on('dragend', () => {
      const pos = marcador.getLatLng();
      alArrastrar(pos.lat, pos.lng, 'mapa');
    });
  } else {
    marcador.setLatLng([lat, lng]);
  }
  const zoomObjetivo = Math.max(mapa.getZoom() || 16, 17);
  mapa.setView([lat, lng], zoomObjetivo);
  return marcador;
}

function obtenerUbicacionMapaDomicilio() {
  const lat = Number(estadoReserva.domicilioLat ?? ultimaUbicacionPendiente?.lat);
  const lng = Number(estadoReserva.domicilioLng ?? ultimaUbicacionPendiente?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return null;
  if (esCoordenadaBaseBarberia(lat, lng)) return null;
  return { lat, lng };
}

function esTextoUbicacionAutomatico(texto) {
  const actual = String(texto || '').trim();
  return !actual || /^Ubicación (GPS|en mapa)\s*\(/i.test(actual);
}

function actualizarBadgeDireccionMapa(texto) {
  if (!modalDomicilioDireccionDetectada) return;
  const limpio = String(texto || '').trim();
  if (!limpio) {
    modalDomicilioDireccionDetectada.hidden = true;
    modalDomicilioDireccionDetectada.textContent = '';
    return;
  }
  modalDomicilioDireccionDetectada.textContent = `📍 Punto seleccionado: ${limpio}`;
  modalDomicilioDireccionDetectada.hidden = false;
}

async function reverseGeocodificarPunto(lat, lng) {
  const reqSeq = ++reverseGeoSeq;
  try {
    const res = await fetch(
      `https://photon.komoot.io/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&limit=1`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok || reqSeq !== reverseGeoSeq) return;
    const data = await res.json();
    if (reqSeq !== reverseGeoSeq) return;
    const feat = Array.isArray(data?.features) ? data.features[0] : null;
    const p = feat?.properties;
    if (!p) return;
    const via = [p.street || p.name, p.housenumber ? `# ${p.housenumber}` : ''].filter(Boolean).join(' ').trim();
    const zona = [p.district || p.suburb || p.locality || p.county, p.city].filter(Boolean).join(', ');
    const etiqueta = [via, zona].filter(Boolean).join(', ');
    if (!etiqueta) return;
    actualizarBadgeDireccionMapa(etiqueta);
    if (domicilioDireccionInput && esTextoUbicacionAutomatico(domicilioDireccionInput.value)) {
      domicilioDireccionInput.value = etiqueta;
      estadoReserva.domicilioDireccion = etiqueta;
      if (modalDomicilioBuscarInput && esTextoUbicacionAutomatico(modalDomicilioBuscarInput.value)) {
        modalDomicilioBuscarInput.value = etiqueta;
      }
      actualizarResumen();
    }
  } catch (_) {}
}

function fijarUbicacionDomicilio(lat, lng, origen = 'mapa', textoExplicito = '') {
  const base = NEGOCIO_CONFIG.coordenadasBase || { lat: 3.454597, lng: -76.4882507 };
  ultimaUbicacionPendiente = { lat, lng };
  estadoReserva.domicilioLat = lat;
  estadoReserva.domicilioLng = lng;
  const dirExplicita = String(textoExplicito || '').trim();
  if (domicilioDireccionInput) {
    if (dirExplicita) {
      domicilioDireccionInput.value = dirExplicita;
      estadoReserva.domicilioDireccion = dirExplicita;
      if (modalDomicilioBuscarInput) modalDomicilioBuscarInput.value = dirExplicita;
    } else if (esTextoUbicacionAutomatico(domicilioDireccionInput.value)) {
      const refAuto = `${origen === 'gps' ? 'Ubicación GPS' : 'Ubicación en mapa'} (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
      domicilioDireccionInput.value = refAuto;
      estadoReserva.domicilioDireccion = refAuto;
    }
    domicilioDireccionInput.required = false;
  }
  marcadorCliente = sincronizarMarcadorMapa(mapaLeaflet, marcadorCliente, lat, lng, fijarUbicacionDomicilio);
  marcadorMiniCliente = sincronizarMarcadorMapa(miniMapaLeaflet, marcadorMiniCliente, lat, lng, fijarUbicacionDomicilio);
  const dist = calcularDistanciaKm(base.lat, base.lng, lat, lng);
  actualizarDomicilioUI(Math.max(0.2, dist));

  if (dirExplicita) {
    actualizarBadgeDireccionMapa(dirExplicita);
  } else {
    actualizarBadgeDireccionMapa('');
    reverseGeocodificarPunto(lat, lng);
  }
  return Math.max(0.2, dist);
}

function asegurarLeafletCargado(onReady, onError) {
  if (window.L) {
    onReady(window.L);
    return;
  }
  if (!document.getElementById('leaflet-css')) {
    const link = document.createElement('link');
    link.id = 'leaflet-css';
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(link);
  }
  if (leafletCargando) {
    setTimeout(() => asegurarLeafletCargado(onReady, onError), 150);
    return;
  }
  leafletCargando = true;
  const script = document.createElement('script');
  script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
  script.onload = () => {
    leafletCargando = false;
    if (window.L) onReady(window.L);
  };
  script.onerror = () => {
    leafletCargando = false;
    if (onError) onError();
  };
  document.head.appendChild(script);
}

function aplicarCapaMapa(mapa, capa) {
  if (!mapa || !mapa._capasFb) return;
  const target = capa === 'satelite' ? 'satelite' : 'calles';
  const { calles, satelite } = mapa._capasFb;
  if (target === 'satelite') {
    if (mapa.hasLayer(calles)) mapa.removeLayer(calles);
    if (!mapa.hasLayer(satelite)) satelite.addTo(mapa);
  } else {
    if (mapa.hasLayer(satelite)) mapa.removeLayer(satelite);
    if (!mapa.hasLayer(calles)) calles.addTo(mapa);
  }
}

function cambiarCapaMapaDomicilio(capa) {
  capaMapaActiva = capa === 'satelite' ? 'satelite' : 'calles';
  btnMapaCapaCalles?.classList.toggle('active', capaMapaActiva === 'calles');
  btnMapaCapaSatelite?.classList.toggle('active', capaMapaActiva === 'satelite');
  aplicarCapaMapa(mapaLeaflet, capaMapaActiva);
  aplicarCapaMapa(miniMapaLeaflet, capaMapaActiva);
}

function crearMapaBaseLeaflet(L, mapEl) {
  const base = NEGOCIO_CONFIG.coordenadasBase || { lat: 3.454597, lng: -76.4882507 };
  const centro = ultimaUbicacionPendiente || base;
  const mapa = L.map(mapEl, { zoomControl: true }).setView([centro.lat, centro.lng], 16);
  const calles = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 18,
    maxZoom: 19,
    attribution: '&copy; Esri, OpenStreetMap'
  });
  const satBase = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 18,
    maxZoom: 19,
    attribution: '&copy; Esri'
  });
  const satVias = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 18,
    maxZoom: 19,
    pane: 'overlayPane'
  });
  const satLugares = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 18,
    maxZoom: 19,
    pane: 'overlayPane'
  });
  const satelite = L.layerGroup([satBase, satVias, satLugares]);
  mapa._capasFb = { calles, satelite };
  aplicarCapaMapa(mapa, capaMapaActiva);

  L.circleMarker([base.lat, base.lng], {
    radius: 8,
    color: '#2563eb',
    fillColor: '#3b82f6',
    fillOpacity: 0.92,
    weight: 2
  }).addTo(mapa).bindPopup(`<b>Barbería ${escaparHTML(NEGOCIO_CONFIG.nombre)}</b><br>${escaparHTML(NEGOCIO_CONFIG.direccion)}`);
  mapa.on('click', (e) => {
    fijarUbicacionDomicilio(e.latlng.lat, e.latlng.lng, 'mapa');
  });
  return mapa;
}

function mostrarMiniMapaDomicilio() {
  if (!domicilioMiniMapaWrap) return;
  domicilioMiniMapaWrap.hidden = false;
  const miniEl = document.getElementById('domicilioMiniMap');
  if (!miniEl) return;
  if (miniMapaLeaflet) {
    setTimeout(() => {
      miniMapaLeaflet.invalidateSize();
      aplicarCapaMapa(miniMapaLeaflet, capaMapaActiva);
      if (ultimaUbicacionPendiente) {
        marcadorMiniCliente = sincronizarMarcadorMapa(
          miniMapaLeaflet,
          marcadorMiniCliente,
          ultimaUbicacionPendiente.lat,
          ultimaUbicacionPendiente.lng,
          fijarUbicacionDomicilio
        );
      }
    }, 120);
    return;
  }
  asegurarLeafletCargado(
    (L) => {
      miniMapaLeaflet = crearMapaBaseLeaflet(L, miniEl);
      if (ultimaUbicacionPendiente) {
        marcadorMiniCliente = sincronizarMarcadorMapa(
          miniMapaLeaflet,
          marcadorMiniCliente,
          ultimaUbicacionPendiente.lat,
          ultimaUbicacionPendiente.lng,
          fijarUbicacionDomicilio
        );
      }
      setTimeout(() => miniMapaLeaflet?.invalidateSize(), 160);
    },
    () => {
      miniEl.innerHTML = '<div style="padding:14px;font-size:0.82rem;color:var(--text-muted);">Mapa no disponible sin conexión.</div>';
    }
  );
}

function normalizarDireccionCali(texto) {
  let s = String(texto || '').trim();
  s = s
    .replace(/\b(?:cll|cl|c)\.?\s+(?=\d)/gi, 'Calle ')
    .replace(/\b(?:cra|cr|kr|k)\.?\s+(?=\d)/gi, 'Carrera ')
    .replace(/\b(?:avda|av)\.?\s+/gi, 'Avenida ')
    .replace(/\b(?:diag|dg)\.?\s+(?=\d)/gi, 'Diagonal ')
    .replace(/\b(?:transv|tv)\.?\s+(?=\d)/gi, 'Transversal ')
    .replace(/\b(?:n[o°º.]*|num\.?)\s*/gi, '# ')
    .replace(/\bb\/\s*/gi, 'Barrio ')
    .replace(/\s+/g, ' ')
    .trim();

  const conCali = (txt) => (/cali/i.test(txt) ? txt : `${txt}, Cali, Valle del Cauca, Colombia`);
  const variantes = [];
  const push = (v) => {
    const clean = String(v || '').trim();
    if (clean && !variantes.includes(clean)) variantes.push(clean);
  };

  push(conCali(s));
  const sinNumeral = s.replace(/#/g, ' ').replace(/\s+/g, ' ').trim();
  push(conCali(sinNumeral));

  const mCruce = sinNumeral.match(/^(Calle|Carrera|Avenida|Diagonal|Transversal)\s+([0-9]+[a-z]?)\s+(\d+[a-z]?)(?:\s*-\s*\d+)?(.*)$/i);
  if (mCruce) {
    const tipo1 = mCruce[1];
    const num1 = mCruce[2];
    const num2 = mCruce[3];
    const resto = String(mCruce[4] || '').replace(/^[,\s-]+/, '').trim();
    const tipo2 = /^calle$/i.test(tipo1) ? 'Carrera' : 'Calle';
    push(conCali(`${tipo1} ${num1} ${tipo2} ${num2}${resto ? `, ${resto}` : ''}`));
    push(conCali(`${tipo1} ${num1}${resto ? `, ${resto}` : ''}`));
  } else if (sinNumeral.includes(',')) {
    const partes = sinNumeral.split(',').map((x) => x.trim()).filter(Boolean);
    if (partes.length > 1) {
      push(conCali(partes[partes.length - 1]));
    }
  }
  return variantes;
}

function esCoordenadaEnCali(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= 3.28 && lat <= 3.58 && lng >= -76.66 && lng <= -76.40;
}

async function consultarPhotonCali(consulta) {
  const res = await fetch(
    `https://photon.komoot.io/api/?q=${encodeURIComponent(consulta)}&lat=3.454597&lon=-76.4882507&bbox=-76.62,3.31,-76.43,3.55&limit=5`,
    { headers: { Accept: 'application/json' } }
  );
  if (!res.ok) return [];
  const data = await res.json();
  const feats = Array.isArray(data?.features) ? data.features : [];
  return feats
    .map((f) => {
      const coords = f?.geometry?.coordinates || [];
      const lng = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!esCoordenadaEnCali(lat, lng)) return null;
      const p = f.properties || {};
      const principal = [p.name, p.street && p.street !== p.name ? `${p.street}${p.housenumber ? ` # ${p.housenumber}` : ''}` : '']
        .filter(Boolean)
        .join(' · ') || p.district || p.suburb || 'Ubicación en Cali';
      const sublabel = [p.district || p.suburb || p.locality, p.city || 'Cali'].filter(Boolean).join(', ');
      return { label: principal, sublabel, lat, lng };
    })
    .filter(Boolean);
}

async function consultarNominatimCali(consulta) {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&countrycodes=co&viewbox=-76.62,3.55,-76.43,3.31&bounded=1&q=${encodeURIComponent(consulta)}`,
    { headers: { Accept: 'application/json' } }
  );
  if (!res.ok) return [];
  const rows = await res.json();
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r) => {
      const lat = Number(r.lat);
      const lng = Number(r.lon);
      if (!esCoordenadaEnCali(lat, lng)) return null;
      const addr = r.address || {};
      const via = [addr.road, addr.house_number ? `# ${addr.house_number}` : ''].filter(Boolean).join(' ').trim();
      const label = via || String(r.display_name || '').split(',')[0] || 'Ubicación en Cali';
      const sublabel = [addr.suburb || addr.neighbourhood || addr.quarter, addr.city || 'Cali'].filter(Boolean).join(', ');
      return { label, sublabel, lat, lng };
    })
    .filter(Boolean);
}

async function consultarGeocodificadorCali(texto) {
  const variantes = normalizarDireccionCali(texto);
  const acumulados = [];
  for (const variante of variantes) {
    let encontrados = await consultarPhotonCali(variante).catch(() => []);
    if (!encontrados || encontrados.length === 0) {
      encontrados = await consultarNominatimCali(variante).catch(() => []);
    }
    for (const item of encontrados) {
      const duplicado = acumulados.some((prev) => calcularDistanciaKm(prev.lat, prev.lng, item.lat, item.lng) < 0.03);
      if (!duplicado) acumulados.push(item);
      if (acumulados.length >= 5) return acumulados;
    }
    if (acumulados.length > 0) return acumulados;
  }
  return acumulados;
}

function ocultarResultadosDomicilio() {
  if (domicilioResultadosInline) {
    domicilioResultadosInline.hidden = true;
    domicilioResultadosInline.innerHTML = '';
  }
  if (modalDomicilioResultados) {
    modalDomicilioResultados.hidden = true;
    modalDomicilioResultados.innerHTML = '';
  }
}

function renderizarResultadosDomicilio(lista, containerEl, mostrarMiniMapa = true) {
  if (!containerEl) return;
  containerEl.innerHTML = '';
  if (!Array.isArray(lista) || lista.length === 0) {
    containerEl.hidden = true;
    return;
  }
  lista.slice(0, 5).forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'domicilio-resultado-item';
    btn.setAttribute('role', 'option');
    btn.innerHTML = `
      <span class="domicilio-resultado-titulo">${escaparHTML(item.label)}</span>
      <span class="domicilio-resultado-sub">${escaparHTML(item.sublabel || 'Cali, Valle del Cauca')}</span>
    `;
    btn.addEventListener('click', () => {
      const fullLabel = item.sublabel ? `${item.label}, ${item.sublabel}` : item.label;
      const dist = fijarUbicacionDomicilio(item.lat, item.lng, 'busqueda', fullLabel);
      if (mostrarMiniMapa) mostrarMiniMapaDomicilio();
      ocultarResultadosDomicilio();
      mostrarToast(`Dirección ubicada (${dist.toFixed(1)} km · ${formatearCOP(calcularRecargoDomicilio(dist))}).`, 'success');
    });
    containerEl.appendChild(btn);
  });
  containerEl.hidden = false;
}

async function buscarDireccionEnMapa(texto, { origen = 'inline' } = {}) {
  const q = String(texto || '').trim();
  if (q.length < 3) {
    mostrarToast('Escribe una dirección o barrio en Cali para buscar.', 'error');
    return;
  }
  const btn = origen === 'modal' ? btnModalBuscarDireccion : btnBuscarDireccionDomicilio;
  const targetList = origen === 'modal' ? modalDomicilioResultados : domicilioResultadosInline;
  const textoOrig = btn?.textContent || '🔍 Buscar';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Buscando...';
  }
  try {
    const resultados = await consultarGeocodificadorCali(q);
    if (!resultados || resultados.length === 0) {
      ocultarResultadosDomicilio();
      mostrarToast('No encontramos esa dirección exacta en Cali. Prueba escribiendo solo calle y barrio o márcala en el mapa.', 'info');
      return;
    }
    const primero = resultados[0];
    const fullLabel = primero.sublabel ? `${primero.label}, ${primero.sublabel}` : primero.label;
    const dist = fijarUbicacionDomicilio(primero.lat, primero.lng, 'busqueda', fullLabel);
    mostrarMiniMapaDomicilio();
    if (resultados.length === 1) {
      ocultarResultadosDomicilio();
      mostrarToast(`Dirección ubicada (${dist.toFixed(1)} km · ${formatearCOP(calcularRecargoDomicilio(dist))}).`, 'success');
    } else {
      renderizarResultadosDomicilio(resultados, targetList, true);
      mostrarToast(`Mostrando ${resultados.length} opciones en Cali; toca la exacta si quieres cambiar el punto.`, 'info');
    }
  } catch (_) {
    mostrarToast('No pudimos buscar la dirección ahora. Puedes marcarla en el mapa.', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = textoOrig;
    }
  }
}

function usarMiUbicacionDomicilio() {
  if (!navigator.geolocation) {
    mostrarToast('Tu navegador no permite geolocalización.', 'error');
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      const dist = fijarUbicacionDomicilio(latitude, longitude, 'gps');
      ocultarResultadosDomicilio();
      mostrarMiniMapaDomicilio();
      mostrarToast(`Ubicación detectada (${dist.toFixed(1)} km · ${formatearCOP(calcularRecargoDomicilio(dist))}).`, 'success');
    },
    () => mostrarToast('No pudimos obtener tu ubicación. Toca "Seleccionar ubicación" para marcarla.', 'error'),
    { enableHighAccuracy: true, timeout: 8000 }
  );
}

function cargarLeafletYMapa() {
  const mapEl = document.getElementById('domicilioMap');
  if (!mapEl) return;
  if (mapaLeaflet) {
    setTimeout(() => {
      mapaLeaflet.invalidateSize();
      aplicarCapaMapa(mapaLeaflet, capaMapaActiva);
      if (ultimaUbicacionPendiente) {
        fijarUbicacionDomicilio(ultimaUbicacionPendiente.lat, ultimaUbicacionPendiente.lng, 'mapa', domicilioDireccionInput?.value || '');
      }
    }, 150);
    return;
  }
  asegurarLeafletCargado(
    (L) => {
      mapaLeaflet = crearMapaBaseLeaflet(L, mapEl);
      if (ultimaUbicacionPendiente) {
        fijarUbicacionDomicilio(ultimaUbicacionPendiente.lat, ultimaUbicacionPendiente.lng, 'mapa', domicilioDireccionInput?.value || '');
      }
      setTimeout(() => mapaLeaflet?.invalidateSize(), 180);
    },
    () => {
      mapEl.innerHTML = '<div style="padding:14px;font-size:0.82rem;color:var(--text-muted);">Mapa no disponible sin conexión.</div>';
    }
  );
}

function abrirModalMapaDomicilio() {
  if (!domicilioMapaModal) return;
  if (modalDomicilioBuscarInput && domicilioDireccionInput) {
    modalDomicilioBuscarInput.value = domicilioDireccionInput.value;
  }
  ocultarResultadosDomicilio();
  domicilioMapaModal.classList.add('active');
  cargarLeafletYMapa();
}

function cerrarModalMapaDomicilio() {
  domicilioMapaModal?.classList.remove('active');
}

function configurarDomicilioProgresivo() {
  const activarModalidad = (mod) => {
    estadoReserva.modalidad = mod === 'domicilio' ? 'domicilio' : 'barberia';
    if (btnModBarberia) btnModBarberia.classList.toggle('active', estadoReserva.modalidad === 'barberia');
    if (btnModDomicilio) btnModDomicilio.classList.toggle('active', estadoReserva.modalidad === 'domicilio');
    if (domicilioPanel) domicilioPanel.hidden = estadoReserva.modalidad !== 'domicilio';
    if (domicilioDireccionInput) {
      domicilioDireccionInput.required = estadoReserva.modalidad === 'domicilio' && !obtenerUbicacionMapaDomicilio();
    }

    if (estadoReserva.modalidad === 'domicilio') {
      actualizarDomicilioUI(estadoReserva.domicilioDistanciaKm || 0.5);
    } else {
      ocultarResultadosDomicilio();
      estadoReserva.domicilioRecargo = 0;
      actualizarResumen();
    }
  };

  btnUsarMiUbicacion?.addEventListener('click', usarMiUbicacionDomicilio);
  btnModalMiUbicacion?.addEventListener('click', usarMiUbicacionDomicilio);
  btnAbrirMapaGrande?.addEventListener('click', abrirModalMapaDomicilio);
  btnCerrarMapaModal?.addEventListener('click', cerrarModalMapaDomicilio);
  btnCancelarUbicacionMapa?.addEventListener('click', cerrarModalMapaDomicilio);
  domicilioMapaModal?.addEventListener('click', (e) => {
    if (e.target === domicilioMapaModal) cerrarModalMapaDomicilio();
  });

  btnMapaCapaCalles?.addEventListener('click', () => cambiarCapaMapaDomicilio('calles'));
  btnMapaCapaSatelite?.addEventListener('click', () => cambiarCapaMapaDomicilio('satelite'));
  btnModalCentrarBarberia?.addEventListener('click', () => {
    const base = NEGOCIO_CONFIG.coordenadasBase || { lat: 3.454597, lng: -76.4882507 };
    mapaLeaflet?.setView([base.lat, base.lng], 16);
  });

  btnConfirmarUbicacionMapa?.addEventListener('click', () => {
    if (domicilioDireccionInput && modalDomicilioBuscarInput && modalDomicilioBuscarInput.value.trim()) {
      domicilioDireccionInput.value = modalDomicilioBuscarInput.value.trim();
      estadoReserva.domicilioDireccion = domicilioDireccionInput.value;
    }
    ocultarResultadosDomicilio();
    cerrarModalMapaDomicilio();
    mostrarMiniMapaDomicilio();
    const km = estadoReserva.domicilioDistanciaKm || 0.5;
    mostrarToast(`Ubicación confirmada (${km.toFixed(1)} km · ${formatearCOP(calcularRecargoDomicilio(km))}).`, 'success');
  });

  btnBuscarDireccionDomicilio?.addEventListener('click', () => {
    buscarDireccionEnMapa(domicilioDireccionInput?.value, { origen: 'inline' });
  });
  btnModalBuscarDireccion?.addEventListener('click', () => {
    const val = modalDomicilioBuscarInput?.value;
    if (domicilioDireccionInput && val) {
      domicilioDireccionInput.value = val;
      estadoReserva.domicilioDireccion = val.trim();
    }
    buscarDireccionEnMapa(val, { origen: 'modal' });
  });

  domicilioDireccionInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      buscarDireccionEnMapa(domicilioDireccionInput.value, { origen: 'inline' });
    }
  });
  modalDomicilioBuscarInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const val = modalDomicilioBuscarInput.value;
      if (domicilioDireccionInput && val) {
        domicilioDireccionInput.value = val;
        estadoReserva.domicilioDireccion = val.trim();
      }
      buscarDireccionEnMapa(val, { origen: 'modal' });
    }
  });

  if (btnModBarberia) btnModBarberia.addEventListener('click', () => activarModalidad('barberia'));
  if (btnModDomicilio) btnModDomicilio.addEventListener('click', () => activarModalidad('domicilio'));
  if (domicilioDireccionInput) {
    domicilioDireccionInput.addEventListener('input', (e) => {
      estadoReserva.domicilioDireccion = e.target.value.trim();
    });
  }
}

/**
 * Actualiza la barra inferior de resumen en vivo
 */
function actualizarResumen() {
  const precioServicio = estadoReserva.servicioSeleccionado ? Number(estadoReserva.servicioSeleccionado.precio) || 0 : 0;
  const recargoDomicilio = estadoReserva.modalidad === 'domicilio'
    ? calcularRecargoDomicilio(estadoReserva.domicilioDistanciaKm || 0.5)
    : 0;
  estadoReserva.domicilioRecargo = recargoDomicilio;
  const total = precioServicio + recargoDomicilio;

  if (estadoReserva.servicioSeleccionado) {
    summaryServicio.textContent = estadoReserva.servicioSeleccionado.nombre;
  } else {
    summaryServicio.textContent = 'Ninguno seleccionado';
  }
  summaryPrecio.textContent = formatearCOP(total);

  if (summaryDomicilioWrap && summaryDomicilio) {
    if (estadoReserva.modalidad === 'domicilio') {
      summaryDomicilioWrap.style.display = 'flex';
      summaryDomicilio.textContent = `${formatearCOP(recargoDomicilio)} (${(estadoReserva.domicilioDistanciaKm || 0.5).toFixed(1)} km)`;
    } else {
      summaryDomicilioWrap.style.display = 'none';
    }
  }

  if (estadoReserva.fechaSeleccionada) {
    const partes = estadoReserva.fechaSeleccionada.split('-');
    summaryFecha.textContent = `${partes[2]}/${partes[1]}/${partes[0]}`;
  } else {
    summaryFecha.textContent = 'Seleccionar fecha';
  }

  if (estadoReserva.horaOcupadaSeleccionada) {
    summaryHora.textContent = `Hora ocupada (${formatearHoraAMPM(estadoReserva.horaOcupadaSeleccionada)})`;
    summaryHora.classList.add('is-busy-text');
  } else {
    summaryHora.classList.remove('is-busy-text');
    summaryHora.textContent = estadoReserva.horaSeleccionada
      ? `${formatearHoraAMPM(estadoReserva.horaSeleccionada)} · ${estadoReserva.duracionSeleccionada} min`
      : 'Seleccionar horario';
  }

  const nombreCliente = document.getElementById('clienteNombre')?.value.trim() || '';
  const telCliente = document.getElementById('clienteTelefono')?.value.trim() || '';
  if (summaryCliente) {
    summaryCliente.textContent = nombreCliente
      ? (telCliente ? `${nombreCliente} (${telCliente})` : nombreCliente)
      : '—';
  }

  const dirDomicilio = domicilioDireccionInput?.value.trim() || '';
  if (summaryModalidad) {
    summaryModalidad.textContent = estadoReserva.modalidad === 'domicilio'
      ? `A domicilio${dirDomicilio ? ` — ${dirDomicilio}` : ''}`
      : `En barbería (${NEGOCIO_CONFIG.direccion})`;
  }

  if (btnPaso4Calendar) {
    if (estadoReserva.servicioSeleccionado && estadoReserva.fechaSeleccionada && estadoReserva.horaSeleccionada) {
      btnPaso4Calendar.href = construirUrlGoogleCalendar({
        servicioNombre: estadoReserva.servicioSeleccionado.nombre,
        fecha: estadoReserva.fechaSeleccionada,
        hora: estadoReserva.horaSeleccionada,
        duracionMinutos: estadoReserva.duracionSeleccionada,
        cliente: nombreCliente || 'Cliente',
        telefono: telCliente,
        modalidad: estadoReserva.modalidad,
        domicilioDireccion: dirDomicilio,
        domicilioRecargo: recargoDomicilio,
        precio: precioServicio
      });
    } else {
      btnPaso4Calendar.removeAttribute('href');
    }
  }

  // Habilitar o deshabilitar botón directo de apartar turno
  const completo = Boolean(
    estadoReserva.servicioSeleccionado
    && estadoReserva.fechaSeleccionada
    && estadoReserva.horaSeleccionada
    && !estadoReserva.horaOcupadaSeleccionada
  );
  if (btnSubmit) btnSubmit.disabled = !completo || enviandoReserva;
}

/**
 * Configura los eventos del formulario y envío de reserva
 */
function configurarEventosFormulario() {
  if (horaFlexibleInput) {
    horaFlexibleInput.addEventListener('change', () => {
      const hora = String(horaFlexibleInput.value || '').slice(0, 5);
      if (!hora) {
        estadoReserva.horaSeleccionada = null;
        document.querySelectorAll('.slot-btn').forEach(b => b.classList.remove('selected'));
        renderizarResumenDisponibilidad();
        actualizarResumen();
        return;
      }
      if (disponibilidadFechaActual.diaCerrado) {
        mostrarToast('La barbería no atiende en esta fecha (día cerrado).', 'error');
        estadoReserva.horaSeleccionada = null;
        renderizarResumenDisponibilidad();
        actualizarResumen();
        return;
      }
      const cfgDia = obtenerHorarioDia(estadoReserva.fechaSeleccionada);
      if (!esHoraEnHorarioAtencion(hora, estadoReserva.fechaSeleccionada)) {
        mostrarToast(`Elige una hora entre ${formatearHoraAMPM(cfgDia.apertura)} y ${formatearHoraAMPM(cfgDia.cierre)} para este día.`, 'error');
        estadoReserva.horaSeleccionada = null;
        estadoReserva.horaOcupadaSeleccionada = null;
        renderizarResumenDisponibilidad();
        actualizarResumen();
        return;
      }
      const conflicto = buscarConflictoHorario(hora, estadoReserva.duracionSeleccionada);
      if (conflicto && conflicto.tipo === 'dentro') {
        mostrarToast('Esta hora ya está ocupada', 'error');
        estadoReserva.horaSeleccionada = null;
        estadoReserva.horaOcupadaSeleccionada = hora;
        document.querySelectorAll('.slot-btn').forEach(b => {
          b.classList.remove('selected');
          b.classList.toggle('selected-busy', b.dataset.hora === hora);
        });
        renderizarResumenDisponibilidad();
        actualizarResumen();
        return;
      }
      const ahora = new Date();
      const hoyISO = hoyLocalISO(ahora);
      const [hh, mm] = hora.split(':').map(Number);
      if (estadoReserva.fechaSeleccionada === hoyISO && (hh * 60 + mm) <= (ahora.getHours() * 60 + ahora.getMinutes())) {
        mostrarToast('Esa hora ya pasó hoy. Elige una hora posterior.', 'error');
        estadoReserva.horaSeleccionada = null;
        estadoReserva.horaOcupadaSeleccionada = null;
        renderizarResumenDisponibilidad();
        actualizarResumen();
        return;
      }
      document.querySelectorAll('.slot-btn').forEach(b => {
        b.classList.remove('selected-busy');
        b.classList.toggle('selected', b.dataset.hora === hora && !b.disabled && !b.classList.contains('is-ocupado') && !b.classList.contains('bloqueado'));
      });
      estadoReserva.horaOcupadaSeleccionada = null;
      estadoReserva.horaSeleccionada = hora;
      if (conflicto && conflicto.tipo === 'cruce') {
        mostrarToast(`Aviso: tu duración (${estadoReserva.duracionSeleccionada} min) se cruza con ${formatearHoraAMPM(conflicto.tramo.hora)} – ${formatearHoraAMPM(conflicto.tramo.fin)}.`, 'warning');
      }
      renderizarResumenDisponibilidad();
      actualizarResumen();
    });
  }

  if (duracionSelect) {
    duracionSelect.addEventListener('change', () => {
      const dur = Number(duracionSelect.value);
      estadoReserva.duracionSeleccionada = Number.isFinite(dur) ? dur : 30;
      renderizarResumenDisponibilidad();
      actualizarResumen();
    });
  }

  ['clienteNombre', 'clienteTelefono', 'domicilioDireccion', 'clienteNotas'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', actualizarResumen);
  });

  const obtenerDatosValidadosReserva = () => {
    const nombre = document.getElementById('clienteNombre')?.value.trim() || '';
    const telefono = document.getElementById('clienteTelefono')?.value.trim() || '';
    const email = document.getElementById('clienteEmail')?.value.trim() || '';
    const notas = document.getElementById('clienteNotas')?.value.trim() || '';
    let domicilioDireccion = domicilioDireccionInput?.value.trim() || '';
    const ubicacionMapa = obtenerUbicacionMapaDomicilio();

    if (!nombre || !telefono) {
      mostrarToast('Por favor completa tu nombre y número de teléfono.', 'error');
      return null;
    }
    if (!estadoReserva.servicioSeleccionado || !estadoReserva.fechaSeleccionada || !estadoReserva.horaSeleccionada) {
      mostrarToast('Por favor selecciona el servicio, fecha y horario.', 'error');
      return null;
    }
    if (estadoReserva.modalidad === 'domicilio' && domicilioDireccion.length < 4) {
      if (ubicacionMapa) {
        domicilioDireccion = `Ubicación en mapa (${ubicacionMapa.lat.toFixed(5)}, ${ubicacionMapa.lng.toFixed(5)})`;
        if (domicilioDireccionInput) domicilioDireccionInput.value = domicilioDireccion;
        estadoReserva.domicilioDireccion = domicilioDireccion;
      } else {
        mostrarToast('Ingresa tu dirección o marca tu ubicación en el mapa para el domicilio.', 'error');
        return null;
      }
    }
    return { nombre, telefono, email, notas, domicilioDireccion };
  };

  async function verificarCitaActivaCliente(telefono) {
    try {
      const citas = await consultarCitasPorTelefonoAsync(telefono);
      const lista = Array.isArray(citas) ? citas : (citas ? [citas] : []);
      const ahora = new Date();
      return lista.find((c) => {
        if (!c || (c.estado !== 'pendiente' && c.estado !== 'confirmado')) return false;
        const fechaHora = new Date(`${c.fecha}T${String(c.hora || '00:00').slice(0, 5)}:00`);
        return Number.isNaN(fechaHora.getTime()) || fechaHora >= ahora;
      }) || null;
    } catch (_) {
      return null;
    }
  }

  bookingForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (enviandoReserva) return;

    // Campo trampa invisible (honeypot): descarta bots silenciosamente
    const honeypot = document.getElementById('empresaUrl')?.value.trim();
    if (honeypot) {
      bookingForm.reset();
      mostrarToast('¡Solicitud enviada! El barbero confirmará tu turno pronto.', 'success');
      actualizarResumen();
      return;
    }

    const datos = obtenerDatosValidadosReserva();
    if (!datos) return;

    enviandoReserva = true;
    if (btnSubmit) {
      btnSubmit.disabled = true;
      btnSubmit.textContent = 'Enviando solicitud...';
    }
    try {
      const citaActiva = await verificarCitaActivaCliente(datos.telefono);
      if (citaActiva) {
        mostrarToast(
          `Ya tienes una cita activa (${citaActiva.fecha} a las ${citaActiva.hora} h) y no puedes solicitar otra en este momento.`,
          'error'
        );
        return;
      }

      // Enviar solicitud (el horario queda pendiente hasta que el barbero confirme)
      const nuevaReserva = await crearReservaAsync({
        cliente: datos.nombre,
        telefono: datos.telefono,
        email: datos.email,
        servicioId: estadoReserva.servicioSeleccionado.id,
        fecha: estadoReserva.fechaSeleccionada,
        hora: estadoReserva.horaSeleccionada,
        duracionMinutos: estadoReserva.duracionSeleccionada,
        notas: datos.notas,
        modalidad: estadoReserva.modalidad,
        domicilioDireccion: datos.domicilioDireccion,
        domicilioDistanciaKm: estadoReserva.modalidad === 'domicilio' ? estadoReserva.domicilioDistanciaKm : 0,
        domicilioLat: estadoReserva.modalidad === 'domicilio'
          ? (estadoReserva.domicilioLat ?? ultimaUbicacionPendiente?.lat ?? null)
          : null,
        domicilioLng: estadoReserva.modalidad === 'domicilio'
          ? (estadoReserva.domicilioLng ?? ultimaUbicacionPendiente?.lng ?? null)
          : null
      });

      // Notificar éxito y abrir modal
      mostrarModalConfirmacion(nuevaReserva);
      mostrarToast('¡Solicitud enviada! El barbero confirmará tu turno pronto.', 'success');

      // Limpiar formulario y refrescar slots
      bookingForm.reset();
      if (domicilioMiniMapaWrap) domicilioMiniMapaWrap.hidden = true;
      ocultarResultadosDomicilio();
      actualizarBadgeDireccionMapa('');
      ultimaUbicacionPendiente = null;
      estadoReserva.domicilioLat = null;
      estadoReserva.domicilioLng = null;
      estadoReserva.domicilioDireccion = '';
      estadoReserva.domicilioDistanciaKm = 0.5;
      estadoReserva.domicilioRecargo = 0;
      if (marcadorCliente && mapaLeaflet) {
        mapaLeaflet.removeLayer(marcadorCliente);
        marcadorCliente = null;
      }
      if (marcadorMiniCliente && miniMapaLeaflet) {
        miniMapaLeaflet.removeLayer(marcadorMiniCliente);
        marcadorMiniCliente = null;
      }
      const fechaRestaurada = obtenerFechaInicialValida();
      estadoReserva.fechaSeleccionada = fechaRestaurada;
      if (fechaInput) fechaInput.value = fechaRestaurada;
      estadoReserva.servicioSeleccionado = null;
      estadoReserva.horaSeleccionada = null;
      estadoReserva.horaOcupadaSeleccionada = null;
      renderizarServicios();
      if (btnModBarberia) btnModBarberia.click();
      await renderizarSlotsHorarios();
      mostrarPasoWizard(1);
    } catch (err) {
      mostrarToast(err.message, 'error');
      await renderizarSlotsHorarios();
    } finally {
      enviandoReserva = false;
      if (btnSubmit) btnSubmit.textContent = 'Apartar turno';
      actualizarResumen();
    }
  });

  btnCerrarModal?.addEventListener('click', () => {
    confirmacionModal.classList.remove('active');
  });
  confirmacionModal?.addEventListener('click', (e) => {
    if (e.target === confirmacionModal) confirmacionModal.classList.remove('active');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && confirmacionModal?.classList.contains('active')) {
      confirmacionModal.classList.remove('active');
    }
  });
}

function describirModalidadCorta(reserva) {
  if (reserva?.modalidad === 'domicilio') {
    const dir = String(reserva.domicilioDireccion || '').trim();
    const recargo = Number(reserva.domicilioRecargo) || 0;
    const partes = ['A domicilio'];
    if (dir) partes.push(dir);
    if (recargo > 0) partes.push(`recargo ${formatearCOP(recargo)}`);
    return partes.join(' · ');
  }
  return 'En barbería';
}

function construirMensajeComprobanteWhatsApp(
  reserva,
  saludo = `Hola, acabo de solicitar un turno en ${NEGOCIO_CONFIG.nombre}.`
) {
  const cliente = String(reserva?.cliente || 'Cliente').trim();
  const servicio = String(reserva?.servicioNombre || 'Servicio').trim();
  const fecha = String(reserva?.fecha || '').trim();
  const horaLegible = formatearHoraAMPM(reserva?.hora || '');
  const fechaHora = fecha && horaLegible ? `${fecha} a las ${horaLegible}` : (fecha || horaLegible);
  const modalidad = describirModalidadCorta(reserva);

  return [
    saludo,
    `Cliente: ${cliente}`,
    `Servicio: ${servicio}`,
    `Fecha y hora: ${fechaHora}`,
    `Modalidad: ${modalidad}`
  ].join('\n');
}

/**
 * Despliega el comprobante modal con opciones de compartir y calendario
 */
function mostrarModalConfirmacion(reserva) {
  const modalTitulo = document.getElementById('modalConfirmacionTitulo');
  const modalSubtitulo = document.getElementById('modalConfirmacionSubtitulo');
  const esPendiente = reserva.estado === 'pendiente';
  if (modalTitulo) {
    modalTitulo.textContent = esPendiente ? 'Solicitud de Turno Enviada' : 'Reserva Confirmada';
  }
  if (modalSubtitulo) {
    modalSubtitulo.textContent = esPendiente
      ? 'Tu solicitud quedó pendiente. El barbero revisará disponibilidad y te confirmará por WhatsApp.'
      : 'Tu turno ha quedado asentado en el sistema.';
  }

  ticketCliente.textContent = reserva.cliente;
  ticketServicio.textContent = reserva.servicioNombre;
  ticketFechaHora.textContent = `${reserva.fecha} a las ${formatearHoraAMPM(reserva.hora)}`;

  const esDomicilio = reserva.modalidad === 'domicilio';
  const recargo = esDomicilio ? (Number(reserva.domicilioRecargo) || 0) : 0;
  const totalFinal = (Number(reserva.precio) || 0) + recargo;

  const ticketLugar = document.getElementById('ticketLugar');
  const ticketDomicilioRow = document.getElementById('ticketDomicilioRow');
  const ticketDomicilio = document.getElementById('ticketDomicilio');
  if (ticketLugar) {
    ticketLugar.textContent = esDomicilio
      ? `A domicilio — ${reserva.domicilioDireccion || 'Cali'}`
      : `${NEGOCIO_CONFIG.nombre} — ${NEGOCIO_CONFIG.direccion}`;
  }
  if (ticketDomicilioRow && ticketDomicilio) {
    ticketDomicilioRow.style.display = esDomicilio ? 'flex' : 'none';
    if (esDomicilio) {
      ticketDomicilio.textContent = `${formatearCOP(recargo)} (${Number(reserva.domicilioDistanciaKm || 0).toFixed(1)} km)`;
    }
  }
  ticketTotal.textContent = formatearCOP(totalFinal);

  // Enlace a WhatsApp de la Barbería con datos esenciales (sin teléfono ni texto largo)
  const mensajeWhatsApp = encodeURIComponent(construirMensajeComprobanteWhatsApp(reserva));
  // WhatsApp del barbero activo (Pruebas Beymar o Producción Frank)
  const waActivo = obtenerWhatsappActivo();
  btnWhatsApp.href = `${waActivo.whatsappUrl}?text=${mensajeWhatsApp}`;

  // Enlace directo a Google Calendar
  btnCalendar.href = construirUrlGoogleCalendar(reserva);

  confirmacionModal.classList.add('active');
}

/**
 * Calcula fechas de inicio/fin en zona horaria America/Bogota (UTC-5)
 * para Google Calendar (YYYYMMDDTHHMMSS).
 */
function calcularRangoCalendarioBogota(reserva) {
  const matchFecha = String(reserva?.fecha || '').match(/(\d{4})-(\d{2})-(\d{2})/);
  const matchHora = String(reserva?.hora || '').match(/(\d{1,2}):(\d{2})/);
  const hoy = new Date();
  const anio = matchFecha ? Number(matchFecha[1]) : hoy.getFullYear();
  const mes = matchFecha ? Number(matchFecha[2]) : (hoy.getMonth() + 1);
  const dia = matchFecha ? Number(matchFecha[3]) : hoy.getDate();
  const hora = matchHora ? Math.min(23, Math.max(0, Number(matchHora[1]))) : 9;
  const min = matchHora ? Math.min(59, Math.max(0, Number(matchHora[2]))) : 0;
  const duracionMin = Math.max(15, Number(reserva?.duracionMinutos || reserva?.duracion) || 30);

  const pad2 = (n) => String(n).padStart(2, '0');
  const formatUTC = (ms) => {
    const d = new Date(ms);
    return (
      `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}` +
      `T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}00`
    );
  };

  const inicioBogotaMs = Date.UTC(anio, mes - 1, dia, hora, min, 0);
  const finBogotaMs = inicioBogotaMs + duracionMin * 60000;
  // Colombia (America/Bogota) es UTC-5 todo el año
  const OFFSET_BOGOTA_MS = 5 * 3600000;

  return {
    duracionMin,
    inicioLocal: formatUTC(inicioBogotaMs),
    finLocal: formatUTC(finBogotaMs),
    inicioUtc: `${formatUTC(inicioBogotaMs + OFFSET_BOGOTA_MS)}Z`,
    finUtc: `${formatUTC(finBogotaMs + OFFSET_BOGOTA_MS)}Z`
  };
}

function obtenerUbicacionReserva(reserva) {
  if (reserva.modalidad === 'domicilio') {
    return `A domicilio — ${reserva.domicilioDireccion || 'Cali'}`;
  }
  return `${NEGOCIO_CONFIG.nombre} — ${NEGOCIO_CONFIG.direccion || NEGOCIO_CONFIG.ubicacion}`;
}

function construirDescripcionCalendario(reserva, duracionMin) {
  const esDomicilio = reserva.modalidad === 'domicilio';
  const recargo = esDomicilio ? (Number(reserva.domicilioRecargo) || 0) : 0;
  const basePrecio = Number(reserva.precio) || 0;
  const totalMostrar = reserva.total != null ? Number(reserva.total) : (basePrecio + recargo);

  const mapsLink = esDomicilio
    ? construirUrlMapsDomicilio(reserva)
    : (NEGOCIO_CONFIG.mapsUrl || '');

  const lineas = [
    `Servicio: ${reserva.servicioNombre}`,
    reserva.cliente ? `Cliente: ${reserva.cliente}` : '',
    `Fecha y hora: ${reserva.fecha} ${reserva.hora} (hora Colombia)`,
    `Duración: ${duracionMin} min`,
    `Ubicación: ${obtenerUbicacionReserva(reserva)}`,
    mapsLink ? `Cómo llegar (Maps): ${mapsLink}` : '',
    totalMostrar > 0 ? `Total: ${formatearCOP(totalMostrar)}` : '',
    reserva.notas ? `Notas: ${reserva.notas}` : ''
  ].filter(Boolean);
  return lineas.join('\n');
}

/**
 * Construye el enlace oficial de Google Calendar con zona horaria America/Bogota
 */
function construirUrlGoogleCalendar(reserva) {
  const { duracionMin, inicioLocal, finLocal } = calcularRangoCalendarioBogota(reserva);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${NEGOCIO_CONFIG.nombre} — ${reserva.servicioNombre}`,
    dates: `${inicioLocal}/${finLocal}`,
    ctz: 'America/Bogota',
    location: obtenerUbicacionReserva(reserva),
    details: construirDescripcionCalendario(reserva, duracionMin)
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Muestra mensajes flotantes (Toasts)
 */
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
  const texto = document.createElement('span');
  texto.textContent = String(mensaje);
  toast.appendChild(texto);

  container.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 4000);
}

/**
 * Registra el Service Worker para capacidad offline y PWA
 */
function registrarServiceWorker() {
  registrarServiceWorkerActualizable();
}
