require('dotenv').config();
const express = require('express');
const cors = require('cors');

// Evita el error "Do not know how to serialize a BigInt" al enviar respuestas JSON
BigInt.prototype.toJSON = function () {
  return this.toString();
};

const app = express();
const PORT = process.env.PORT || 3000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const FRONTEND_URLS = (process.env.FRONTEND_URLS || FRONTEND_URL)
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
const ALLOW_VERCEL_PREVIEWS = String(process.env.ALLOW_VERCEL_PREVIEWS || 'true').toLowerCase() === 'true';
const FRONTEND_LOGIN_PATH = process.env.FRONTEND_LOGIN_PATH || '/login';
const FRONTEND_LOGIN_URL = new URL(FRONTEND_LOGIN_PATH, FRONTEND_URL).toString();

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (FRONTEND_URLS.includes(origin)) return true;

  if (ALLOW_VERCEL_PREVIEWS) {
    try {
      const hostname = new URL(origin).hostname;
      if (hostname.endsWith('.vercel.app')) return true;
    } catch {
      return false;
    }
  }

  return false;
}

// Esto permite que tu frontend envíe el token de Authorization al backend
app.use(cors({
  origin(origin, callback) {
    if (isAllowedOrigin(origin)) {
      callback(null, true);
      return;
    }

    callback(new Error(`Origen no permitido por CORS: ${origin}`));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const entrevistaRoutes = require('./src/routes/entrevista.routes');
const authRoutes = require('./src/routes/auth.routes');

app.use('/api/auth', authRoutes);
app.use('/api/entrevistas', entrevistaRoutes);

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'ipisa-entrevista-backend',
  });
});

app.get('/', (req, res) => {
  res.json({
    mensaje: 'API de Entrevistas FENI - IPISA',
    version: '1.0.0',
    endpoints: {
      frontendLogin: FRONTEND_LOGIN_URL,
      authApi: '/api/auth/login',
      entrevistas: '/api/entrevistas',
    },
  });
});

app.listen(PORT, () => {
  console.log(`\nServer corriendo en http://localhost:${PORT}`);
  console.log(`   Entrevistas -> http://localhost:${PORT}/api/entrevistas`);
  console.log(`   Login UI    -> ${FRONTEND_LOGIN_URL}`);
  console.log(`   Login API   -> http://localhost:${PORT}/api/auth/login\n`);
});
