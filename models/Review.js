const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  mal_id: {
    type: Number,
    required: [true, 'El mal_id es obligatorio'],
  },
  animeTitle: {
    type: String,
    trim: true,
    default: '',
  },
  opinion: {
    type: String,
    trim: true,
    default: '',
  },
  tags: {
    type: [String],
    default: [],
  },
  hasSpoilers: {
    type: Boolean,
    default: false,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

reviewSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

const Review = mongoose.model('Review', reviewSchema);

module.exports = Review;
