const express = require('express');
const supabase = require('../config/supabase');
const Review = require('../models/Review');
const CustomList = require('../models/CustomList');

const router = express.Router();

// GET /api/integration/anime-full/:malId - Consulta híbrida simultánea Supabase (SQL) + MongoDB (NoSQL)
router.get('/anime-full/:malId', async (req, res) => {
  try {
    const malId = Number(req.params.malId);
    if (!Number.isFinite(malId)) {
      return res.status(400).json({ message: 'malId inválido.' });
    }

    const [supabaseAnimeRes, mongoReviews, mongoCustomLists] = await Promise.all([
      supabase.from('animes').select('*').eq('mal_id', malId).maybeSingle(),
      Review.find({ mal_id: malId }).sort({ updatedAt: -1 }),
      CustomList.find({ animeMalIds: malId }).sort({ createdAt: -1 }),
    ]);

    if (supabaseAnimeRes.error) {
      return res.status(500).json({
        message: 'Error al consultar Supabase.',
        error: supabaseAnimeRes.error.message,
      });
    }

    const anime = supabaseAnimeRes.data || null;
    let watchLogs = [];

    if (anime) {
      const { data: logsData, error: logsError } = await supabase
        .from('watch_logs')
        .select('*')
        .eq('anime_id', anime.id)
        .order('episode_number', { ascending: true });

      if (logsError) {
        return res.status(500).json({
          message: 'Error al consultar watch_logs en Supabase.',
          error: logsError.message,
        });
      }
      watchLogs = logsData || [];
    }

    res.json({
      mal_id: malId,
      source_sql: 'Supabase PostgreSQL',
      source_nosql: 'MongoDB Atlas',
      sql_data: {
        anime,
        watch_logs: watchLogs,
      },
      nosql_data: {
        reviews: mongoReviews,
        custom_lists: mongoCustomLists,
      },
    });
  } catch (error) {
    res.status(500).json({
      message: 'Error en la consulta híbrida.',
      error: error.message,
    });
  }
});

module.exports = router;
