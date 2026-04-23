const prisma = require('../config/prisma');

const ESTADOS_FORMULARIO = {
  EN_PROCESO: 'EN_PROCESO',
  GUARDADO: 'GUARDADO',
  FINALIZADO: 'FINALIZADO',
};

const UUID_V4_COMPATIBLE_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[089ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizarEstadoFormulario(estado) {
  return estado || ESTADOS_FORMULARIO.EN_PROCESO;
}

function assertEntrevistaIdValido(id) {
  const normalizedId = String(id ?? '').trim();

  if (!UUID_V4_COMPATIBLE_REGEX.test(normalizedId)) {
    throw new Error('ID de entrevista invalido.');
  }

  return normalizedId;
}

function buildWorkflowState(entrevista) {
  const estado = normalizarEstadoFormulario(entrevista?.estado_formulario);
  const puedeEditar = estado !== ESTADOS_FORMULARIO.FINALIZADO;
  const soloLecturaPorEstado = !puedeEditar;
  const puedeFinalizar = estado === ESTADOS_FORMULARIO.GUARDADO;
  const estaGuardada = estado === ESTADOS_FORMULARIO.GUARDADO;
  const estaFinalizada = estado === ESTADOS_FORMULARIO.FINALIZADO;

  return {
    estado_formulario: estado,
    puede_editar: puedeEditar,
    solo_lectura_por_estado: soloLecturaPorEstado,
    puede_finalizar: puedeFinalizar,
    esta_guardada: estaGuardada,
    esta_finalizada: estaFinalizada,
    isEditable: puedeEditar,
    isReadOnlyByStatus: soloLecturaPorEstado,
    blockedByWorkflow: soloLecturaPorEstado,
    workflow: {
      estado,
      puede_editar: puedeEditar,
      solo_lectura: soloLecturaPorEstado,
      puede_finalizar: puedeFinalizar,
      esta_guardada: estaGuardada,
      esta_finalizada: estaFinalizada,
    },
  };
}

function buildModeState(entrevista, requestedMode = 'ver') {
  const workflowState = buildWorkflowState(entrevista);
  const normalizedRequestedMode = requestedMode === 'edit'
    ? 'editar'
    : requestedMode === 'view'
      ? 'ver'
      : requestedMode;
  const requestedEditMode = normalizedRequestedMode === 'editar';
  const readOnlyByWorkflow = workflowState.workflow.solo_lectura;
  const effectiveEditMode = requestedEditMode && !readOnlyByWorkflow;
  const readOnlyByMode = !effectiveEditMode;

  return {
    ...workflowState,
    modo: effectiveEditMode ? 'editar' : 'ver',
    mode: effectiveEditMode ? 'editar' : 'ver',
    modo_solicitado: normalizedRequestedMode,
    requested_mode: normalizedRequestedMode,
    es_edicion: effectiveEditMode,
    es_visualizacion: !effectiveEditMode,
    solo_lectura: readOnlyByMode,
    readOnly: readOnlyByMode,
    isReadOnly: readOnlyByMode,
    isEditMode: effectiveEditMode,
    isViewMode: !effectiveEditMode,
    ui: {
      modo: effectiveEditMode ? 'editar' : 'ver',
      solo_lectura: readOnlyByMode,
      es_edicion: effectiveEditMode,
      es_visualizacion: !effectiveEditMode,
    },
  };
}

function buildUiMeta(modeState) {
  const isEditMode = Boolean(modeState?.es_edicion);
  const isViewMode = !isEditMode;
  const isSaved = Boolean(modeState?.esta_guardada);
  const canFinalize = Boolean(modeState?.puede_finalizar);
  const finalActionLabel = canFinalize ? 'Finalizar' : 'Guardar';
  const primaryVisible = true;
  const finalVisible = true;
  const showPrimaryAction = true;
  const showFinalAction = true;

  return {
    banner: {
      visible: isSaved,
      type: isSaved ? 'success' : 'neutral',
      message: isSaved ? 'Los datos se han guardado. Revisa la informacion antes de finalizar.' : '',
    },
    actions: {
      primary_label: 'Ver',
      final_step_label: finalActionLabel,
      primary_visible: primaryVisible,
      final_visible: finalVisible,
    },
    labels: {
      mode_badge: '',
      final_step_submit: finalActionLabel,
    },
    flags: {
      is_edit_mode: isEditMode,
      is_view_mode: isViewMode,
      read_only: Boolean(modeState?.solo_lectura),
      locked_by_status: Boolean(modeState?.solo_lectura_por_estado),
      can_edit: Boolean(modeState?.puede_editar),
      can_finalize: canFinalize,
      is_saved: isSaved,
      show_primary_action: showPrimaryAction,
      show_final_action: showFinalAction,
    },
    primary_label: 'Ver',
    final_step_label: finalActionLabel,
    final_step_submit: finalActionLabel,
    primary_visible: primaryVisible,
    final_visible: finalVisible,
    show_primary_action: showPrimaryAction,
    show_final_action: showFinalAction,
    can_finalize: canFinalize,
    is_saved: isSaved,
    is_edit_mode: isEditMode,
    is_view_mode: isViewMode,
    read_only: Boolean(modeState?.solo_lectura),
  };
}

async function buildSavedSuccessResponse(entrevistaId, options = {}) {
  const data = await exports.getById(entrevistaId, 'ver');
  const defaultMessage = 'Los datos se han guardado. Revisa la informacion antes de finalizar.';
  const message = options.message || defaultMessage;

  return {
    ...data,
    ok: true,
    success: true,
    saved: true,
    guardado_exitoso: true,
    auto_guardado_previo: Boolean(options.autoGuardadoPrevio),
    message,
    mensaje: message,
    notification: {
      type: 'success',
      message,
      visible: true,
    },
    toast: {
      type: 'success',
      message,
      visible: true,
    },
    banner: {
      type: 'success',
      message,
      visible: true,
    },
  };
}

function isPrismaUniqueConstraintError(error) {
  return error?.code === 'P2002';
}

function normalizePrismaTargets(error) {
  const target = error?.meta?.target;

  if (Array.isArray(target)) {
    return target;
  }

  if (typeof target === 'string' && target.trim()) {
    return [target];
  }

  return [];
}

function isUniqueConstraintOnField(error, fieldName) {
  return isPrismaUniqueConstraintError(error) && normalizePrismaTargets(error).includes(fieldName);
}

async function realinearSecuenciaCatEntrevistador() {
  await prisma.$executeRawUnsafe(`
    SELECT setval(
      pg_get_serial_sequence('"cat_entrevistador"', 'id'),
      COALESCE((SELECT MAX(id) FROM "cat_entrevistador"), 1),
      true
    )
  `);
}

async function getEntrevistaEstadoOrThrow(entrevistaId) {
  const entrevista = await prisma.entrevista.findUnique({
    where: { id: entrevistaId },
    select: {
      id: true,
      estudiante_id: true,
      vinculacion_id: true,
      estado_formulario: true,
    },
  });

  if (!entrevista) {
    throw new Error('Entrevista no encontrada.');
  }

  return entrevista;
}

async function assertEntrevistaEditable(entrevistaId) {
  const entrevista = await getEntrevistaEstadoOrThrow(entrevistaId);
  const estado = normalizarEstadoFormulario(entrevista.estado_formulario);

  if (estado === ESTADOS_FORMULARIO.FINALIZADO) {
    throw new Error('La entrevista no se puede editar porque ya fue finalizada.');
  }

  return entrevista;
}

async function hasPersistedStep4Data(entrevistaId) {
  const step4 = await prisma.entrevista_respuesta_extra.findUnique({
    where: { entrevista_id: entrevistaId },
    select: { entrevista_id: true },
  });

  return Boolean(step4);
}

function firstNonEmpty(...values) {
  for (const value of values) {
    if (value == null) continue;

    const normalized = String(value).trim();
    if (normalized) {
      return normalized;
    }
  }

  return '';
}

function joinNonEmpty(values, separator = ' ') {
  return values
    .map((value) => (value == null ? '' : String(value).trim()))
    .filter(Boolean)
    .join(separator);
}

function normalizeTextForComparison(value) {
  return firstNonEmpty(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function requireNonEmptyValue(value, fieldLabel) {
  const normalized = firstNonEmpty(value);

  if (!normalized) {
    throw new Error(`${fieldLabel} es obligatoria.`);
  }

  return normalized;
}

function parseRequiredPositiveInteger(value, fieldLabel) {
  const normalized = requireNonEmptyValue(value, fieldLabel);
  const parsed = Number(normalized);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${fieldLabel} debe ser un numero entero valido.`);
  }

  return parsed;
}

function isYesValue(value) {
  const normalized = normalizeTextForComparison(value);
  return normalized === 'si' || normalized === 'true' || normalized === '1';
}

async function resolverCatalogoFlexible(model, rawValue, options = {}) {
  const { entityName = 'Catalogo', fields = ['codigo', 'nombre'] } = options;
  const normalizedValue = firstNonEmpty(rawValue);

  if (!normalizedValue) {
    return null;
  }

  const directClauses = fields.map((field) => ({
    [field]: {
      equals: normalizedValue,
      mode: 'insensitive',
    },
  }));

  let row = await model.findFirst({
    where: {
      OR: directClauses,
    },
  });

  if (row) {
    return row;
  }

  const searchKey = normalizeTextForComparison(normalizedValue);
  const candidates = await model.findMany();

  row = candidates.find((candidate) => (
    fields.some((field) => normalizeTextForComparison(candidate?.[field]) === searchKey)
  ));

  if (!row) {
    throw new Error(`${entityName} no encontrado: ${rawValue}`);
  }

  return row;
}

// ══════════════════════════════════════════════════════════════════════════════
// FUNCIONES AUXILIARES (RESOLVERS) - Aseguran que retornen INT o NULL
// ══════════════════════════════════════════════════════════════════════════════
async function resolverSexoId(codigo) {
  const row = await resolverCatalogoFlexible(prisma.cat_sexo, codigo, {
    entityName: 'Sexo',
    fields: ['codigo', 'nombre'],
  });
  if (!row) throw new Error(`Sexo no encontrado: ${codigo}`);
  return row.id;
}

async function resolverEstadoCivilId(nombre) {
  const row = await resolverCatalogoFlexible(prisma.cat_estado_civil, nombre, {
    entityName: 'Estado civil',
    fields: ['nombre', 'codigo'],
  });
  if (!row) throw new Error(`Estado civil no encontrado: ${nombre}`);
  return row.id;
}

async function resolverVinculacionId(codigo) {
  if (!codigo) return null;
  const row = await resolverCatalogoFlexible(prisma.cat_vinculacion_institucional, codigo, {
    entityName: 'Vinculacion',
    fields: ['codigo', 'nombre'],
  });
  if (!row) throw new Error(`Vinculación no encontrada: ${codigo}`);
  return row.id;
}

async function resolverEntrevistadorId(nombre) {
  if (!nombre) return null;
  const row = await resolverCatalogoFlexible(prisma.cat_entrevistador, nombre, {
    entityName: 'Entrevistador',
    fields: ['nombre', 'codigo'],
  });
  if (!row) throw new Error(`Entrevistador no encontrado: ${nombre}`);
  return row.id;
}

async function resolverEntrevistadorIdDesdeUsuario(user) {
  const nombre = user?.full_name?.trim() || user?.username?.trim() || '';
  const codigo = user?.username?.trim() || null;

  if (!nombre) {
    throw new Error('No se pudo determinar el entrevistador desde el usuario autenticado.');
  }

  const filtros = [{ nombre }];
  if (codigo) {
    filtros.push({ codigo });
  }

  const row = await prisma.cat_entrevistador.findFirst({
    where: {
      OR: filtros,
    },
  });

  if (row) {
    return row.id;
  }

  try {
    const nuevoEntrevistador = await prisma.cat_entrevistador.create({
      data: {
        nombre,
        codigo,
        activo: true,
      },
    });

    return nuevoEntrevistador.id;
  } catch (error) {
    if (isUniqueConstraintOnField(error, 'id')) {
      await realinearSecuenciaCatEntrevistador();

      const nuevoEntrevistador = await prisma.cat_entrevistador.create({
        data: {
          nombre,
          codigo,
          activo: true,
        },
      });

      return nuevoEntrevistador.id;
    }

    if (
      isPrismaUniqueConstraintError(error) &&
      (normalizePrismaTargets(error).includes('nombre') || normalizePrismaTargets(error).includes('codigo'))
    ) {
      const existente = await prisma.cat_entrevistador.findFirst({
        where: {
          OR: codigo ? [{ nombre }, { codigo }] : [{ nombre }],
        },
      });

      if (existente) {
        return existente.id;
      }
    }

    throw error;
  }
}

async function resolverParentescoId(codigo) {
  if (!codigo) return null;
  const row = await resolverCatalogoFlexible(prisma.cat_parentesco, codigo, {
    entityName: 'Parentesco',
    fields: ['codigo', 'nombre'],
  });
  if (!row) throw new Error(`Parentesco no encontrado: ${codigo}`);
  return row.id;
}

async function resolverNivelAcademicoId(codigo) {
  if (!codigo) return null;
  const row = await resolverCatalogoFlexible(prisma.cat_nivel_academico, codigo, {
    entityName: 'Nivel academico',
    fields: ['codigo', 'nombre'],
  });
  if (!row) throw new Error(`Nivel académico no encontrado: ${codigo}`);
  return row.id;
}

async function resolverEstadoEstudioId(codigo) {
  if (!codigo) return null;
  const row = await resolverCatalogoFlexible(prisma.cat_estado_estudio, codigo, {
    entityName: 'Estado de estudio',
    fields: ['codigo', 'nombre'],
  });
  if (!row) throw new Error(`Estado de estudio no encontrado: ${codigo}`);
  return row.id;
}

async function resolverTallerId(codigo) {
  if (!codigo) return null;
  const row = await resolverCatalogoFlexible(prisma.cat_taller, codigo, {
    entityName: 'Taller',
    fields: ['codigo', 'nombre'],
  });
  if (!row) throw new Error(`Taller no encontrado: ${codigo}`);
  return row.id;
}

async function resolverPaisId(nombre) {
  if (!nombre || nombre === 'Otro') return null;
  const row = await resolverCatalogoFlexible(prisma.cat_pais, nombre, {
    entityName: 'Pais',
    fields: ['nombre'],
  });
  if (!row) throw new Error(`País no encontrado: ${nombre}`);
  return row.id;
}

async function resolverDuenoTelefonoId(nombre) {
  if (!nombre) return null;
  const row = await resolverCatalogoFlexible(prisma.cat_dueno_telefono, nombre, {
    entityName: 'Dueno del telefono',
    fields: ['nombre', 'codigo'],
  });
  return row ? row.id : null;
}

function formatDateForInput(dateValue) {
  if (!dateValue) return '';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDateOnly(value) {
  if (!value) return null;

  if (value instanceof Date) {
    return value;
  }

  const normalized = String(value).trim();
  const match = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (match) {
    const [, year, month, day] = match;
    return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), 12, 0, 0));
  }

  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Fecha invalida: ${value}`);
  }

  return parsed;
}

function formatDateForDisplay(dateValue) {
  if (!dateValue) return null;
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return null;

  return new Intl.DateTimeFormat('es-DO', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function buildActionUrls(entrevistaId) {
  return {
    verUrl: `/entrevistas/${entrevistaId}`,
    editarUrl: `/entrevistas/${entrevistaId}/editar`,
    salirUrl: '/entrevistas',
    nuevaEntrevistaUrl: '/entrevistas/nueva',
    nuevaUrl: '/entrevistas/nueva',
    acciones: {
      ver: `/entrevistas/${entrevistaId}`,
      editar: `/entrevistas/${entrevistaId}/editar`,
      salir: '/entrevistas',
      nueva: '/entrevistas/nueva',
      crear_nueva: '/entrevistas/nueva',
    },
  };
}

function formatDecimal(value) {
  return value == null ? '' : String(value);
}

function booleanToSiNo(value) {
  return value == null ? '' : (value ? 'Si' : 'No');
}

function buildBooleanAliases(value, yesKey) {
  const label = booleanToSiNo(value);

  return {
    [yesKey]: label,
    [`${yesKey}_label`]: label,
    [`${yesKey}_bool`]: value == null ? null : Boolean(value),
  };
}

function buildEmptyStep4Data() {
  return {
    condicion_salud: '',
    condicion_salud_label: '',
    condicion_salud_bool: null,
    condicion_salud_detalle: '',
    medicamento: '',
    medicamento_detalle: '',
    supervisor_extraescolar: '',
    supervisor_otro_especifico: '',
    padres_fuera: '',
    padres_fuera_label: '',
    padres_fuera_bool: null,
    padres_fuera_detalle: '',
    observaciones_padres_fuera: '',
    tipo_casa: '',
    tipo_casa_otro: '',
    estado_padres: '',
    convive_padres: '',
    figuras_familiares: '',
    hermanos_exalumnos_si_no: '',
    hermanos_exalumnos_si_no_label: '',
    hermanos_exalumnos_si_no_bool: null,
    valoracion_familia: '',
    pais_madre: '',
    pais_madre_otro: '',
    pais_padre: '',
    pais_padre_otro: '',
    observaciones_internas: '',
    hermanos: [],
  };
}

function clearStep4InResponse(response) {
  if (!response || typeof response !== 'object') {
    return response;
  }

  const emptyStep4 = buildEmptyStep4Data();
  const sourceStep4 = response.step4 || response.pagina4 || response.paso4 || response.page4 || {};
  const clearedStep4 = {
    ...sourceStep4,
    ...emptyStep4,
    values: emptyStep4,
    formData: emptyStep4,
    extra: emptyStep4,
    respuestaExtra: emptyStep4,
    hermanos: [],
    entrevista_hermano_exalumno: [],
  };

  return {
    ...response,
    ...emptyStep4,
    hermanos: [],
    entrevista_hermano_exalumno: [],
    entrevista_respuesta_extra: emptyStep4,
    formData: {
      ...(response.formData || {}),
      ...emptyStep4,
      hermanos: [],
    },
    step4: clearedStep4,
    pagina4: clearedStep4,
    paso4: clearedStep4,
    page4: clearedStep4,
    step4Data: emptyStep4,
    pagina4Data: emptyStep4,
    paso4Data: emptyStep4,
    page4Data: emptyStep4,
    reset_form: true,
    clear_form: true,
    should_reset_form: true,
  };
}

function extractTutorData(referentes, rol) {
  return referentes.find((item) => item.rol === rol) || null;
}

function parseTipoParentesco(tipoParentesco) {
  if (!tipoParentesco) {
    return { tipo: '', otro_especifico: '' };
  }

  const separatorIndex = tipoParentesco.indexOf(':');
  if (separatorIndex === -1) {
    return { tipo: tipoParentesco, otro_especifico: '' };
  }

  return {
    tipo: tipoParentesco.slice(0, separatorIndex).trim(),
    otro_especifico: tipoParentesco.slice(separatorIndex + 1).trim(),
  };
}

function mapEntrevistaToFormData(data) {
  const referentes = data.entrevista_nivel_academico_referente || [];
  const madre = extractTutorData(referentes, 'madre');
  const padre = extractTutorData(referentes, 'padre');
  const tutor = extractTutorData(referentes, 'tutor');
  const principal = data.entrevista_respuesta_principal || {};
  const extra = data.entrevista_respuesta_extra || {};
  const nombreEstudiante = joinNonEmpty([
    data.estudiante?.nombres,
    data.estudiante?.apellidos,
  ]);
  const sexoCodigo = data.estudiante?.cat_sexo?.codigo || '';
  const sexoNombre = data.estudiante?.cat_sexo?.nombre || '';
  const vinculacionCodigo = data.cat_vinculacion_institucional?.codigo || '';
  const vinculacionNombre = data.cat_vinculacion_institucional?.nombre || '';
  const nivelMadreCodigo = madre?.cat_nivel_academico?.codigo || '';
  const nivelMadreNombre = madre?.cat_nivel_academico?.nombre || '';
  const estadoMadreCodigo = madre?.cat_estado_estudio?.codigo || '';
  const estadoMadreNombre = madre?.cat_estado_estudio?.nombre || '';
  const nivelPadreCodigo = padre?.cat_nivel_academico?.codigo || '';
  const nivelPadreNombre = padre?.cat_nivel_academico?.nombre || '';
  const estadoPadreCodigo = padre?.cat_estado_estudio?.codigo || '';
  const estadoPadreNombre = padre?.cat_estado_estudio?.nombre || '';
  const nivelTutorCodigo = tutor?.cat_nivel_academico?.codigo || '';
  const nivelTutorNombre = tutor?.cat_nivel_academico?.nombre || '';
  const estadoTutorCodigo = tutor?.cat_estado_estudio?.codigo || '';
  const estadoTutorNombre = tutor?.cat_estado_estudio?.nombre || '';
  const otraInstitucionDetalle = principal.dificultades_otra_institucion || '';

  const entrevistados = (data.entrevista_participante || []).map((item) => ({
    nombre: item.nombre || '',
    parentesco: item.cat_parentesco?.codigo || '',
    parentesco_codigo: item.cat_parentesco?.codigo || '',
    parentesco_label: item.cat_parentesco?.nombre || item.cat_parentesco?.codigo || '',
    parentesco_nombre: item.cat_parentesco?.nombre || '',
    parentesco_otro: item.parentesco_otro || '',
  }));
  const entrevistadosTexto = joinNonEmpty(entrevistados.map((item) => item.nombre), ' / ');

  const telefonos = (data.entrevista_telefono || []).map((item) => ({
    numero: item.numero || '',
    dueno: item.cat_dueno_telefono?.nombre || '',
    dueno_codigo: item.cat_dueno_telefono?.codigo || '',
    dueno_label: item.cat_dueno_telefono?.nombre || item.cat_dueno_telefono?.codigo || '',
  }));

  const hermanos = (data.entrevista_hermano_exalumno || []).map((item) => {
    const parentesco = parseTipoParentesco(item.tipo_parentesco);

    return {
      nombre: item.nombre || '',
      taller: item.cat_taller?.codigo || '',
      taller_codigo: item.cat_taller?.codigo || '',
      taller_label: item.cat_taller?.nombre || item.cat_taller?.codigo || '',
      taller_nombre: item.cat_taller?.nombre || '',
      anio: item.anio_graduacion == null ? '' : String(item.anio_graduacion),
      tipo: parentesco.tipo,
      otro_especifico: parentesco.otro_especifico,
    };
  });

  const step1 = {
    id: data.id,
    entrevistaId: data.id,
    fecha: formatDateForInput(data.fecha_entrevista),
    formulario: data.formulario || '',
    seccion: data.seccion || '',
    nombres: data.estudiante?.nombres || '',
    apellidos: data.estudiante?.apellidos || '',
    nombre_estudiante: nombreEstudiante,
    estudiante_nombre_completo: nombreEstudiante,
    nombre_completo_estudiante: nombreEstudiante,
    entrevistado: entrevistadosTexto || nombreEstudiante,
    entrevistados_texto: entrevistadosTexto || nombreEstudiante,
    sexo: sexoCodigo,
    sexo_codigo: sexoCodigo,
    sexo_label: sexoNombre || sexoCodigo,
    sexo_nombre: sexoNombre,
    edad: data.estudiante?.edad == null ? '' : String(data.estudiante.edad),
    vinculacion: vinculacionCodigo,
    vinculacion_codigo: vinculacionCodigo,
    vinculacion_label: vinculacionNombre || vinculacionCodigo,
    vinculacion_nombre: vinculacionNombre,
    especificar_vinculacion: data.especificar_vinculacion || '',
    entrevistados,
    nivel_madre: nivelMadreCodigo,
    nivel_madre_codigo: nivelMadreCodigo,
    nivel_madre_label: nivelMadreNombre || nivelMadreCodigo,
    nivel_madre_nombre: nivelMadreNombre,
    duracion_madre: estadoMadreCodigo,
    duracion_madre_codigo: estadoMadreCodigo,
    duracion_madre_label: estadoMadreNombre || estadoMadreCodigo,
    duracion_madre_nombre: estadoMadreNombre,
    tipo_madre: madre?.tipo_especifico || '',
    nivel_padre: nivelPadreCodigo,
    nivel_padre_codigo: nivelPadreCodigo,
    nivel_padre_label: nivelPadreNombre || nivelPadreCodigo,
    nivel_padre_nombre: nivelPadreNombre,
    duracion_padre: estadoPadreCodigo,
    duracion_padre_codigo: estadoPadreCodigo,
    duracion_padre_label: estadoPadreNombre || estadoPadreCodigo,
    duracion_padre_nombre: estadoPadreNombre,
    tipo_padre: padre?.tipo_especifico || '',
    nivel_tutor: nivelTutorCodigo,
    nivel_tutor_codigo: nivelTutorCodigo,
    nivel_tutor_label: nivelTutorNombre || nivelTutorCodigo,
    nivel_tutor_nombre: nivelTutorNombre,
    duracion_tutor: estadoTutorCodigo,
    duracion_tutor_codigo: estadoTutorCodigo,
    duracion_tutor_label: estadoTutorNombre || estadoTutorCodigo,
    duracion_tutor_nombre: estadoTutorNombre,
    tipo_tutor: tutor?.tipo_especifico || '',
  };

  const repitencia = principal.repitencia_sobreedad || '';
  const step2 = {
    estado_civil: data.cat_estado_civil?.nombre || '',
    conducta: principal.conducta || '',
    inconvenientes: principal.inconvenientes || '',
    ...buildBooleanAliases(principal.ayuda_psicologica, 'ayuda_psic'),
    ayuda_psic_detalle: principal.ayuda_psicologica_detalle || '',
    ayuda_psicologica: principal.ayuda_psicologica,
    ayuda_psicologica_label: booleanToSiNo(principal.ayuda_psicologica),
    ayuda_psicologica_detalle: principal.ayuda_psicologica_detalle || '',
    zona_vivienda: principal.zona_vivienda || '',
    habitos: principal.habitos || '',
    actividades_familia: principal.actividades_familia || '',
    tiempo_juntos: principal.tiempo_juntos || '',
    expectativas_centro: principal.expectativas_centro || '',
    ...buildBooleanAliases(principal.agresion_ocurrida, 'agresion_ocurrida'),
    agresiones: principal.agresiones || '',
    convivencia: principal.convivencia || '',
    motivos: principal.motivos_institucion || '',
    motivos_institucion: principal.motivos_institucion || '',
    ...buildBooleanAliases(principal.otra_institucion, 'otra_institucion'),
    otra_institucion_label: booleanToSiNo(principal.otra_institucion),
    otra_institucion_salesiana: booleanToSiNo(principal.otra_institucion),
    otra_institucion_salesiana_label: booleanToSiNo(principal.otra_institucion),
    otra_institucion_salesiana_bool: principal.otra_institucion == null ? null : Boolean(principal.otra_institucion),
    dificultades: otraInstitucionDetalle,
    dificultades_otra_institucion: otraInstitucionDetalle,
    institucion_salesiana: otraInstitucionDetalle,
    institucion_salesiana_especificar: otraInstitucionDetalle,
    institucion_salesiana_detalle: otraInstitucionDetalle,
    pregunta_12_texto: '¿El estudiante viene de otra institucion salesiana?',
    pregunta_12_detalle_texto: 'Especificar institucion salesiana',
    estudiante_descr: principal.descripcion_estudiante || '',
    descripcion_estudiante: principal.descripcion_estudiante || '',
    repetido_curso: repitencia ? 'Si' : 'No',
    repetido: repitencia,
    repitencia_sobreedad: repitencia,
    ...buildBooleanAliases(principal.alfabetizacion, 'alfabetizacion'),
    alfabetizacion_label: booleanToSiNo(principal.alfabetizacion),
    alfabetizacion_detalle: principal.alfabetizacion_detalle || '',
    motivacion_estudiante: principal.motivacion_estudiante || '',
    motivacion: principal.motivacion_estudiante || '',
  };

  const step3 = {
    entrevistador: data.cat_entrevistador?.nombre || '',
    ingreso_real: formatDecimal(data.ingreso_real),
    aporte_mensual: formatDecimal(data.aporte_mensual),
    observaciones: data.observaciones || '',
    telefonos,
  };

  const paisMadreNombre = extra.cat_pais_entrevista_respuesta_extra_pais_madre_idTocat_pais?.nombre || '';
  const paisPadreNombre = extra.cat_pais_entrevista_respuesta_extra_pais_padre_idTocat_pais?.nombre || '';
  const paisMadre = extra.pais_madre_otro ? 'Otro' : paisMadreNombre;
  const paisPadre = extra.pais_padre_otro ? 'Otro' : paisPadreNombre;

  const step4 = {
    ...buildEmptyStep4Data(),
    ...buildBooleanAliases(extra.condicion_salud, 'condicion_salud'),
    condicion_salud_label: booleanToSiNo(extra.condicion_salud),
    condicion_salud_detalle: extra.condicion_salud_detalle || '',
    medicamento: extra.medicamento || '',
    medicamento_detalle: extra.medicamento_detalle || '',
    supervisor_extraescolar: extra.supervisor_extraescolar || '',
    supervisor_otro_especifico: extra.supervisor_otro_especifico || '',
    ...buildBooleanAliases(extra.padres_fuera, 'padres_fuera'),
    padres_fuera_label: booleanToSiNo(extra.padres_fuera),
    padres_fuera_detalle: extra.padres_fuera_detalle || '',
    observaciones_padres_fuera: extra.observaciones_padres_fuera || '',
    tipo_casa: extra.tipo_casa || '',
    tipo_casa_otro: extra.tipo_casa_otro || '',
    estado_padres: extra.estado_padres || '',
    convive_padres: extra.convive_padres || '',
    figuras_familiares: extra.figuras_familiares || '',
    ...buildBooleanAliases(extra.hermanos_exalumnos_si_no, 'hermanos_exalumnos_si_no'),
    hermanos_exalumnos_si_no_label: booleanToSiNo(extra.hermanos_exalumnos_si_no),
    valoracion_familia: extra.valoracion_familia == null ? '' : String(extra.valoracion_familia),
    pais_madre: paisMadre,
    pais_madre_otro: extra.pais_madre_otro || '',
    pais_padre: paisPadre,
    pais_padre_otro: extra.pais_padre_otro || '',
    observaciones_internas: extra.observaciones_internas || '',
    hermanos,
  };

  return {
    ...step1,
    ...step2,
    ...step3,
    ...step4,
    ...buildWorkflowState(data),
    step1,
    step2,
    step3,
    step4,
    step1Data: step1,
    step2Data: step2,
    step3Data: step3,
    step4Data: step4,
    paso1: step1,
    paso2: step2,
    paso3: step3,
    paso4: step4,
    paso1Data: step1,
    paso2Data: step2,
    paso3Data: step3,
    paso4Data: step4,
    pagina1: step1,
    pagina2: step2,
    pagina3: step3,
    pagina4: step4,
    formData: {
      ...step1,
      ...step2,
      ...step3,
      ...step4,
    },
  };
}

function buildEditableRelations(entrevista, mappedData) {
  const referentesEditables = (entrevista.entrevista_nivel_academico_referente || []).map((item) => {
    const rol = item.rol || '';
    const rolNormalizado = rol.toLowerCase();
    const sufijo = rolNormalizado ? `_${rolNormalizado}` : '';

    return {
      ...item,
      nivel_academico: mappedData.step1[`nivel${sufijo}`] || '',
      estado_estudio: mappedData.step1[`duracion${sufijo}`] || '',
      tipo_especifico_form: mappedData.step1[`tipo${sufijo}`] || '',
    };
  });

  return {
    estudiante: {
      ...(entrevista.estudiante || {}),
      sexo: mappedData.step1.sexo || '',
    },
    entrevista: {
      ...entrevista,
      estado_civil: mappedData.step2.estado_civil || '',
      vinculacion: mappedData.step1.vinculacion || '',
      especificar_vinculacion: mappedData.step1.especificar_vinculacion || '',
      entrevistador: mappedData.step3.entrevistador || '',
    },
    entrevista_participante: (entrevista.entrevista_participante || []).map((item, index) => ({
      ...item,
      parentesco: mappedData.step1.entrevistados[index]?.parentesco || '',
      parentesco_otro: mappedData.step1.entrevistados[index]?.parentesco_otro || '',
    })),
    entrevista_telefono: (entrevista.entrevista_telefono || []).map((item, index) => ({
      ...item,
      dueno: mappedData.step3.telefonos[index]?.dueno || '',
    })),
    entrevista_hermano_exalumno: (entrevista.entrevista_hermano_exalumno || []).map((item, index) => ({
      ...item,
      taller: mappedData.step4.hermanos[index]?.taller || '',
      tipo: mappedData.step4.hermanos[index]?.tipo || '',
      otro_especifico: mappedData.step4.hermanos[index]?.otro_especifico || '',
    })),
    entrevista_nivel_academico_referente: referentesEditables,
  };
}

function buildEditResponsePayload(entrevista, mappedData, editableRelations, modeState) {
  const workflowState = buildWorkflowState(entrevista);
  const uiMeta = buildUiMeta(modeState);
  const pagina1 = {
    ...mappedData.step1,
    ...modeState,
    ui: uiMeta,
    values: mappedData.step1,
    formData: mappedData.step1,
    estudiante: editableRelations.estudiante,
    participantes: mappedData.step1.entrevistados,
    entrevistados: mappedData.step1.entrevistados,
    entrevista_participante: editableRelations.entrevista_participante,
    entrevista_nivel_academico_referente: editableRelations.entrevista_nivel_academico_referente,
  };

  const pagina2 = {
    ...mappedData.step2,
    ...modeState,
    ui: uiMeta,
    values: mappedData.step2,
    formData: mappedData.step2,
    principal: mappedData.step2,
    respuestaPrincipal: mappedData.step2,
    entrevista_respuesta_principal: {
      ...(entrevista.entrevista_respuesta_principal || {}),
      ...mappedData.step2,
      conducta: mappedData.step2.conducta,
      inconvenientes: mappedData.step2.inconvenientes,
      ayuda_psicologica_detalle: mappedData.step2.ayuda_psicologica_detalle,
      zona_vivienda: mappedData.step2.zona_vivienda,
      habitos: mappedData.step2.habitos,
      actividades_familia: mappedData.step2.actividades_familia,
      tiempo_juntos: mappedData.step2.tiempo_juntos,
      expectativas_centro: mappedData.step2.expectativas_centro,
      agresiones: mappedData.step2.agresiones,
      convivencia: mappedData.step2.convivencia,
      motivos_institucion: mappedData.step2.motivos_institucion,
      dificultades_otra_institucion: mappedData.step2.dificultades_otra_institucion,
      descripcion_estudiante: mappedData.step2.descripcion_estudiante,
      repitencia_sobreedad: mappedData.step2.repitencia_sobreedad,
      alfabetizacion_detalle: mappedData.step2.alfabetizacion_detalle,
      motivacion_estudiante: mappedData.step2.motivacion_estudiante,
      ayuda_psicologica_label: mappedData.step2.ayuda_psicologica_label,
      agresion_ocurrida_label: mappedData.step2.agresion_ocurrida_label,
      otra_institucion_label: mappedData.step2.otra_institucion_label,
      alfabetizacion_label: mappedData.step2.alfabetizacion_label,
    },
  };

  const pagina3 = {
    ...mappedData.step3,
    ...modeState,
    ui: uiMeta,
    values: mappedData.step3,
    formData: mappedData.step3,
    telefonos: mappedData.step3.telefonos,
    entrevista_telefono: editableRelations.entrevista_telefono,
    entrevista_respuesta_principal: {
      ...(entrevista.entrevista_respuesta_principal || {}),
      telefonos: mappedData.step3.telefonos,
      entrevistador_label: mappedData.step3.entrevistador,
    },
  };

  const pagina4 = {
    ...mappedData.step4,
    ...modeState,
    ui: {
      ...uiMeta,
      actions: {
        ...uiMeta.actions,
        primary_label: undefined,
        final_step_label: uiMeta.actions.final_step_label,
        primary_visible: false,
        final_visible: true,
      },
      labels: {
        ...uiMeta.labels,
        final_step_submit: uiMeta.labels.final_step_submit,
      },
      flags: {
        ...uiMeta.flags,
        show_primary_action: false,
        show_final_action: true,
      },
      primary_label: undefined,
      final_step_label: uiMeta.actions.final_step_label,
      final_step_submit: uiMeta.labels.final_step_submit,
      primary_visible: false,
      final_visible: true,
      show_primary_action: false,
      show_final_action: true,
    },
    values: mappedData.step4,
    formData: mappedData.step4,
    extra: mappedData.step4,
    respuestaExtra: mappedData.step4,
    hermanos: mappedData.step4.hermanos,
    entrevista_hermano_exalumno: editableRelations.entrevista_hermano_exalumno,
    entrevista_respuesta_extra: {
      ...(entrevista.entrevista_respuesta_extra || {}),
      ...mappedData.step4,
      hermanos: mappedData.step4.hermanos,
      condicion_salud_detalle: mappedData.step4.condicion_salud_detalle,
      medicamento: mappedData.step4.medicamento,
      medicamento_detalle: mappedData.step4.medicamento_detalle,
      supervisor_extraescolar: mappedData.step4.supervisor_extraescolar,
      supervisor_otro_especifico: mappedData.step4.supervisor_otro_especifico,
      padres_fuera_detalle: mappedData.step4.padres_fuera_detalle,
      observaciones_padres_fuera: mappedData.step4.observaciones_padres_fuera,
      tipo_casa: mappedData.step4.tipo_casa,
      tipo_casa_otro: mappedData.step4.tipo_casa_otro,
      estado_padres: mappedData.step4.estado_padres,
      convive_padres: mappedData.step4.convive_padres,
      figuras_familiares: mappedData.step4.figuras_familiares,
      valoracion_familia: mappedData.step4.valoracion_familia ? Number(mappedData.step4.valoracion_familia) : null,
      pais_madre_otro: mappedData.step4.pais_madre_otro,
      pais_padre_otro: mappedData.step4.pais_padre_otro,
      observaciones_internas: mappedData.step4.observaciones_internas,
      condicion_salud_label: mappedData.step4.condicion_salud_label,
      padres_fuera_label: mappedData.step4.padres_fuera_label,
      hermanos_exalumnos_si_no_label: mappedData.step4.hermanos_exalumnos_si_no_label,
    },
  };

  const payload = {
    id: entrevista.id,
    entrevistaId: entrevista.id,
    ...buildActionUrls(entrevista.id),
    ...workflowState,
    ...modeState,
    ui: uiMeta,
    ...mappedData.step1,
    ...mappedData.step2,
    ...mappedData.step3,
    ...mappedData.step4,
    estudiante: editableRelations.estudiante,
    entrevistados: mappedData.step1.entrevistados,
    participantes: mappedData.step1.entrevistados,
    entrevista_participante: editableRelations.entrevista_participante,
    telefonos: mappedData.step3.telefonos,
    entrevista_telefono: editableRelations.entrevista_telefono,
    hermanos: mappedData.step4.hermanos,
    entrevista_hermano_exalumno: editableRelations.entrevista_hermano_exalumno,
    entrevista_nivel_academico_referente: editableRelations.entrevista_nivel_academico_referente,
    entrevista_respuesta_principal: {
      ...(entrevista.entrevista_respuesta_principal || {}),
      ...mappedData.step2,
      conducta: mappedData.step2.conducta,
      inconvenientes: mappedData.step2.inconvenientes,
      ayuda_psicologica_detalle: mappedData.step2.ayuda_psicologica_detalle,
      zona_vivienda: mappedData.step2.zona_vivienda,
      habitos: mappedData.step2.habitos,
      actividades_familia: mappedData.step2.actividades_familia,
      tiempo_juntos: mappedData.step2.tiempo_juntos,
      expectativas_centro: mappedData.step2.expectativas_centro,
      agresiones: mappedData.step2.agresiones,
      convivencia: mappedData.step2.convivencia,
      motivos_institucion: mappedData.step2.motivos_institucion,
      dificultades_otra_institucion: mappedData.step2.dificultades_otra_institucion,
      descripcion_estudiante: mappedData.step2.descripcion_estudiante,
      repitencia_sobreedad: mappedData.step2.repitencia_sobreedad,
      alfabetizacion_detalle: mappedData.step2.alfabetizacion_detalle,
      motivacion_estudiante: mappedData.step2.motivacion_estudiante,
      telefonos: mappedData.step3.telefonos,
      ayuda_psicologica_label: mappedData.step2.ayuda_psicologica_label,
      agresion_ocurrida_label: mappedData.step2.agresion_ocurrida_label,
      otra_institucion_label: mappedData.step2.otra_institucion_label,
      alfabetizacion_label: mappedData.step2.alfabetizacion_label,
      entrevistador_label: mappedData.step3.entrevistador,
    },
    entrevista_respuesta_extra: {
      ...(entrevista.entrevista_respuesta_extra || {}),
      ...mappedData.step4,
      condicion_salud_detalle: mappedData.step4.condicion_salud_detalle,
      medicamento: mappedData.step4.medicamento,
      medicamento_detalle: mappedData.step4.medicamento_detalle,
      supervisor_extraescolar: mappedData.step4.supervisor_extraescolar,
      supervisor_otro_especifico: mappedData.step4.supervisor_otro_especifico,
      padres_fuera_detalle: mappedData.step4.padres_fuera_detalle,
      observaciones_padres_fuera: mappedData.step4.observaciones_padres_fuera,
      tipo_casa: mappedData.step4.tipo_casa,
      tipo_casa_otro: mappedData.step4.tipo_casa_otro,
      estado_padres: mappedData.step4.estado_padres,
      convive_padres: mappedData.step4.convive_padres,
      figuras_familiares: mappedData.step4.figuras_familiares,
      valoracion_familia: mappedData.step4.valoracion_familia ? Number(mappedData.step4.valoracion_familia) : null,
      pais_madre_otro: mappedData.step4.pais_madre_otro,
      pais_padre_otro: mappedData.step4.pais_padre_otro,
      observaciones_internas: mappedData.step4.observaciones_internas,
      hermanos: mappedData.step4.hermanos,
      condicion_salud_label: mappedData.step4.condicion_salud_label,
      padres_fuera_label: mappedData.step4.padres_fuera_label,
      hermanos_exalumnos_si_no_label: mappedData.step4.hermanos_exalumnos_si_no_label,
    },
    formData: {
      ...(mappedData.formData || {}),
      entrevistados: mappedData.step1.entrevistados,
      telefonos: mappedData.step3.telefonos,
      hermanos: mappedData.step4.hermanos,
    },
    step1: pagina1,
    step2: pagina2,
    step3: pagina3,
    step4: pagina4,
    step1Data: pagina1,
    pagina1Data: pagina1,
    step2Data: pagina2,
    pagina2Data: pagina2,
    step3Data: pagina3,
    pagina3Data: pagina3,
    step4Data: mappedData.step4,
    pagina4Data: mappedData.step4,
    paso1: pagina1,
    paso1Data: pagina1,
    paso2: pagina2,
    paso2Data: pagina2,
    paso3: pagina3,
    paso3Data: pagina3,
    paso4: pagina4,
    paso4Data: mappedData.step4,
    page1: pagina1,
    page1Data: pagina1,
    page2: pagina2,
    page2Data: pagina2,
    page3: pagina3,
    page3Data: pagina3,
    page4: pagina4,
    page4Data: mappedData.step4,
    pagina1,
    pagina2,
    pagina3,
    pagina4,
  };

  return payload;
}

function buildReadResponsePayload(entrevista, mappedData, editableRelations, modeState) {
  const workflowState = buildWorkflowState(entrevista);
  const uiMeta = buildUiMeta(modeState);
  const readOnlyModeState = {
    ...modeState,
    solo_lectura_por_estado: false,
    isReadOnlyByStatus: false,
    blockedByWorkflow: false,
    bloqueo_por_estado: false,
    bloqueada_por_estado: false,
    locked_by_status: false,
    show_edit_block_message: false,
    ui: {
      ...modeState.ui,
      solo_lectura: true,
      es_edicion: false,
      es_visualizacion: true,
    },
  };
  const pagina1 = {
    ...mappedData.step1,
    ...readOnlyModeState,
    ui: uiMeta,
    values: mappedData.step1,
    formData: mappedData.step1,
    estudiante: editableRelations.estudiante,
    participantes: mappedData.step1.entrevistados,
    entrevistados: mappedData.step1.entrevistados,
    entrevista_participante: editableRelations.entrevista_participante,
    entrevista_nivel_academico_referente: editableRelations.entrevista_nivel_academico_referente,
  };
  const pagina2 = {
    ...mappedData.step2,
    ...readOnlyModeState,
    ui: uiMeta,
    values: mappedData.step2,
    formData: mappedData.step2,
    principal: mappedData.step2,
    respuestaPrincipal: mappedData.step2,
  };
  const pagina3 = {
    ...mappedData.step3,
    ...readOnlyModeState,
    ui: uiMeta,
    values: mappedData.step3,
    formData: mappedData.step3,
    telefonos: mappedData.step3.telefonos,
    entrevista_telefono: editableRelations.entrevista_telefono,
  };
  const pagina4 = {
    ...mappedData.step4,
    ...readOnlyModeState,
    ui: {
      ...uiMeta,
      actions: {
        ...uiMeta.actions,
        primary_label: undefined,
        primary_visible: false,
        final_visible: true,
      },
      flags: {
        ...uiMeta.flags,
        show_primary_action: false,
        show_final_action: true,
      },
      primary_label: undefined,
      final_step_label: uiMeta.actions.final_step_label,
      final_step_submit: uiMeta.labels.final_step_submit,
      primary_visible: false,
      final_visible: true,
      show_primary_action: false,
      show_final_action: true,
    },
    values: mappedData.step4,
    formData: mappedData.step4,
    extra: mappedData.step4,
    respuestaExtra: mappedData.step4,
    hermanos: mappedData.step4.hermanos,
    entrevista_hermano_exalumno: editableRelations.entrevista_hermano_exalumno,
  };

  return {
    id: entrevista.id,
    entrevistaId: entrevista.id,
    ...buildActionUrls(entrevista.id),
    ...workflowState,
    ...modeState,
    ui: uiMeta,
    ...mappedData.step1,
    ...mappedData.step2,
    ...mappedData.step3,
    ...mappedData.step4,
    estudiante: editableRelations.estudiante,
    entrevistados: mappedData.step1.entrevistados,
    participantes: mappedData.step1.entrevistados,
    telefonos: mappedData.step3.telefonos,
    hermanos: mappedData.step4.hermanos,
    entrevista_participante: editableRelations.entrevista_participante,
    entrevista_telefono: editableRelations.entrevista_telefono,
    entrevista_hermano_exalumno: editableRelations.entrevista_hermano_exalumno,
    entrevista_nivel_academico_referente: editableRelations.entrevista_nivel_academico_referente,
    entrevista_respuesta_principal: {
      ...(entrevista.entrevista_respuesta_principal || {}),
      ...mappedData.step2,
      telefonos: mappedData.step3.telefonos,
      entrevistador_label: mappedData.step3.entrevistador,
    },
    entrevista_respuesta_extra: {
      ...(entrevista.entrevista_respuesta_extra || {}),
      ...mappedData.step4,
      hermanos: mappedData.step4.hermanos,
    },
    formData: {
      ...(mappedData.formData || {}),
      entrevistados: mappedData.step1.entrevistados,
      telefonos: mappedData.step3.telefonos,
      hermanos: mappedData.step4.hermanos,
    },
    step1: pagina1,
    step2: pagina2,
    step3: pagina3,
    step4: pagina4,
    step1Data: pagina1,
    step2Data: pagina2,
    step3Data: pagina3,
    step4Data: mappedData.step4,
    paso1: pagina1,
    paso2: pagina2,
    paso3: pagina3,
    paso4: pagina4,
    paso1Data: pagina1,
    paso2Data: pagina2,
    paso3Data: pagina3,
    paso4Data: mappedData.step4,
    pagina1: pagina1,
    pagina2: pagina2,
    pagina3: pagina3,
    pagina4: pagina4,
    page1: pagina1,
    page2: pagina2,
    page3: pagina3,
    page4: pagina4,
    page1Data: pagina1,
    page2Data: pagina2,
    page3Data: pagina3,
    page4Data: mappedData.step4,
  };
}



// ══════════════════════════════════════════════════════════════════════════════
// STEP 1 - Crear estudiante + entrevista
// ══════════════════════════════════════════════════════════════════════════════
exports.guardarStep1 = async (data, userId = null) => {
  const normalizedUserId = userId == null ? null : BigInt(userId);
  const vinculacion = firstNonEmpty(
    data.vinculacion,
    data.vinculacion_codigo,
    data.vinculacion_nombre
  );
  const edad = parseRequiredPositiveInteger(data.edad, 'La edad del estudiante');
  const [sexoId, vinculacionId] = await Promise.all([
    resolverSexoId(data.sexo),
    resolverVinculacionId(vinculacion),
  ]);

  const estudiante = await prisma.estudiante.create({
    data: {
      nombres: data.nombres,
      apellidos: data.apellidos,
      sexo_id: sexoId,
      edad,
    },
  });

  const [
    nivelMadreId, estadoMadreId,
    nivelPadreId, estadoPadreId,
    nivelTutorId, estadoTutorId,
  ] = await Promise.all([
    resolverNivelAcademicoId(data.nivel_madre),
    resolverEstadoEstudioId(data.duracion_madre),
    resolverNivelAcademicoId(data.nivel_padre),
    resolverEstadoEstudioId(data.duracion_padre),
    resolverNivelAcademicoId(data.nivel_tutor || null),
    resolverEstadoEstudioId(data.duracion_tutor || null),
  ]);

  const parentescosIds = await Promise.all(
    (data.entrevistados || []).map(e => resolverParentescoId(e.parentesco))
  );

  const entrevista = await prisma.entrevista.create({
    data: {
      estudiante_id: estudiante.id,
      // SOLUCIÓN AL ERROR: Convertimos el userId a número
      created_by: normalizedUserId,
      updated_by: normalizedUserId,
      estado_formulario: ESTADOS_FORMULARIO.EN_PROCESO,
      entrevistador_id: null,
      fecha_entrevista: parseDateOnly(data.fecha),
      formulario: data.formulario || null,
      seccion: data.seccion || null,
      estado_civil_id: 1,
      vinculacion_id: vinculacionId,
      especificar_vinculacion: vinculacion ? (data.especificar_vinculacion || '') : '',

      entrevista_participante: {
        create: (data.entrevistados || []).map((e, i) => ({
          nombre: e.nombre,
          parentesco_id: parentescosIds[i],
          parentesco_otro: e.parentesco === 'otro' ? (e.parentesco_otro || null) : null,
        })),
      },

      entrevista_nivel_academico_referente: {
        create: [
          {
            rol: 'madre',
            nivel_academico_id: nivelMadreId,
            estado_estudio_id: estadoMadreId,
            tipo_especifico: data.tipo_madre || null,
          },
          {
            rol: 'padre',
            nivel_academico_id: nivelPadreId,
            estado_estudio_id: estadoPadreId,
            tipo_especifico: data.tipo_padre || null,
          },
          ...(data.nivel_tutor ? [{
            rol: 'tutor',
            nivel_academico_id: nivelTutorId,
            estado_estudio_id: estadoTutorId,
            tipo_especifico: data.tipo_tutor || null,
          }] : []),
        ],
      },
    },
  });

  return await exports.getById(entrevista.id, 'editar');
};

exports.actualizarStep1 = async (entrevistaId, data, userId = null) => {
  const normalizedUserId = userId == null ? null : BigInt(userId);
  const entrevistaExistente = await assertEntrevistaEditable(entrevistaId);
  const vinculacion = firstNonEmpty(
    data.vinculacion,
    data.vinculacion_codigo,
    data.vinculacion_nombre
  );
  const edad = parseRequiredPositiveInteger(data.edad, 'La edad del estudiante');

  const [sexoId, vinculacionId] = await Promise.all([
    resolverSexoId(data.sexo),
    resolverVinculacionId(vinculacion),
  ]);

  const [
    nivelMadreId, estadoMadreId,
    nivelPadreId, estadoPadreId,
    nivelTutorId, estadoTutorId,
  ] = await Promise.all([
    resolverNivelAcademicoId(data.nivel_madre),
    resolverEstadoEstudioId(data.duracion_madre),
    resolverNivelAcademicoId(data.nivel_padre),
    resolverEstadoEstudioId(data.duracion_padre),
    resolverNivelAcademicoId(data.nivel_tutor || null),
    resolverEstadoEstudioId(data.duracion_tutor || null),
  ]);

  const entrevistados = data.entrevistados || [];
  const parentescosIds = await Promise.all(
    entrevistados.map((item) => resolverParentescoId(item.parentesco))
  );

  await prisma.$transaction(async (tx) => {
    await tx.estudiante.update({
      where: { id: entrevistaExistente.estudiante_id },
      data: {
        nombres: data.nombres,
        apellidos: data.apellidos,
        sexo_id: sexoId,
        edad,
        updated_by: normalizedUserId,
      },
    });

    await tx.entrevista.update({
      where: { id: entrevistaId },
      data: {
        fecha_entrevista: parseDateOnly(data.fecha),
        formulario: data.formulario || null,
        seccion: data.seccion || null,
        vinculacion_id: vinculacionId,
        especificar_vinculacion: vinculacion ? (data.especificar_vinculacion || '') : '',
        updated_by: normalizedUserId,
      },
    });

    await tx.entrevista_participante.deleteMany({
      where: { entrevista_id: entrevistaId },
    });

    if (entrevistados.length > 0) {
      await tx.entrevista_participante.createMany({
        data: entrevistados.map((item, index) => ({
          entrevista_id: entrevistaId,
          nombre: item.nombre || '',
          parentesco_id: parentescosIds[index],
          parentesco_otro: item.parentesco === 'otro' ? (item.parentesco_otro || null) : null,
          created_by: normalizedUserId,
          updated_by: normalizedUserId,
        })),
      });
    }

    await tx.entrevista_nivel_academico_referente.deleteMany({
      where: { entrevista_id: entrevistaId },
    });

    const referentes = [
      {
        rol: 'madre',
        nivel_academico_id: nivelMadreId,
        estado_estudio_id: estadoMadreId,
        tipo_especifico: data.tipo_madre || null,
      },
      {
        rol: 'padre',
        nivel_academico_id: nivelPadreId,
        estado_estudio_id: estadoPadreId,
        tipo_especifico: data.tipo_padre || null,
      },
      ...(data.nivel_tutor ? [{
        rol: 'tutor',
        nivel_academico_id: nivelTutorId,
        estado_estudio_id: estadoTutorId,
        tipo_especifico: data.tipo_tutor || null,
      }] : []),
    ];

    if (referentes.length > 0) {
      await tx.entrevista_nivel_academico_referente.createMany({
        data: referentes.map((item) => ({
          entrevista_id: entrevistaId,
          rol: item.rol,
          nivel_academico_id: item.nivel_academico_id,
          estado_estudio_id: item.estado_estudio_id,
          tipo_especifico: item.tipo_especifico,
          created_by: normalizedUserId,
          updated_by: normalizedUserId,
        })),
      });
    }
  });

  return await exports.getById(entrevistaId, 'editar');
};

// ══════════════════════════════════════════════════════════════════════════════
// STEP 2 - Entorno familiar
// ══════════════════════════════════════════════════════════════════════════════
exports.guardarStep2 = async (entrevistaId, data, userId = null) => {
  await assertEntrevistaEditable(entrevistaId);
  const estadoCivilId = await resolverEstadoCivilId(data.estado_civil);
  const normalizedUserId = userId == null ? null : BigInt(userId);

  await prisma.entrevista.update({
    where: { id: entrevistaId },
    data: {
      estado_civil_id: estadoCivilId,
      updated_by: normalizedUserId,
    },
  });

  const ayudaPsic = data.ayuda_psic === 'Si';
  const agresionOcurr = data.agresion_ocurrida === 'Si';

  const payload = {
    conducta: data.conducta || '',
    inconvenientes: data.inconvenientes || '',
    ayuda_psicologica: ayudaPsic,
    ayuda_psicologica_detalle: ayudaPsic ? (data.ayuda_psic_detalle || '') : '',
    zona_vivienda: data.zona_vivienda || '',
    habitos: data.habitos || '',
    actividades_familia: data.actividades_familia || '',
    tiempo_juntos: data.tiempo_juntos || '',
    expectativas_centro: data.expectativas_centro || '',
    agresion_ocurrida: agresionOcurr,
    agresiones: agresionOcurr ? (data.agresiones || null) : null,
  };

  await prisma.entrevista_respuesta_principal.upsert({
    where: { entrevista_id: entrevistaId },
    create: { entrevista_id: entrevistaId, ...payload },
    update: payload,
  });

  return await exports.getById(entrevistaId, 'editar');
};

// ══════════════════════════════════════════════════════════════════════════════
// STEP 3 - Expectativas y datos adicionales
// ══════════════════════════════════════════════════════════════════════════════
exports.guardarStep3 = async (entrevistaId, data, userId = null, user = null) => {
  await assertEntrevistaEditable(entrevistaId);
  const entrevistadorId = await resolverEntrevistadorIdDesdeUsuario(user);
  const normalizedUserId = userId == null ? null : BigInt(userId);
  const telefonos = data.telefonos || [];
  const duenosIds = await Promise.all(telefonos.map(t => resolverDuenoTelefonoId(t.dueno)));
  const otraInstitucionValue = firstNonEmpty(
    data.otra_institucion,
    data.otra_institucion_salesiana
  );
  const otraInstitucionDetalle = firstNonEmpty(
    data.institucion_salesiana_especificar,
    data.institucion_salesiana_detalle,
    data.institucion_salesiana,
    data.dificultades,
    data.dificultades_otra_institucion
  );
  const motivosInstitucion = firstNonEmpty(data.motivos, data.motivos_institucion);
  const descripcionEstudiante = firstNonEmpty(data.estudiante_descr, data.descripcion_estudiante);
  const repitenciaDetalle = firstNonEmpty(data.repetido, data.repitencia_sobreedad);
  const motivacionEstudiante = firstNonEmpty(data.motivacion, data.motivacion_estudiante);

  await prisma.entrevista.update({
    where: { id: entrevistaId },
    data: {
      // Nos aseguramos de que el ID del catálogo sea número
      entrevistador_id: entrevistadorId ? Number(entrevistadorId) : null,
      ingreso_real: data.ingreso_real ? parseFloat(String(data.ingreso_real).replace(/[^0-9.]/g, '')) : null,
      aporte_mensual: data.aporte_mensual ? parseFloat(String(data.aporte_mensual).replace(/[^0-9.]/g, '')) : null,
      observaciones: data.observaciones || '',
      updated_by: normalizedUserId,
    },
  });

  const otraInst = isYesValue(otraInstitucionValue);
  const repitio = isYesValue(data.repetido_curso);
  const alfab = isYesValue(data.alfabetizacion);

  const payload = {
    convivencia: data.convivencia || '',
    motivos_institucion: motivosInstitucion || '',
    otra_institucion: otraInst,
    dificultades_otra_institucion: otraInst ? (otraInstitucionDetalle || null) : null,
    descripcion_estudiante: descripcionEstudiante || '',
    repitencia_sobreedad: repitio ? (repitenciaDetalle || '') : '',
    alfabetizacion: alfab,
    alfabetizacion_detalle: alfab ? (data.alfabetizacion_detalle || '') : '',
    motivacion_estudiante: motivacionEstudiante || '',
  };

  await prisma.entrevista_respuesta_principal.upsert({
    where: { entrevista_id: entrevistaId },
    create: { entrevista_id: entrevistaId, ...payload },
    update: payload,
  });

  await prisma.entrevista_telefono.deleteMany({ where: { entrevista_id: entrevistaId } });

  const telsFiltrados = telefonos.filter(t => t.numero?.trim());
  if (telsFiltrados.length > 0) {
    await prisma.entrevista_telefono.createMany({
      data: telsFiltrados.map((t, i) => ({
        entrevista_id: entrevistaId,
        numero: t.numero.trim(),
        dueno_id: duenosIds[i],
        orden: i + 1,
      })),
    });
  }

  return await exports.getById(entrevistaId, 'editar');
};

exports.finalizarEntrevista = async (entrevistaId, userId = null) => {
  const normalizedUserId = userId == null ? null : BigInt(userId);
  const entrevista = await getEntrevistaEstadoOrThrow(entrevistaId);
  let estadoActual = normalizarEstadoFormulario(entrevista.estado_formulario);

  if (estadoActual === ESTADOS_FORMULARIO.FINALIZADO) {
    return {
      ...clearStep4InResponse(await exports.getById(entrevistaId, 'ver')),
      ok: true,
      finalized: true,
      finalizada: true,
      redirect_to: '/entrevistas/nueva',
      redirect_url: '/entrevistas/nueva',
      next_url: '/entrevistas/nueva',
      next_step_url: '/entrevistas/nueva',
    };
  }

  if (estadoActual !== ESTADOS_FORMULARIO.GUARDADO) {
    const step4Persistido = await hasPersistedStep4Data(entrevistaId);

    if (!step4Persistido) {
      throw new Error('La entrevista debe guardarse primero antes de finalizarla.');
    }

    await prisma.entrevista.update({
      where: { id: entrevistaId },
      data: {
        estado_formulario: ESTADOS_FORMULARIO.GUARDADO,
        updated_by: normalizedUserId,
      },
    });

    estadoActual = ESTADOS_FORMULARIO.GUARDADO;
  }

  await prisma.entrevista.update({
    where: { id: entrevistaId },
    data: {
      estado_formulario: ESTADOS_FORMULARIO.FINALIZADO,
      updated_by: normalizedUserId,
    },
  });

  return {
    ...clearStep4InResponse(await exports.getById(entrevistaId, 'ver')),
    ok: true,
    finalized: true,
    finalizada: true,
    message: 'La entrevista fue finalizada correctamente.',
    mensaje: 'La entrevista fue finalizada correctamente.',
    redirect_to: '/entrevistas/nueva',
    redirect_url: '/entrevistas/nueva',
    next_url: '/entrevistas/nueva',
    next_step_url: '/entrevistas/nueva',
  };
};

// ══════════════════════════════════════════════════════════════════════════════
// STEP 4 - Preguntas extras
// ══════════════════════════════════════════════════════════════════════════════
exports.guardarStep4 = async (entrevistaId, data, userId = null) => {
  await assertEntrevistaEditable(entrevistaId);
  const normalizedUserId = userId == null ? null : BigInt(userId);
  const hayPadresFuera = data.padres_fuera === 'Si';

  const [paisMadreId, paisPadreId] = await Promise.all([
    hayPadresFuera ? resolverPaisId(data.pais_madre) : Promise.resolve(null),
    hayPadresFuera ? resolverPaisId(data.pais_padre) : Promise.resolve(null),
  ]);

  const payload = {
    condicion_salud: data.condicion_salud === 'Si',
    condicion_salud_detalle: data.condicion_salud === 'Si' ? (data.condicion_salud_detalle || '') : '',
    medicamento: data.medicamento || '',
    medicamento_detalle: (data.medicamento === 'Si' || data.medicamento === 'Tal vez') ? (data.medicamento_detalle || '') : '',
    supervisor_extraescolar: data.supervisor_extraescolar || '',
    supervisor_otro_especifico: data.supervisor_extraescolar === 'Otro' ? (data.supervisor_otro_especifico || '') : '',
    padres_fuera: hayPadresFuera,
    padres_fuera_detalle: hayPadresFuera ? (data.padres_fuera_detalle || '') : '',
    pais_madre_id: paisMadreId,
    pais_madre_otro: data.pais_madre === 'Otro' ? (data.pais_madre_otro || '') : '',
    pais_padre_id: paisPadreId,
    pais_padre_otro: data.pais_padre === 'Otro' ? (data.pais_padre_otro || '') : '',
    observaciones_padres_fuera: hayPadresFuera ? (data.observaciones_padres_fuera || '') : '',
    tipo_casa: data.tipo_casa || '',
    tipo_casa_otro: data.tipo_casa === 'Otro' ? (data.tipo_casa_otro || '') : '',
    estado_padres: data.estado_padres || '',
    convive_padres: data.convive_padres || '',
    figuras_familiares: data.figuras_familiares || '',
    hermanos_exalumnos_si_no: data.hermanos_exalumnos_si_no === 'Si',
    // Convertimos valoración a número por seguridad
    valoracion_familia: data.valoracion_familia ? Number(data.valoracion_familia) : null,
    observaciones_internas: data.observaciones_internas || null,
  };

  await prisma.entrevista_respuesta_extra.upsert({
    where: { entrevista_id: entrevistaId },
    create: { entrevista_id: entrevistaId, created_by: normalizedUserId, updated_by: normalizedUserId, ...payload },
    update: { ...payload, updated_by: normalizedUserId },
  });

  await prisma.entrevista_hermano_exalumno.deleteMany({ where: { entrevista_id: entrevistaId } });

  const hermanos = data.hermanos_exalumnos_si_no === 'Si' ? (data.hermanos || []) : [];

  if (hermanos.length > 0) {
    const tallerIds = await Promise.all(hermanos.map(h => resolverTallerId(h.taller)));

    await prisma.entrevista_hermano_exalumno.createMany({
      data: hermanos.map((h, i) => ({
        entrevista_id: entrevistaId,
        nombre: h.nombre || '',
        taller_id: tallerIds[i],
        anio_graduacion: h.anio ? Number(h.anio) : null,
        tipo_parentesco: h.tipo ? (h.otro_especifico ? `${h.tipo}: ${h.otro_especifico}` : h.tipo) : null,
      })),
    });
  }

  await prisma.entrevista.update({
    where: { id: entrevistaId },
    data: {
      estado_formulario: ESTADOS_FORMULARIO.GUARDADO,
      updated_by: normalizedUserId,
    },
  });

  return await buildSavedSuccessResponse(entrevistaId);
};

// ══════════════════════════════════════════════════════════════════════════════
// BUSCAR POR NOMBRE O APELLIDO
// ══════════════════════════════════════════════════════════════════════════════
exports.buscarPorNombre = async (query, userId, rol) => {
  try {
    if (!query || query.trim() === '') return [];
    const searchTerm = query.trim();

    const whereClause = {
      estudiante: {
        OR: [
          { nombres: { contains: searchTerm, mode: 'insensitive' } },
          { apellidos: { contains: searchTerm, mode: 'insensitive' } },
        ],
      },
    };

    const entrevistas = await prisma.entrevista.findMany({
      where: whereClause,
      include: {
        estudiante: true,
        entrevista_participante: true,
        cat_vinculacion_institucional: true,
      },
      orderBy: { fecha_entrevista: 'desc' },
      take: 20,
    });

    return entrevistas.map((entrevista) => {
      const nombres = entrevista.estudiante?.nombres || '';
      const apellidos = entrevista.estudiante?.apellidos || '';
      const nombreCompleto = `${nombres} ${apellidos}`.trim() || 'Sin nombre';
      const fechaFormateada = formatDateForDisplay(entrevista.fecha_entrevista);
      const textoPrincipal = nombreCompleto;
      const actionUrls = buildActionUrls(entrevista.id);

      return {
        key: entrevista.id,
        id: entrevista.id,
        entrevistaId: entrevista.id,
        estado_formulario: normalizarEstadoFormulario(entrevista.estado_formulario),
        ...actionUrls,
        value: entrevista.id,
        label: textoPrincipal,
        title: textoPrincipal,
        text: textoPrincipal,
        textValue: textoPrincipal,
        primaryText: textoPrincipal,
        secondaryText: fechaFormateada,
        subtitle: fechaFormateada,
        displayName: textoPrincipal,
        entrevistado: nombreCompleto,
        nombre_mostrar: nombreCompleto,
        nombre: nombreCompleto,
        nombreCompleto,
        nombre_estudiante: nombreCompleto,
        nombres,
        apellidos,
        fecha: fechaFormateada,
        fecha_registro: fechaFormateada,
        fecha_formateada: fechaFormateada,
        fecha_entrevista: formatDateForInput(entrevista.fecha_entrevista),
        formulario: entrevista.formulario,
        seccion: entrevista.seccion,
        vinculacion: entrevista.cat_vinculacion_institucional?.codigo || '',
        data: {
          id: entrevista.id,
          entrevistaId: entrevista.id,
          estado_formulario: normalizarEstadoFormulario(entrevista.estado_formulario),
          ...actionUrls,
          value: entrevista.id,
          label: textoPrincipal,
          title: textoPrincipal,
          text: textoPrincipal,
          textValue: textoPrincipal,
          primaryText: textoPrincipal,
          secondaryText: fechaFormateada,
          subtitle: fechaFormateada,
          displayName: textoPrincipal,
          entrevistado: nombreCompleto,
          nombre_mostrar: nombreCompleto,
          nombre: nombreCompleto,
          nombreCompleto,
          nombre_estudiante: nombreCompleto,
          nombres,
          apellidos,
          fecha: fechaFormateada,
          fecha_registro: fechaFormateada,
          fecha_formateada: fechaFormateada,
          fecha_entrevista: formatDateForInput(entrevista.fecha_entrevista),
          formulario: entrevista.formulario,
          seccion: entrevista.seccion,
          vinculacion: entrevista.cat_vinculacion_institucional?.codigo || '',
        },
      };
    });
  } catch (error) {
    console.error('Error en buscarPorNombre:', error);
    throw error;
  }
};

// ══════════════════════════════════════════════════════════════════════════════
// GET POR ID
// ══════════════════════════════════════════════════════════════════════════════
exports.getById = async (id, requestedMode = 'ver') => {
  const normalizedId = assertEntrevistaIdValido(id);
  const entrevista = await prisma.entrevista.findUnique({
    where: { id: normalizedId },
    include: {
      estudiante: {
        include: {
          cat_sexo: true,
        },
      },
      cat_estado_civil: true,
      cat_vinculacion_institucional: true,
      cat_entrevistador: true,
      entrevista_participante: {
        include: { cat_parentesco: true },
        orderBy: { created_at: 'asc' },
      },
      entrevista_nivel_academico_referente: {
        include: {
          cat_nivel_academico: true,
          cat_estado_estudio: true,
        },
        orderBy: { rol: 'asc' },
      },
      entrevista_telefono: {
        include: { cat_dueno_telefono: true },
        orderBy: { orden: 'asc' },
      },
      entrevista_respuesta_principal: true,
      entrevista_respuesta_extra: {
        include: {
          cat_pais_entrevista_respuesta_extra_pais_madre_idTocat_pais: true,
          cat_pais_entrevista_respuesta_extra_pais_padre_idTocat_pais: true,
        },
      },
      entrevista_hermano_exalumno: {
        include: { cat_taller: true },
        orderBy: { created_at: 'asc' },
      },
    },
  });

  if (!entrevista) {
    return null;
  }

  const estado = normalizarEstadoFormulario(entrevista.estado_formulario);
  const effectiveRequestedMode = requestedMode === 'auto'
    ? (estado === ESTADOS_FORMULARIO.EN_PROCESO ? 'editar' : 'ver')
    : requestedMode;
  const mappedData = mapEntrevistaToFormData(entrevista);
  const modeState = buildModeState(entrevista, effectiveRequestedMode);
  const editableRelations = buildEditableRelations(entrevista, mappedData);

  if (effectiveRequestedMode !== 'editar') {
    return {
      ...buildReadResponsePayload(entrevista, mappedData, editableRelations, modeState),
      ok: true,
      ...entrevista,
      ...editableRelations.entrevista,
    };
  }

  const entrevistaEditable = buildEditResponsePayload(entrevista, mappedData, editableRelations, modeState);
  const pagina1 = entrevistaEditable.pagina1;
  const pagina2 = entrevistaEditable.pagina2;
  const pagina3 = entrevistaEditable.pagina3;
  const pagina4 = entrevistaEditable.pagina4;
  const steps = {
    step1: pagina1,
    step2: pagina2,
    step3: pagina3,
    step4: pagina4,
  };
  const paginas = {
    pagina1,
    pagina2,
    pagina3,
    pagina4,
  };

  return {
    ...buildActionUrls(entrevista.id),
    ...modeState,
    ok: true,
    ...entrevista,
    ...editableRelations.entrevista,
    ...entrevistaEditable,
    ...steps,
    ...paginas,
    pages: paginas,
    steps,
    paginas,
    entrevista: {
      ...entrevistaEditable,
      ...modeState,
    },
    registro: {
      ...entrevistaEditable,
      ...modeState,
    },
    data: {
      ...buildActionUrls(entrevista.id),
      ...modeState,
      ...entrevistaEditable,
      ...steps,
      ...paginas,
      pages: paginas,
      steps,
      paginas,
    },
  };
};

exports.getEditableById = async (id) => {
  const entrevista = await getEntrevistaEstadoOrThrow(id);
  const estado = normalizarEstadoFormulario(entrevista.estado_formulario);

  if (estado === ESTADOS_FORMULARIO.FINALIZADO) {
    return clearStep4InResponse(await exports.getById(id, 'ver'));
  }

  return await exports.getById(id, 'editar');
};
