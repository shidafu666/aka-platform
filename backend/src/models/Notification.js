const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  recipientAzureId: {
    type: String,
    required: true,
    index: true,
  },
  type: {
    type: String,
    enum: ['redirect_approved', 'redirect_rejected', 'redirect_pending'],
    required: true,
  },
  message: {
    type: String,
    required: true,
  },
  redirectId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Redirect',
  },
  redirectName: {
    type: String,
  },
  read: {
    type: Boolean,
    default: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('Notification', notificationSchema);
