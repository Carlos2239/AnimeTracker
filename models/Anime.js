const mongoose = require('mongoose');

const ALLOWED_STATUSES = ['Viendo', 'Visto', 'Por ver', 'Dropeado'];
const ALLOWED_TIERS = ['Sin asignar', 'S', 'A', 'B', 'C', 'D'];

const animeSchema = new mongoose.Schema({
  mal_id: {
    type: Number,
    required: [true, 'El mal_id es obligatorio'],
    unique: true,
  },
  title: {
    type: String,
    required: [true, 'El título es obligatorio'],
    trim: true,
  },
  image_url: {
    type: String,
    required: [true, 'La URL de la imagen es obligatoria'],
    trim: true,
  },
  episodes: {
    type: Number,
    default: 0,
    min: 0,
  },
  status: {
    type: String,
    required: [true, 'El estado es obligatorio'],
    enum: {
      values: ALLOWED_STATUSES,
      message: 'Estado no válido. Debe ser: Viendo, Visto, Por ver o Dropeado',
    },
  },
  isFavorite: {
    type: Boolean,
    default: false,
  },
  tier: {
    type: String,
    default: 'Sin asignar',
    enum: {
      values: ALLOWED_TIERS,
      message: 'Tier no válido. Debe ser: Sin asignar, S, A, B, C o D',
    },
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// Regla de negocio: solo los animes en estado "Visto" pueden ser favoritos
animeSchema.pre('save', function (next) {
  if (this.status !== 'Visto') {
    this.isFavorite = false;
  }
  this.updatedAt = Date.now();
  next();
});

const Anime = mongoose.model('Anime', animeSchema);

module.exports = {
  Anime,
  ALLOWED_STATUSES,
  ALLOWED_TIERS,
};
