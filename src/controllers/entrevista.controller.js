const service = require('../services/entrevista.service');

function resolveStatusCode(error) {
  if (!error?.message) return 500;
  if (error.message.includes('Entrevista no encontrada')) return 404;
  if (
    error.message.includes('no se puede editar')
    || error.message.includes('debe guardarse primero')
  ) {
    return 409;
  }
  if (
    error.message.includes('no encontrado:')
    || error.message.includes('es obligatoria')
    || error.message.includes('debe ser un numero entero valido')
    || error.message.includes('Fecha invalida')
    || error.message.includes('ID de entrevista invalido')
  ) {
    return 400;
  }

  return 500;
}

function setNoStore(res) {
  res.set({
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    Pragma: 'no-cache',
    Expires: '0',
    'Surrogate-Control': 'no-store',
  });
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

function buildStep4ResponsePayload(data, id) {
  const shouldClearStep4 = Boolean(data?.esta_finalizada);
  const emptyStep4 = buildEmptyStep4Data();
  const contextualStep4 = shouldClearStep4
    ? {
        ...(data?.pagina4 || data?.page4 || data?.paso4 || data?.step4 || {}),
        ...emptyStep4,
        values: emptyStep4,
        formData: emptyStep4,
        extra: emptyStep4,
        respuestaExtra: emptyStep4,
        hermanos: [],
        entrevista_hermano_exalumno: [],
      }
    : data?.pagina4
    || data?.page4
    || data?.paso4
    || data?.step4
    || {};
  const rawStep4 = shouldClearStep4
    ? emptyStep4
    : data?.pagina4Data
    || data?.page4Data
    || data?.paso4Data
    || data?.step4Data
    || contextualStep4?.values
    || contextualStep4?.formData
    || contextualStep4?.extra
    || contextualStep4?.respuestaExtra
    || {};

  return {
    ok: true,
    id,
    entrevistaId: id,
    estado_formulario: data?.estado_formulario,
    puede_editar: data?.puede_editar,
    puede_finalizar: data?.puede_finalizar,
    esta_guardada: data?.esta_guardada,
    esta_finalizada: data?.esta_finalizada,
    solo_lectura_por_estado: data?.solo_lectura_por_estado,
    modo: data?.modo,
    mode: data?.mode,
    modo_solicitado: data?.modo_solicitado,
    requested_mode: data?.requested_mode,
    es_edicion: data?.es_edicion,
    es_visualizacion: data?.es_visualizacion,
    solo_lectura: data?.solo_lectura,
    readOnly: data?.readOnly,
    isReadOnly: data?.isReadOnly,
    isEditMode: data?.isEditMode,
    isViewMode: data?.isViewMode,
    ui: contextualStep4?.ui || data?.ui,
    verUrl: data?.verUrl,
    editarUrl: data?.editarUrl,
    salirUrl: data?.salirUrl,
    nuevaEntrevistaUrl: data?.nuevaEntrevistaUrl,
    nuevaUrl: data?.nuevaUrl,
    urls: data?.urls,
    ...(shouldClearStep4 ? emptyStep4 : rawStep4),
    step4: contextualStep4,
    step4Data: rawStep4,
    paso4: contextualStep4,
    paso4Data: rawStep4,
    pagina4: contextualStep4,
    pagina4Data: rawStep4,
    page4: contextualStep4,
    page4Data: rawStep4,
  };
}

exports.buscarEntrevista = async (req, res) => {
  try {
    const rawQuery = req.query.query ?? req.query.search ?? req.query.nombre ?? '';
    const { id: userId, role } = req.user;

    if (!String(rawQuery).trim()) {
      return res.json([]);
    }

    const resultados = await service.buscarPorNombre(
      String(rawQuery).trim(),
      userId,
      role
    );

    setNoStore(res);
    res.json(resultados);
  } catch (error) {
    console.error('Error en buscarEntrevista:', error);
    res.status(500).json({
      error: 'Error al buscar entrevistas',
      message: error.message,
    });
  }
};

exports.getEntrevista = async (req, res) => {
  try {
    const { id } = req.params;
    const { id: userId, role } = req.user;
    const requestedMode = String(req.query.modo ?? req.query.mode ?? 'auto').toLowerCase();

    const data = await service.getById(id, requestedMode);

    if (!data) {
      return res.status(404).json({ error: 'Entrevista no encontrada.' });
    }

    setNoStore(res);
    res.json(data);
  } catch (error) {
    console.error('Error en getEntrevista:', error);
    res.status(resolveStatusCode(error)).json({ error: error.message });
  }
};

exports.getEntrevistaEditable = async (req, res) => {
  try {
    const { id } = req.params;
    const { id: userId, role } = req.user;

    const data = await service.getEditableById(id);

    if (!data) {
      return res.status(404).json({ error: 'Entrevista no encontrada.' });
    }

    setNoStore(res);
    res.json(data);
  } catch (error) {
    console.error('Error en getEntrevistaEditable:', error);
    res.status(resolveStatusCode(error)).json({ error: error.message });
  }
};

exports.getStep4 = async (req, res) => {
  try {
    const { id } = req.params;
    const requestedMode = String(req.query.modo ?? req.query.mode ?? 'auto').toLowerCase();
    const data = await service.getById(id, requestedMode);

    if (!data) {
      return res.status(404).json({ error: 'Entrevista no encontrada.' });
    }

    setNoStore(res);
    res.json(buildStep4ResponsePayload(data, id));
  } catch (error) {
    console.error('Error en getStep4:', error);
    res.status(resolveStatusCode(error)).json({ error: error.message });
  }
};

exports.guardarStep1 = async (req, res) => {
  try {
    const data = req.body;
    const userId = req.user.id;

    const result = await service.guardarStep1(data, userId);
    res.status(201).json(result);
  } catch (error) {
    console.error('Error en guardarStep1:', error);
    res.status(resolveStatusCode(error)).json({ error: error.message });
  }
};

exports.actualizarStep1 = async (req, res) => {
  try {
    const { id } = req.params;
    const data = req.body;
    const userId = req.user.id;

    const result = await service.actualizarStep1(id, data, userId);
    res.json(result);
  } catch (error) {
    console.error('Error en actualizarStep1:', error);
    res.status(resolveStatusCode(error)).json({ error: error.message });
  }
};

exports.guardarStep2 = async (req, res) => {
  try {
    const { id } = req.params;
    const data = req.body;
    const userId = req.user.id;
    const result = await service.guardarStep2(id, data, userId);
    res.json(result);
  } catch (error) {
    res.status(resolveStatusCode(error)).json({ error: error.message });
  }
};

exports.guardarStep3 = async (req, res) => {
  try {
    const { id } = req.params;
    const data = req.body;
    const userId = req.user.id;
    const result = await service.guardarStep3(id, data, userId, req.user);
    res.json(result);
  } catch (error) {
    res.status(resolveStatusCode(error)).json({ error: error.message });
  }
};

exports.guardarStep4 = async (req, res) => {
  try {
    const { id } = req.params;
    const data = req.body;
    const userId = req.user.id;
    const result = await service.guardarStep4(id, data, userId);
    res.json(result);
  } catch (error) {
    res.status(resolveStatusCode(error)).json({ error: error.message });
  }
};

exports.finalizarEntrevista = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const result = await service.finalizarEntrevista(id, userId);
    res.json(result);
  } catch (error) {
    console.error('Error en finalizarEntrevista:', error);
    res.status(resolveStatusCode(error)).json({ error: error.message });
  }
};
