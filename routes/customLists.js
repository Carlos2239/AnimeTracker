const express = require('express');
const mongoose = require('mongoose');
const CustomList = require('../models/CustomList');

const router = express.Router();

const normalizeMalIds = (ids) => {
  if (!Array.isArray(ids)) return [];
  return Array.from(new Set(ids.map((n) => Number(n)).filter((n) => Number.isFinite(n))));
};

// GET /api/custom-lists - Obtener todas las colecciones personalizadas
router.get('/', async (req, res) => {
  try {
    const lists = await CustomList.find().sort({ createdAt: -1 });
    res.json(lists);
  } catch (error) {
    res.status(500).json({ message: 'Error al obtener las colecciones.', error: error.message });
  }
});

// POST /api/custom-lists - Crear una colección personalizada
router.post('/', async (req, res) => {
  try {
    const { name, description, animeMalIds } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'El nombre de la colección es obligatorio.' });
    }

    const customList = new CustomList({
      name: String(name).trim(),
      description: description ? String(description).trim() : '',
      animeMalIds: normalizeMalIds(animeMalIds),
    });

    const saved = await customList.save();
    res.status(201).json(saved);
  } catch (error) {
    res.status(500).json({ message: 'Error al crear la colección.', error: error.message });
  }
});

// PUT /api/custom-lists/:id - Editar colección o agregar/quitar animes
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'ID de colección no válido.' });
    }

    const customList = await CustomList.findById(id);
    if (!customList) {
      return res.status(404).json({ message: 'Colección no encontrada.' });
    }

    const { name, description, animeMalIds, addMalId, removeMalId } = req.body;

    if (name !== undefined) {
      if (!String(name).trim()) {
        return res.status(400).json({ message: 'El nombre no puede estar vacío.' });
      }
      customList.name = String(name).trim();
    }

    if (description !== undefined) {
      customList.description = String(description).trim();
    }

    if (animeMalIds !== undefined) {
      customList.animeMalIds = normalizeMalIds(animeMalIds);
    }

    if (addMalId !== undefined) {
      const num = Number(addMalId);
      if (Number.isFinite(num) && !customList.animeMalIds.includes(num)) {
        customList.animeMalIds.push(num);
      }
    }

    if (removeMalId !== undefined) {
      const num = Number(removeMalId);
      customList.animeMalIds = customList.animeMalIds.filter((item) => item !== num);
    }

    const updated = await customList.save();
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: 'Error al actualizar la colección.', error: error.message });
  }
});

// DELETE /api/custom-lists/:id - Eliminar una colección personalizada
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'ID de colección no válido.' });
    }

    const deleted = await CustomList.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Colección no encontrada.' });
    }

    res.json({ message: 'Colección eliminada correctamente.', id: deleted._id });
  } catch (error) {
    res.status(500).json({ message: 'Error al eliminar la colección.', error: error.message });
  }
});

module.exports = router;
