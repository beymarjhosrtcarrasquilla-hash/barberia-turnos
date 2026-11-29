import {
  NEGOCIO_CONFIG,
  SERVICIOS,
  HORARIOS_CONFIG,
  generarSlotsDisponibles,
  esHoraEnHorarioAtencion,
  horaAMinutos,
  sumarMinutosAHora,
  construirOcupacionesDetalle,
  cargarDisponibilidadFecha,
  crearReservaAsync,
  consultarReservaClienteAsync,
  cancelarReservaClienteAsync,
  formatearFechaISO,
  formatearCOP,
  escaparHTML,
  inicializarContactoNegocio,
  inicializarModalSoporte
} from './storage.js';

// Estado de la reserva en curso
const estadoReserva = {
  servicioSeleccionado: null,
  fechaSeleccionada: null,
  horaSeleccionada: null,
  duracionSeleccionada: 30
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
const duracionSelect = document.getElementById('duracionSelect');
const bookingForm = document.getElementById('bookingForm');
const btnSubmit = document.getElementById('btnSubmit');

// Elementos de resumen en vivo
const summaryServicio = document.getElementById('summaryServicio');
const summaryFecha = document.getElementById('summaryFecha');
const summaryHora = document.getElementById('summaryHora');
const summaryPrecio = document.getElementById('summaryPrecio');

// Modal de confirmación
const confirmacionModal = document.getElementById('confirmacionModal');
const ticketCodigo = document.getElementById('ticketCodigo');
const ticketCliente = document.getElementById('ticketCliente');
const ticketServicio = document.getElementById('ticketServicio');
const ticketFechaHora = document.getElementById('ticketFechaHora');
const ticketTotal = document.getElementById('ticketTotal');
const btnWhatsApp = document.getElementById('btnWhatsApp');
const btnCalendar = document.getElementById('btnCalendar');
const btnCerrarModal = document.getElementById('btnCerrarModal');

// Consulta / cancelación por código
const consultaForm = document.getElementById('consultaForm');
const consultaCodigo = document.getElementById('consultaCodigo');
const consultaTelefono = document.getElementById('consultaTelefono');
const consultaResultado = document.getElementById('consultaResultado');

/**
 * Inicialización de la aplicación
 */
document.addEventListener('DOMContentLoaded', () => {
  renderizarServicios();
  inicializarContactoNegocio();
  configurarCompartirWhatsApp();
  inicializarSelectorFecha();
  configurarConsultaCita();
  configurarEventosFormulario();
  inicializarModalSoporte({ defaultOrigen: 'cliente', onToast: mostrarToast });
  actualizarResumen();
  registrarServiceWorker();
});

/**
 * Configura el botón de compartir por WhatsApp en el Portal del Cliente
 */
function configurarCompartirWhatsApp() {
  const btnShareWa = document.getElementById('btnCompartirWhatsApp');
  if (!btnShareWa) return;
  const urlPublica = NEGOCIO_CONFIG.urlPublica || 'https://fran-barbe.pages.dev';
  const mensaje = encodeURIComponent(
    `Agenda tu corte en ${NEGOCIO_CONFIG.nombre} (Cali) aquí: ${urlPublica}`
  );
  btnShareWa.href = `https://wa.me/?text=${mensaje}`;
}

/**
 * Sección "¿Ya tienes cita?": consulta o cancela con código + teléfono
 */
function configurarConsultaCita() {
  if (!consultaForm) return;
  const mostrar = (reserva, mensaje, tipo = 'info') => {
    consultaResultado.textContent = '';
    if (mensaje) {
      const p = document.createElement('p');
      p.className = `consulta-msg ${tipo}`;
      p.textContent = mensaje;
      consultaResultado.appendChild(p);
    }
    if (!reserva) return;
    const lista = document.createElement('ul');
    lista.className = 'consulta-detalle';
    [
      ['Código', reserva.codigo],
      ['Servicio', reserva.servicioNombre],
      ['Fecha y hora', `${reserva.fecha} a las ${reserva.hora} h`],
      ['Total', formatearCOP(reserva.precio)],
      ['Estado', reserva.estado]
    ].forEach(([k, v]) => {
      const li = document.createElement('li');
      const b = document.createElement('strong');
      b.textContent = `${k}: `;
      li.append(b, document.createTextNode(String(v)));
      lista.appendChild(li);
    });
    consultaResultado.appendChild(lista);
    if (reserva.estado === 'confirmado' || reserva.estado === 'pendiente') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-secondary';
      btn.textContent = 'Cancelar mi cita';
      btn.addEventListener('click', async () => {
        if (!confirm('¿Seguro que deseas cancelar tu cita?')) return;
        btn.disabled = true;
        try {
          const r = await cancelarReservaClienteAsync(consultaCodigo.value, consultaTelefono.value);
          mostrar(r, 'Tu cita fue cancelada y el horario quedó libre.', 'success');
          await renderizarSlotsHorarios();
        } catch (err) {
          mostrar(null, err.message, 'error');
        } finally {
          btn.disabled = false;
        }
      });
      consultaResultado.appendChild(btn);
    }
  };

  consultaForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const r = await consultarReservaClienteAsync(consultaCodigo.value, consultaTelefono.value);
      if (!r) mostrar(null, 'No encontramos una cita con ese código y teléfono.', 'error');
      else mostrar(r, '', 'info');
    } catch (err) {
      mostrar(null, err.message, 'error');
    }
  });
}

/**
 * Renderiza el catálogo de servicios
 */
function renderizarServicios() {
  serviciosContainer.innerHTML = '';
  SERVICIOS.forEach((servicio, index) => {
    const card = document.createElement('div');
    card.className = 'service-card' + (index === 0 ? ' selected' : '');
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.dataset.id = servicio.id;

    card.innerHTML = `
      <div class="service-top">
        <h3 class="service-title">${escaparHTML(servicio.nombre)}</h3>
        <p class="service-desc">${escaparHTML(servicio.descripcion)}</p>
      </div>
      <div class="service-bottom">
        <div class="service-duration">${escaparHTML(servicio.duracionMinutos)} min</div>
        <div class="service-price">${escaparHTML(formatearCOP(servicio.precio))}</div>
      </div>
    `;

    card.addEventListener('click', () => seleccionarServicio(servicio, card));
    serviciosContainer.appendChild(card);

    if (index === 0) {
      estadoReserva.servicioSeleccionado = servicio;
    }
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
}

/**
 * Inicializa el campo de fecha restringiendo fechas pasadas y domingos
 */
function inicializarSelectorFecha() {
  const hoy = new Date();
  // Si hoy es domingo (0), saltar al lunes
  if (hoy.getDay() === 0) {
    hoy.setDate(hoy.getDate() + 1);
  }
  const hoyISO = formatearFechaISO(hoy);
  fechaInput.min = hoyISO;
  fechaInput.value = hoyISO;
  estadoReserva.fechaSeleccionada = hoyISO;

  // Fecha máxima: 30 días adelante
  const maxDate = new Date();
  maxDate.setDate(maxDate.getDate() + 30);
  fechaInput.max = formatearFechaISO(maxDate);

  fechaInput.addEventListener('change', (e) => {
    const fechaElegida = new Date(e.target.value + 'T00:00:00');
    // Si el usuario elige un domingo
    if (fechaElegida.getDay() === 0) {
      mostrarToast('Los domingos la barbería permanece cerrada. Por favor elige de lunes a sábado.', 'error');
      // Mover al siguiente lunes
      fechaElegida.setDate(fechaElegida.getDate() + 1);
      const nuevaFecha = formatearFechaISO(fechaElegida);
      fechaInput.value = nuevaFecha;
      estadoReserva.fechaSeleccionada = nuevaFecha;
    } else {
      estadoReserva.fechaSeleccionada = e.target.value;
    }
    estadoReserva.horaSeleccionada = null;
    renderizarSlotsHorarios();
    actualizarResumen();
  });

  renderizarSlotsHorarios();
}

/**
 * Renderiza los horarios disponibles detectando ocupación en tiempo real
 */
async function renderizarSlotsHorarios() {
  const fecha = estadoReserva.fechaSeleccionada;
  if (!fecha) {
    slotsContainer.innerHTML = '';
    slotsVacioMsg.style.display = 'block';
    return;
  }

  slotsVacioMsg.style.display = 'none';
  slotsVacioMsg.textContent = 'No hay turnos disponibles para esta fecha.';
  slotsContainer.innerHTML = '';

  let diaCerrado = false;
  let horasOcupadas = [];
  let horasBloqueadas = [];
  let ocupacionesDetalle = [];
  try {
    const disp = await cargarDisponibilidadFecha(fecha);
    diaCerrado = disp.diaCerrado;
    horasOcupadas = disp.horasOcupadas || [];
    horasBloqueadas = disp.horasBloqueadas || [];
    ocupacionesDetalle = Array.isArray(disp.ocupacionesDetalle)
      ? disp.ocupacionesDetalle
      : construirOcupacionesDetalle(horasOcupadas, horasBloqueadas);
  } catch (err) {
    console.warn('Error consultando disponibilidad en Supabase:', err);
    mostrarToast('No se pudo verificar disponibilidad en el servidor.', 'error');
  }

  if (diaCerrado) {
    disponibilidadFechaActual = { diaCerrado: true, horasOcupadas, horasBloqueadas, ocupacionesDetalle: [] };
    if (disponibilidadOcupados) {
      disponibilidadOcupados.innerHTML = '<span class="disp-estado-cerrado">⛔ Día cerrado: el barbero no atiende en esta fecha.</span>';
    }
    slotsVacioMsg.textContent = 'La barbería no atiende en esta fecha (día cerrado).';
    slotsVacioMsg.style.display = 'block';
    estadoReserva.horaSeleccionada = null;
    if (horaFlexibleInput) horaFlexibleInput.value = '';
    actualizarResumen();
    return;
  }

  disponibilidadFechaActual = { diaCerrado: false, horasOcupadas, horasBloqueadas, ocupacionesDetalle };
  detalleOcupadosExpandido = false;
  const tramos = obtenerTramosOcupados();

  const todosLosSlots = generarSlotsDisponibles();

  // Si la fecha seleccionada es hoy, bloquear horas que ya pasaron
  const ahora = new Date();
  const hoyISO = formatearFechaISO(ahora);
  const horaActualMinutos = ahora.getHours() * 60 + ahora.getMinutes();

  let primerDisponible = null;

  todosLosSlots.forEach(hora => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'slot-btn';
    btn.textContent = hora;

    const slotMinutos = horaAMinutos(hora);
    const tramoCubierto = tramos.find(t => slotMinutos >= t.inicioMin && slotMinutos < t.finMin);
    const esBloqueado = tramoCubierto ? tramoCubierto.tipo === 'bloqueado' : horasBloqueadas.includes(hora);
    const esOcupado = tramoCubierto ? tramoCubierto.tipo === 'ocupado' : horasOcupadas.includes(hora);
    const esPasado = (fecha === hoyISO && slotMinutos <= horaActualMinutos);

    if (esBloqueado || esOcupado || esPasado) {
      btn.disabled = true;
      if (esBloqueado) {
        btn.classList.add('bloqueado');
        btn.title = tramoCubierto
          ? `Bloqueado por el barbero (${tramoCubierto.hora} – ${tramoCubierto.fin}, ${tramoCubierto.duracionMinutos} min)`
          : 'Horario bloqueado por el barbero';
      } else if (esOcupado) {
        btn.title = tramoCubierto
          ? `Ocupado (${tramoCubierto.hora} – ${tramoCubierto.fin}, ${tramoCubierto.duracionMinutos} min)`
          : 'Horario ocupado';
      } else {
        btn.title = 'Horario ya transcurrido';
      }
    } else {
      if (!primerDisponible && !estadoReserva.horaSeleccionada) {
        primerDisponible = hora;
      }
      btn.addEventListener('click', () => {
        document.querySelectorAll('.slot-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        estadoReserva.horaSeleccionada = hora;
        if (horaFlexibleInput) horaFlexibleInput.value = hora;
        renderizarResumenDisponibilidad();
        actualizarResumen();
      });
    }

    if (estadoReserva.horaSeleccionada === hora && !btn.disabled) {
      btn.classList.add('selected');
    }

    slotsContainer.appendChild(btn);
  });

  if (slotsContainer.children.length === 0) slotsVacioMsg.style.display = 'block';

  // Autoseleccionar el primer disponible si no hay uno elegido
  if (!estadoReserva.horaSeleccionada && primerDisponible) {
    const primerBtn = Array.from(slotsContainer.children).find(b => b.textContent === primerDisponible);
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
  const minInicio = horaAMinutos(HORARIOS_CONFIG.apertura);
  const minFin = horaAMinutos(HORARIOS_CONFIG.cierreFlexible || HORARIOS_CONFIG.cierre);
  const totalMin = Math.max(60, minFin - minInicio);

  const clampPct = (val) => Math.max(0, Math.min(100, val));
  const segsTramos = tramos.map((t) => {
    const left = clampPct(((t.inicioMin - minInicio) / totalMin) * 100);
    const right = clampPct(((t.finMin - minInicio) / totalMin) * 100);
    const width = Math.max(1.2, right - left);
    const clase = t.tipo === 'bloqueado' ? 'is-bloqueado' : 'is-ocupado';
    const prefijoEst = t.esEstimado ? '~' : '';
    const sufijoTipo = t.tipo === 'bloqueado' ? ' · bloqueo' : '';
    const etiqueta = `${t.hora} – ${t.fin} (${prefijoEst}${t.duracionMinutos} min${sufijoTipo}) · Libre desde ${t.fin}`;
    return `<span class="timeline-seg ${clase}" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%;" title="${escaparHTML(etiqueta)}" data-detalle="${escaparHTML(etiqueta)}" role="button" tabindex="0" aria-label="${escaparHTML(etiqueta)}"></span>`;
  }).join('');

  let segSeleccion = '';
  const horaSel = estadoReserva.horaSeleccionada;
  if (horaSel && esHoraEnHorarioAtencion(horaSel)) {
    const selIni = horaAMinutos(horaSel);
    const selFin = selIni + (Number(estadoReserva.duracionSeleccionada) || 30);
    const left = clampPct(((selIni - minInicio) / totalMin) * 100);
    const right = clampPct(((selFin - minInicio) / totalMin) * 100);
    const width = Math.max(1.5, right - left);
    const finStr = sumarMinutosAHora(horaSel, estadoReserva.duracionSeleccionada);
    segSeleccion = `<span class="timeline-seg is-seleccion" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%;" title="Tu selección: ${escaparHTML(horaSel)} – ${escaparHTML(finStr)} (${estadoReserva.duracionSeleccionada} min)"></span>`;
  }

  return `
    <div class="disponibilidad-timeline-wrap">
      <div class="disponibilidad-timeline" role="img" aria-label="Línea visual de disponibilidad de 09:00 a 20:00">
        ${segsTramos}
        ${segSeleccion}
      </div>
      <div class="timeline-ticks">
        <span>09:00</span>
        <span>12:00</span>
        <span>15:00</span>
        <span>18:00</span>
        <span>20:00</span>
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
  const horaConsultada = estadoReserva.horaSeleccionada || String(horaFlexibleInput?.value || '').slice(0, 5);
  const dur = Number(estadoReserva.duracionSeleccionada) || 30;
  if (!horaConsultada || !esHoraEnHorarioAtencion(horaConsultada)) {
    return '<div class="disp-tip">Selecciona un bloque o escribe tu hora flexible entre 09:00 y 20:00.</div>';
  }

  const finConsultado = sumarMinutosAHora(horaConsultada, dur);
  const conflicto = buscarConflictoHorario(horaConsultada, dur, tramos);
  if (conflicto) {
    const { tramo, libreDesde, tipo } = conflicto;
    const motivo = tramo.tipo === 'bloqueado' ? 'bloqueo del barbero' : 'turno ocupado';
    const detalle = tipo === 'dentro'
      ? `<strong>${escaparHTML(horaConsultada)}</strong> cae dentro de un ${motivo} (<strong>${escaparHTML(tramo.hora)} – ${escaparHTML(tramo.fin)}</strong>, ${tramo.duracionMinutos} min).`
      : `<strong>${escaparHTML(horaConsultada)} – ${escaparHTML(finConsultado)}</strong> (${dur} min) se cruza con un ${motivo} (<strong>${escaparHTML(tramo.hora)} – ${escaparHTML(tramo.fin)}</strong>).`;
    return `<div class="disponibilidad-consulta-estado is-warn">⚠️ ${detalle} Barbero libre desde las <strong>${escaparHTML(libreDesde)}</strong>.</div>`;
  }

  return `<div class="disponibilidad-consulta-estado is-ok">✅ <strong>${escaparHTML(horaConsultada)} – ${escaparHTML(finConsultado)}</strong> (${dur} min) está disponible.</div>`;
}

function renderizarResumenDisponibilidad() {
  if (!disponibilidadOcupados) return;
  if (disponibilidadFechaActual.diaCerrado) {
    disponibilidadOcupados.innerHTML = '<span class="disp-estado-cerrado">⛔ Día cerrado: el barbero no atiende en esta fecha.</span>';
    return;
  }

  const tramos = obtenerTramosOcupados();
  const timelineHtml = renderizarLineaJornada(tramos);
  const estadoHtml = renderizarEstadoHoraConsultada(tramos);

  if (tramos.length === 0) {
    disponibilidadOcupados.innerHTML = `
      <span class="disp-estado-libre">✅ Todo el rango (09:00 – 20:00) está libre por ahora. Puedes pedir cualquier hora.</span>
      ${timelineHtml}
      ${estadoHtml}
    `;
    return;
  }

  const chips = tramos.map((t) => {
    const sufijoTipo = t.tipo === 'bloqueado' ? ' · bloqueo' : '';
    const prefijoEst = t.esEstimado ? '~' : '';
    return `<span class="ocupado-chip ${t.tipo === 'bloqueado' ? 'is-bloqueado' : ''}">${escaparHTML(t.hora)} – ${escaparHTML(t.fin)} (${prefijoEst}${t.duracionMinutos} min${sufijoTipo}) · Libre desde ${escaparHTML(t.fin)}</span>`;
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

/**
 * Actualiza la barra inferior de resumen en vivo
 */
function actualizarResumen() {
  if (estadoReserva.servicioSeleccionado) {
    summaryServicio.textContent = estadoReserva.servicioSeleccionado.nombre;
    summaryPrecio.textContent = formatearCOP(estadoReserva.servicioSeleccionado.precio);
  } else {
    summaryServicio.textContent = 'Ninguno seleccionado';
    summaryPrecio.textContent = formatearCOP(0);
  }

  if (estadoReserva.fechaSeleccionada) {
    const partes = estadoReserva.fechaSeleccionada.split('-');
    summaryFecha.textContent = `${partes[2]}/${partes[1]}/${partes[0]}`;
  } else {
    summaryFecha.textContent = 'Seleccionar fecha';
  }

  summaryHora.textContent = estadoReserva.horaSeleccionada
    ? `${estadoReserva.horaSeleccionada} h · ${estadoReserva.duracionSeleccionada} min`
    : 'Seleccionar horario';

  // Habilitar o deshabilitar botón de confirmar
  const completo = estadoReserva.servicioSeleccionado && estadoReserva.fechaSeleccionada && estadoReserva.horaSeleccionada;
  btnSubmit.disabled = !completo;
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
      if (!esHoraEnHorarioAtencion(hora)) {
        mostrarToast('Elige una hora entre 09:00 y 20:00.', 'error');
        estadoReserva.horaSeleccionada = null;
        renderizarResumenDisponibilidad();
        actualizarResumen();
        return;
      }
      const conflicto = buscarConflictoHorario(hora, estadoReserva.duracionSeleccionada);
      if (conflicto && conflicto.tipo === 'dentro') {
        mostrarToast(`Esa hora cae en un tramo no disponible (${conflicto.tramo.hora} – ${conflicto.tramo.fin}). Libre desde las ${conflicto.libreDesde}.`, 'error');
        estadoReserva.horaSeleccionada = null;
        renderizarResumenDisponibilidad();
        actualizarResumen();
        return;
      }
      const ahora = new Date();
      const hoyISO = formatearFechaISO(ahora);
      const [hh, mm] = hora.split(':').map(Number);
      if (estadoReserva.fechaSeleccionada === hoyISO && (hh * 60 + mm) <= (ahora.getHours() * 60 + ahora.getMinutes())) {
        mostrarToast('Esa hora ya pasó hoy. Elige una hora posterior.', 'error');
        estadoReserva.horaSeleccionada = null;
        renderizarResumenDisponibilidad();
        actualizarResumen();
        return;
      }
      document.querySelectorAll('.slot-btn').forEach(b => {
        b.classList.toggle('selected', b.textContent === hora && !b.disabled);
      });
      estadoReserva.horaSeleccionada = hora;
      if (conflicto && conflicto.tipo === 'cruce') {
        mostrarToast(`Aviso: tu duración (${estadoReserva.duracionSeleccionada} min) se cruza con ${conflicto.tramo.hora} – ${conflicto.tramo.fin}.`, 'warning');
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

  bookingForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    // Campo trampa invisible (honeypot): descarta bots silenciosamente
    const honeypot = document.getElementById('empresaUrl')?.value.trim();
    if (honeypot) {
      bookingForm.reset();
      mostrarToast('¡Solicitud enviada! El barbero confirmará tu turno pronto.', 'success');
      actualizarResumen();
      return;
    }

    const nombre = document.getElementById('clienteNombre').value.trim();
    const telefono = document.getElementById('clienteTelefono').value.trim();
    const email = document.getElementById('clienteEmail').value.trim();
    const notas = document.getElementById('clienteNotas').value.trim();

    if (!nombre || !telefono) {
      mostrarToast('Por favor completa tu nombre y número de teléfono.', 'error');
      return;
    }

    if (!estadoReserva.servicioSeleccionado || !estadoReserva.fechaSeleccionada || !estadoReserva.horaSeleccionada) {
      mostrarToast('Por favor selecciona el servicio, fecha y horario.', 'error');
      return;
    }

    btnSubmit.disabled = true;
    try {
      // Intentar crear la reserva evitando colisiones
      const nuevaReserva = await crearReservaAsync({
        cliente: nombre,
        telefono,
        email,
        servicioId: estadoReserva.servicioSeleccionado.id,
        fecha: estadoReserva.fechaSeleccionada,
        hora: estadoReserva.horaSeleccionada,
        duracionMinutos: estadoReserva.duracionSeleccionada,
        notas
      });

      // Notificar éxito y abrir modal
      mostrarModalConfirmacion(nuevaReserva);
      mostrarToast('¡Solicitud enviada! El barbero confirmará tu turno pronto.', 'success');

      // Limpiar formulario y refrescar slots
      bookingForm.reset();
      await renderizarSlotsHorarios();
    } catch (err) {
      mostrarToast(err.message, 'error');
      await renderizarSlotsHorarios();
    } finally {
      actualizarResumen();
    }
  });

  btnCerrarModal.addEventListener('click', () => {
    confirmacionModal.classList.remove('active');
  });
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

  ticketCodigo.textContent = reserva.codigo;
  ticketCliente.textContent = reserva.cliente;
  ticketServicio.textContent = reserva.servicioNombre;
  ticketFechaHora.textContent = `${reserva.fecha} a las ${reserva.hora} hs`;
  ticketTotal.textContent = formatearCOP(reserva.precio);

  // Enlace a WhatsApp de la Barbería con datos pre-cargados
  const mensajeWhatsApp = encodeURIComponent(
    `Hola! Acabo de solicitar un turno en ${NEGOCIO_CONFIG.nombre}:\n` +
    `📌 Código: ${reserva.codigo}\n` +
    `👤 Cliente: ${reserva.cliente}\n` +
    `✂️ Servicio: ${reserva.servicioNombre}\n` +
    `📅 Fecha: ${reserva.fecha} a las ${reserva.hora} hs\n` +
    `Quedo atento a la confirmación. ¡Gracias!`
  );
  // WhatsApp de FrankBarber
  btnWhatsApp.href = `${NEGOCIO_CONFIG.whatsappUrl}?text=${mensajeWhatsApp}`;

  // Generador de archivo .ics para Google Calendar y Apple Calendar
  btnCalendar.onclick = () => generarArchivoICS(reserva);

  confirmacionModal.classList.add('active');
}

/**
 * Genera y descarga un archivo .ics estándar para añadir al calendario del cliente
 */
function generarArchivoICS(reserva) {
  const [anio, mes, dia] = reserva.fecha.split('-').map(Number);
  const [hora, min] = reserva.hora.split(':').map(Number);

  const inicio = new Date(anio, mes - 1, dia, hora, min);
  const fin = new Date(inicio.getTime() + (reserva.duracionMinutos || 30) * 60000);

  const formatoICS = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${NEGOCIO_CONFIG.nombre}//Turnos Web//ES`,
    'BEGIN:VEVENT',
    `UID:${reserva.id}@barberia.local`,
    `DTSTAMP:${formatoICS(new Date())}`,
    `DTSTART:${formatoICS(inicio)}`,
    `DTEND:${formatoICS(fin)}`,
    `SUMMARY:${NEGOCIO_CONFIG.nombre}: ${reserva.servicioNombre}`,
    `DESCRIPTION:Reserva código ${reserva.codigo} para ${reserva.cliente}.\\nNotas: ${reserva.notas || 'Ninguna'}`,
    `LOCATION:${NEGOCIO_CONFIG.direccion || NEGOCIO_CONFIG.ubicacion} (${NEGOCIO_CONFIG.mapsUrl})`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Turno-FrankBarber-${reserva.codigo}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  mostrarToast('Archivo de calendario (.ics) descargado.', 'success');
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
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(err => {
      console.log('ServiceWorker no disponible en este contexto:', err);
    });
  }
}
