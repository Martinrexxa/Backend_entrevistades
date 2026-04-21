# Entrevista_formulario_backend_ipisa

## Deploy en Render

Este backend ya incluye un archivo `render.yaml` para crear el servicio web en Render.

### Variables de entorno requeridas

- `DATABASE_URL`
- `JWT_SECRET`
- `FRONTEND_URL`

### Variables opcionales

- `FRONTEND_URLS`
- `JWT_EXPIRES_IN`
- `FRONTEND_LOGIN_PATH`
- `ALLOW_VERCEL_PREVIEWS`

### Pasos

1. En Render, entra a `New +` -> `Blueprint`.
2. Conecta el repositorio `Backend_entrevistades`.
3. Selecciona la rama `main`.
4. Carga los valores de `DATABASE_URL`, `JWT_SECRET` y `FRONTEND_URL`.
5. Crea el servicio y espera el primer deploy.

### Verificacion

- Salud: `/health`
- Inicio: `/`
- Login: `/api/auth/login`
