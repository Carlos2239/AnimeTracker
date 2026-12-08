require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
require('./config/supabase');

const animesRouter = require('./routes/animes');
const watchLogsRouter = require('./routes/watchLogs');
const reviewsRouter = require('./routes/reviews');
const customListsRouter = require('./routes/customLists');
const integrationRouter = require('./routes/integration');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Rutas API (Supabase SQL + MongoDB NoSQL + Integración Híbrida)
app.use('/api/animes', animesRouter);
app.use('/api/watch-logs', watchLogsRouter);
app.use('/api/reviews', reviewsRouter);
app.use('/api/custom-lists', customListsRouter);
app.use('/api/integration', integrationRouter);

// Manejo de rutas API no encontradas
app.use('/api/*', (req, res) => {
  res.status(404).json({ message: 'Ruta de API no encontrada.' });
});

// Fallback al frontend
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Iniciar conexión a MongoDB y servidor
const startServer = async () => {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`AnimeVault (Híbrido Supabase + MongoDB) ejecutándose en http://localhost:${PORT}`);
    console.log('Rutas API montadas:');
    console.log('  - /api/animes');
    console.log('  - /api/watch-logs');
    console.log('  - /api/reviews');
    console.log('  - /api/custom-lists');
    console.log('  - /api/integration');
  });
};

startServer();
