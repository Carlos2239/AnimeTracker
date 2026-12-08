const express = require('express');
const supabase = require('../config/supabase');

const router = express.Router();

// GET /api/watch-logs - Listar todos los registros de episodios
router.get('/', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('watch_logs')
      .select('*')
      .order('episode_number', { ascending: true });

    if (error) {
      return res.status(500).json({ message: 'Error al obtener los registros de episodios.', error: error.message });
    }

    res.json(data || []);
  } catch (error) {
    res.status(500).json({ message: 'Error al obtener los registros de episodios.', error: error.message });
  }
});

// GET /api/watch-logs/:animeId - Listar episodios registrados de un anime
router.get('/:animeId', async (req, res) => {
  try {
    const { animeId } = req.params;

    const { data, error } = await supabase
      .from('watch_logs')
      .select('*')
      .eq('anime_id', animeId)
      .order('episode_number', { ascending: true });

    if (error) {
      return res.status(500).json({ message: 'Error al obtener los registros de episodios.', error: error.message });
    }

    res.json(data || []);
  } catch (error) {
    res.status(500).json({ message: 'Error al obtener los registros de episodios.', error: error.message });
  }
});

// POST /api/watch-logs - Insertar un nuevo episodio visto
router.post('/', async (req, res) => {
  try {
    const { anime_id, episode_number, rating, note } = req.body;

    if (!anime_id || episode_number === undefined || episode_number === null) {
      return res.status(400).json({
        message: 'Los campos anime_id y episode_number son obligatorios.',
      });
    }

    const epNum = Number(episode_number);
    if (!Number.isFinite(epNum) || epNum < 1) {
      return res.status(400).json({ message: 'El número de episodio debe ser mayor o igual a 1.' });
    }

    let parsedRating = null;
    if (rating !== undefined && rating !== null && rating !== '') {
      parsedRating = Number(rating);
      if (!Number.isFinite(parsedRating) || parsedRating < 1 || parsedRating > 10) {
        return res.status(400).json({ message: 'La calificación debe estar entre 1 y 10.' });
      }
    }

    const { data, error } = await supabase
      .from('watch_logs')
      .insert({
        anime_id,
        episode_number: epNum,
        rating: parsedRating,
        note: note ? String(note).trim() : '',
      })
      .select()
      .single();

    if (error) {
      return res.status(500).json({ message: 'Error al registrar el episodio.', error: error.message });
    }

    res.status(201).json(data);
  } catch (error) {
    res.status(500).json({ message: 'Error al registrar el episodio.', error: error.message });
  }
});

// PUT /api/watch-logs/:id - Editar calificación o nota de un episodio
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { episode_number, rating, note } = req.body;

    const updates = {};
    if (episode_number !== undefined) {
      const epNum = Number(episode_number);
      if (!Number.isFinite(epNum) || epNum < 1) {
        return res.status(400).json({ message: 'El número de episodio debe ser mayor o igual a 1.' });
      }
      updates.episode_number = epNum;
    }

    if (rating !== undefined) {
      if (rating === null || rating === '') {
        updates.rating = null;
      } else {
        const parsedRating = Number(rating);
        if (!Number.isFinite(parsedRating) || parsedRating < 1 || parsedRating > 10) {
          return res.status(400).json({ message: 'La calificación debe estar entre 1 y 10.' });
        }
        updates.rating = parsedRating;
      }
    }

    if (note !== undefined) {
      updates.note = String(note).trim();
    }

    const { data, error } = await supabase
      .from('watch_logs')
      .update(updates)
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error) {
      return res.status(500).json({ message: 'Error al actualizar el episodio.', error: error.message });
    }

    if (!data) {
      return res.status(404).json({ message: 'Registro de episodio no encontrado.' });
    }

    res.json(data);
  } catch (error) {
    res.status(500).json({ message: 'Error al actualizar el episodio.', error: error.message });
  }
});

// DELETE /api/watch-logs/:id - Eliminar un registro de episodio
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const { data, error } = await supabase
      .from('watch_logs')
      .delete()
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error) {
      return res.status(500).json({ message: 'Error al eliminar el registro.', error: error.message });
    }

    if (!data) {
      return res.status(404).json({ message: 'Registro de episodio no encontrado.' });
    }

    res.json({ message: 'Registro eliminado correctamente.', id: data.id });
  } catch (error) {
    res.status(500).json({ message: 'Error al eliminar el registro.', error: error.message });
  }
});

module.exports = router;
