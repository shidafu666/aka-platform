const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { authenticate } = require('../middleware/auth');
const Redirect = require('../models/Redirect');
const ApprovalRecord = require('../models/ApprovalRecord');
const Notification = require('../models/Notification');
const User = require('../models/User');


/**
 * 辅助函数：验证项目所有者数量
 * @param {Array} owners - 所有者数组
 * @returns {boolean} - 是否符合要求
 */
const validateOwnerCount = (owners) => {
  return owners && owners.length >= 1;
};

/**
 * 辅助函数：验证所有者对象格式
 * @param {Array} owners - 所有者数组
 * @returns {boolean} - 每个元素是否包含 azureId, displayName, email
 */
const validateOwnerFormat = (owners) => {
  return owners.every(o => o.azureId && o.displayName && o.email);
};

/**
 * 辅助函数：验证目标URL格式
 * @param {string} url - 目标URL
 * @returns {boolean} - 是否符合格式要求
 */
const validateTargetUrl = (url) => {
  // 支持 https://、http:// 和自定义 scheme（如 weixin://）
  const urlRegex = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/.+/;
  return urlRegex.test(url);
};

/**
 * 辅助函数：检查用户是否是Redirect所有者
 */
const isRedirectOwner = (redirect, azureId) => {
  return redirect.owners.some(o => o.azureId === azureId);
};


/**
 * 创建Redirect
 */
router.post('/', authenticate, async (req, res) => {
  try {
    const { name, description, owners, shortName, targetUrl } = req.body;
    
    // 验证至少有一个所有者
    if (!validateOwnerCount(owners)) {
      return res.status(400).json({ message: 'Redirect must have at least one owner' });
    }
    
    // 验证所有者对象格式
    if (!validateOwnerFormat(owners)) {
      return res.status(400).json({ message: 'Each owner must have azureId, displayName, and email' });
    }
    
    // 验证targetUrl格式
    if (!validateTargetUrl(targetUrl)) {
      return res.status(400).json({ message: 'Target URL must be a valid URL (e.g. https://... or weixin://...)' });
    }
    
    // 检查shortName是否已经存在
    const existingRedirect = await Redirect.findOne({ shortName });
    if (existingRedirect) {
      return res.status(400).json({ message: 'Short name already exists' });
    }
    
    // 创建新Redirect（owners 已包含完整用户信息）
    const redirect = new Redirect({
      name,
      description,
      owners,
      shortName,
      targetUrl,
      status: 'pending'
    });
    
    await redirect.save();
    
    // 创建审批记录
    await ApprovalRecord.create({
      project: redirect._id,
      action: 'create',
      operator: req.user.azureId,
      previousStatus: null,
      newStatus: 'pending',
      comments: 'Redirect created'
    });

    // 通知所有管理员有新的 pending redirect 需要审批
    const admins = await User.find({ role: 'admin' }, 'azureId');
    if (admins.length > 0) {
      await Notification.insertMany(
        admins.map((admin) => ({
          recipientAzureId: admin.azureId,
          type: 'redirect_pending',
          message: `A new redirect "${redirect.name}" (/${redirect.shortName}) is pending your approval.`,
          redirectId: redirect._id,
          redirectName: redirect.name,
        }))
      );
    }
    
    res.status(201).json(redirect.toObject());
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

/**
 * 获取当前用户作为所有者的所有Redirect
 */
router.get('/', authenticate, async (req, res) => {
  try {
    const redirects = await Redirect.find({ 'owners.azureId': req.user.azureId })
      .sort({ 'stats.updatedAt': -1 });
    
    res.json(redirects);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

/**
 * 获取单个Redirect详情
 * @param {string} req.params.id - RedirectID
 */
router.get('/:id', authenticate, async (req, res) => {
  try {
    const redirect = await Redirect.findById(req.params.id);
    
    if (!redirect) {
      return res.status(404).json({ message: 'Redirect not found' });
    }
    
    // 验证用户是否有权限查看（必须是所有者或管理员）
    const isOwner = isRedirectOwner(redirect, req.user.azureId);
    const isAdmin = req.user.role === 'admin';
    
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Forbidden: You are not authorized to view this redirect' });
    }
    
    res.json(redirect.toObject());
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

/**
 * 更新Redirect
 * @param {string} req.params.id - RedirectID
 */
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { name, description, owners, shortName, targetUrl } = req.body;
    
    // 验证至少有一个所有者
    if (!validateOwnerCount(owners)) {
      return res.status(400).json({ message: 'Redirect must have at least one owner' });
    }
    
    // 验证所有者对象格式
    if (!validateOwnerFormat(owners)) {
      return res.status(400).json({ message: 'Each owner must have azureId, displayName, and email' });
    }
    
    // 验证targetUrl格式
    if (!validateTargetUrl(targetUrl)) {
      return res.status(400).json({ message: 'Target URL must be a valid URL (e.g. https://... or weixin://...)' });
    }
    
    // 查找Redirect
    const redirect = await Redirect.findById(req.params.id);
    
    if (!redirect) {
      return res.status(404).json({ message: 'Redirect not found' });
    }
    
    // 检查shortName是否已经被其他Redirect使用
    if (shortName !== redirect.shortName) {
      const existingRedirect = await Redirect.findOne({ shortName });
      if (existingRedirect) {
        return res.status(400).json({ message: 'Short name already exists' });
      }
    }
    
    // 验证用户是否有权限更新（必须是所有者）
    if (!isRedirectOwner(redirect, req.user.azureId)) {
      return res.status(403).json({ message: 'Forbidden: You are not an owner of this redirect' });
    }
    
    // 保存旧状态
    const previousStatus = redirect.status;
    
    // 更新Redirect（owners 已包含完整用户信息）
    redirect.name = name;
    redirect.description = description;
    redirect.owners = owners;
    redirect.shortName = shortName;
    redirect.targetUrl = targetUrl;
    redirect.status = 'pending';
    redirect.stats.updatedAt = Date.now();
    
    await redirect.save();
    
    // 创建审批记录
    await ApprovalRecord.create({
      project: redirect._id,
      action: 'update',
      operator: req.user.azureId,
      previousStatus,
      newStatus: 'pending',
      comments: 'Redirect updated'
    });

    // 通知所有管理员有 redirect 更新需要重新审批
    const admins = await User.find({ role: 'admin' }, 'azureId');
    if (admins.length > 0) {
      await Notification.insertMany(
        admins.map((admin) => ({
          recipientAzureId: admin.azureId,
          type: 'redirect_pending',
          message: `Redirect "${redirect.name}" (/${redirect.shortName}) has been updated and is pending your approval.`,
          redirectId: redirect._id,
          redirectName: redirect.name,
        }))
      );
    }

    res.json(redirect.toObject());
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

/**
 * 删除Redirect
 * @param {string} req.params.id - RedirectID
 */
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    
    // 确保ID是有效的ObjectId
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid redirect ID' });
    }
    
    // 查找Redirect
    const redirect = await Redirect.findById(id);
    
    if (!redirect) {
      return res.status(404).json({ message: 'Redirect not found' });
    }
    
    // 验证用户是否有权限删除（必须是所有者或管理员）
    const isOwner = isRedirectOwner(redirect, req.user.azureId);
    const isAdmin = req.user.role === 'admin';
    
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Forbidden: You are not authorized to delete this redirect' });
    }
    
    // 删除Redirect
    const deleteResult = await Redirect.deleteOne({ _id: id });
    
    if (deleteResult.deletedCount === 0) {
      return res.status(500).json({ message: 'Failed to delete redirect' });
    }
    
    // 创建审批记录
    await ApprovalRecord.create({
      project: id,
      action: 'delete',
      operator: req.user.azureId,
      previousStatus: redirect.status,
      newStatus: null,
      comments: 'Redirect deleted'
    });
    
    res.json({ message: 'Redirect deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;