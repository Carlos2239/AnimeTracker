require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const animesRouter = require('./routes/animes');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Rutas API
app.use('/api/animes', animesRouter);

// Manejo de rutas API no encontradas
app.use('/api/*', (req, res) => {
  res.status(404).json({ message: 'Ruta de API no encontrada.' });
});

// Fallback al frontend
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Iniciar conexión a DB y servidor
const startServer = async () => {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`AnimeVault ejecutándose en http://localhost:${PORT}`);
  });
};

startServer();
