const API_URL = "http://localhost:3000/api/entrevistas";

const buildHeaders = () => {
  const token =
    typeof localStorage !== "undefined" ? localStorage.getItem("token") : null;

  const headers = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
};

const handleResponse = async (res) => {
  const data = await res.json();

  if (!res.ok) {
    throw new Error(data?.message || data?.error || "Error en la solicitud");
  }

  return data;
};

export const buscarEntrevistas = async (query) => {
  const params = new URLSearchParams({ query });
  const res = await fetch(`${API_URL}/buscar?${params.toString()}`, {
    method: "GET",
    headers: buildHeaders(),
  });

  return await handleResponse(res);
};

export const getEntrevista = async (id) => {
  const res = await fetch(`${API_URL}/${id}`, {
    method: "GET",
    headers: buildHeaders(),
  });

  return await handleResponse(res);
};

export const getEntrevistaEditable = async (id) => {
  const res = await fetch(`${API_URL}/${id}/editar`, {
    method: "GET",
    headers: buildHeaders(),
  });

  return await handleResponse(res);
};

export const guardarStep1 = async (data) => {
  const res = await fetch(`${API_URL}/step1`, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify(data),
  });

  return await handleResponse(res);
};

export const actualizarStep1 = async (id, data) => {
  const res = await fetch(`${API_URL}/${id}/step1`, {
    method: "PUT",
    headers: buildHeaders(),
    body: JSON.stringify(data),
  });

  return await handleResponse(res);
};

export const guardarStep2 = async (id, data) => {
  const res = await fetch(`${API_URL}/${id}/step2`, {
    method: "PUT",
    headers: buildHeaders(),
    body: JSON.stringify(data),
  });

  return await handleResponse(res);
};

export const guardarStep3 = async (id, data) => {
  const res = await fetch(`${API_URL}/${id}/step3`, {
    method: "PUT",
    headers: buildHeaders(),
    body: JSON.stringify(data),
  });

  return await handleResponse(res);
};

export const guardarStep4 = async (id, data) => {
  const res = await fetch(`${API_URL}/${id}/step4`, {
    method: "PUT",
    headers: buildHeaders(),
    body: JSON.stringify(data),
  });

  return await handleResponse(res);
};
