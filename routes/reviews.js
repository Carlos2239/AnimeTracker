const express = require('express');
const mongoose = require('mongoose');
const Review = require('../models/Review');

const router = express.Router();

const normalizeTags = (tags) => {
  if (Array.isArray(tags)) {
    return tags.map((t) => String(t).trim()).filter(Boolean);
  }
  if (typeof tags === 'string') {
    return tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
  }
  return [];
};

// GET /api/reviews - Listar todas las reseñas (opcionalmente filtrar por mal_id)
router.get('/', async (req, res) => {
  try {
    const filter = {};
    if (req.query.mal_id) {
      filter.mal_id = Number(req.query.mal_id);
    }
    const reviews = await Review.find(filter).sort({ updatedAt: -1 });
    res.json(reviews);
  } catch (error) {
    res.status(500).json({ message: 'Error al obtener las reseñas.', error: error.message });
  }
});

// POST /api/reviews - Crear una nueva reseña
router.post('/', async (req, res) => {
  try {
    const { mal_id, animeTitle, opinion, tags, hasSpoilers } = req.body;

    if (!mal_id) {
      return res.status(400).json({ message: 'El campo mal_id es obligatorio.' });
    }

    const review = new Review({
      mal_id: Number(mal_id),
      animeTitle: animeTitle ? String(animeTitle).trim() : '',
      opinion: opinion ? String(opinion).trim() : '',
      tags: normalizeTags(tags),
      hasSpoilers: Boolean(hasSpoilers),
    });

    const saved = await review.save();
    res.status(201).json(saved);
  } catch (error) {
    res.status(500).json({ message: 'Error al guardar la reseña.', error: error.message });
  }
});

// PUT /api/reviews/:id - Actualizar una reseña
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'ID de reseña no válido.' });
    }

    const review = await Review.findById(id);
    if (!review) {
      return res.status(404).json({ message: 'Reseña no encontrada.' });
    }

    const { animeTitle, opinion, tags, hasSpoilers } = req.body;
    if (animeTitle !== undefined) review.animeTitle = String(animeTitle).trim();
    if (opinion !== undefined) review.opinion = String(opinion).trim();
    if (tags !== undefined) review.tags = normalizeTags(tags);
    if (hasSpoilers !== undefined) review.hasSpoilers = Boolean(hasSpoilers);
    review.updatedAt = Date.now();

    const updated = await review.save();
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: 'Error al actualizar la reseña.', error: error.message });
  }
});

// DELETE /api/reviews/:id - Eliminar una reseña
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'ID de reseña no válido.' });
    }

    const deleted = await Review.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Reseña no encontrada.' });
    }

    res.json({ message: 'Reseña eliminada correctamente.', id: deleted._id });
  } catch (error) {
    res.status(500).json({ message: 'Error al eliminar la reseña.', error: error.message });
  }
});

module.exports = router;
