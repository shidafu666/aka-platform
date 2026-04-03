const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const Notification = require('../models/Notification');

// 获取当前用户的通知（仅未读，按时间倒序）
router.get('/', authenticate, async (req, res) => {
  try {
    const notifications = await Notification.find({ recipientAzureId: req.user.azureId, read: false })
      .sort({ createdAt: -1 })
      .limit(50);
    res.json(notifications);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// 将所有通知标记为已读（必须在 /:id/read 之前注册，避免被动态路由先匹配）
router.patch('/read-all', authenticate, async (req, res) => {
  try {
    await Notification.updateMany(
      { recipientAzureId: req.user.azureId, read: false },
      { read: true }
    );
    res.json({ message: 'All notifications marked as read' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// 将单条通知标记为已读
router.patch('/:id/read', authenticate, async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipientAzureId: req.user.azureId },
      { read: true },
      { new: true }
    );
    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }
    res.json(notification);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
