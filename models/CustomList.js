const mongoose = require('mongoose');

const customListSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'El nombre de la colección es obligatorio'],
    trim: true,
  },
  description: {
    type: String,
    trim: true,
    default: '',
  },
  animeMalIds: {
    type: [Number],
    default: [],
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const CustomList = mongoose.model('CustomList', customListSchema);

module.exports = CustomList;
