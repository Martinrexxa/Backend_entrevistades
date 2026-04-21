// src/middlewares/auth.middleware.js
const jwt = require('jsonwebtoken');

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer <token>

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Acceso denegado: Token no proporcionado'
    });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
     console.log("USER DEL TOKEN:", user); // 👈 AGREGA ESTO
    if (err) {
      return res.status(403).json({
        success: false,
        message: 'Token inválido o expirado'
      });
    }

    req.user = user; // { id, username, full_name, role }
    next();
  });
};

// Middleware opcional para verificar roles
const authorizeRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'No tienes permisos para acceder a este recurso'
      });
    }
    next();
  };
};

module.exports = {
  authenticateToken,
  authorizeRole
};