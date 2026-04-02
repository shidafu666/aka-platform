const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { authenticate } = require('../middleware/auth');
const Project = require('../models/Project');
const ApprovalRecord = require('../models/ApprovalRecord');


/**
 * 辅助函数：验证项目所有者数量
 * @param {Array} owners - 所有者数组
 * @returns {boolean} - 是否符合要求
 */
const validateOwnerCount = (owners) => {
  return owners && owners.length >= 2;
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
 * 辅助函数：检查用户是否是项目所有者
 */
const isProjectOwner = (project, azureId) => {
  return project.owners.some(o => o.azureId === azureId);
};


/**
 * 创建项目
 */
router.post('/', authenticate, async (req, res) => {
  try {
    const { name, description, owners, shortName, targetUrl } = req.body;
    
    // 验证至少有两个所有者
    if (!validateOwnerCount(owners)) {
      return res.status(400).json({ message: 'Project must have at least two owners' });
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
    const existingProject = await Project.findOne({ shortName });
    if (existingProject) {
      return res.status(400).json({ message: 'Short name already exists' });
    }
    
    // 创建新项目（owners 已包含完整用户信息）
    const project = new Project({
      name,
      description,
      owners,
      shortName,
      targetUrl,
      status: 'pending'
    });
    
    await project.save();
    
    // 创建审批记录
    await ApprovalRecord.create({
      project: project._id,
      action: 'create',
      operator: req.user.azureId,
      previousStatus: null,
      newStatus: 'pending',
      comments: 'Project created'
    });
    
    res.status(201).json(project.toObject());
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

/**
 * 获取当前用户作为所有者的所有项目
 */
router.get('/', authenticate, async (req, res) => {
  try {
    const projects = await Project.find({ 'owners.azureId': req.user.azureId })
      .sort({ 'stats.updatedAt': -1 });
    
    res.json(projects);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

/**
 * 获取单个项目详情
 * @param {string} req.params.id - 项目ID
 */
router.get('/:id', authenticate, async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }
    
    // 验证用户是否有权限查看（必须是所有者或管理员）
    const isOwner = isProjectOwner(project, req.user.azureId);
    const isAdmin = req.user.role === 'admin';
    
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Forbidden: You are not authorized to view this project' });
    }
    
    res.json(project.toObject());
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

/**
 * 更新项目
 * @param {string} req.params.id - 项目ID
 */
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { name, description, owners, shortName, targetUrl } = req.body;
    
    // 验证至少有两个所有者
    if (!validateOwnerCount(owners)) {
      return res.status(400).json({ message: 'Project must have at least two owners' });
    }
    
    // 验证所有者对象格式
    if (!validateOwnerFormat(owners)) {
      return res.status(400).json({ message: 'Each owner must have azureId, displayName, and email' });
    }
    
    // 验证targetUrl格式
    if (!validateTargetUrl(targetUrl)) {
      return res.status(400).json({ message: 'Target URL must be a valid URL (e.g. https://... or weixin://...)' });
    }
    
    // 查找项目
    const project = await Project.findById(req.params.id);
    
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }
    
    // 检查shortName是否已经被其他项目使用
    if (shortName !== project.shortName) {
      const existingProject = await Project.findOne({ shortName });
      if (existingProject) {
        return res.status(400).json({ message: 'Short name already exists' });
      }
    }
    
    // 验证用户是否有权限更新（必须是所有者）
    if (!isProjectOwner(project, req.user.azureId)) {
      return res.status(403).json({ message: 'Forbidden: You are not an owner of this project' });
    }
    
    // 保存旧状态
    const previousStatus = project.status;
    
    // 更新项目（owners 已包含完整用户信息）
    project.name = name;
    project.description = description;
    project.owners = owners;
    project.shortName = shortName;
    project.targetUrl = targetUrl;
    project.status = 'pending';
    project.stats.updatedAt = Date.now();
    
    await project.save();
    
    // 创建审批记录
    await ApprovalRecord.create({
      project: project._id,
      action: 'update',
      operator: req.user.azureId,
      previousStatus,
      newStatus: 'pending',
      comments: 'Project updated'
    });
    
    res.json(project.toObject());
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

/**
 * 删除项目
 * @param {string} req.params.id - 项目ID
 */
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    
    // 确保ID是有效的ObjectId
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid project ID' });
    }
    
    // 查找项目
    const project = await Project.findById(id);
    
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }
    
    // 验证用户是否有权限删除（必须是所有者或管理员）
    const isOwner = isProjectOwner(project, req.user.azureId);
    const isAdmin = req.user.role === 'admin';
    
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Forbidden: You are not authorized to delete this project' });
    }
    
    // 删除项目
    const deleteResult = await Project.deleteOne({ _id: id });
    
    if (deleteResult.deletedCount === 0) {
      return res.status(500).json({ message: 'Failed to delete project' });
    }
    
    // 创建审批记录
    await ApprovalRecord.create({
      project: id,
      action: 'delete',
      operator: req.user.azureId,
      previousStatus: project.status,
      newStatus: null,
      comments: 'Project deleted'
    });
    
    res.json({ message: 'Project deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;