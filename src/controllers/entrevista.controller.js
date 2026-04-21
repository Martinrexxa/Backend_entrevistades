const service = require('../services/entrevista.service');

function resolveStatusCode(error) {
  if (!error?.message) return 500;
  if (error.message.includes('no encontrada')) return 404;
  if (
    error.message.includes('no se puede editar')
    || error.message.includes('debe guardarse primero')
  ) {
    return 409;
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
    const data = await service.getEditableById(id);

    if (!data) {
      return res.status(404).json({ error: 'Entrevista no encontrada.' });
    }

    setNoStore(res);
    res.json({
      ok: true,
      id,
      entrevistaId: id,
      ...data.step4,
      step4: data.step4,
      step4Data: data.step4Data || data.step4,
      paso4: data.paso4 || data.step4,
      paso4Data: data.paso4Data || data.step4Data || data.step4,
      pagina4: data.pagina4 || data.step4,
      pagina4Data: data.pagina4Data || data.step4Data || data.step4,
      page4: data.page4 || data.step4,
      page4Data: data.page4Data || data.step4Data || data.step4,
    });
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
