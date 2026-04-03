const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const Redirect = require('../models/Redirect');
const User = require('../models/User');
const ApprovalRecord = require('../models/ApprovalRecord');
const createCsvWriter = require('csv-writer').createObjectCsvWriter;
const { pipeline } = require('stream');
const Notification = require('../models/Notification');


// 审批Redirect
router.put('/approve/:id', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const { status, comments } = req.body;
    
    // 查找Redirect
    const redirect = await Redirect.findById(req.params.id);
    
    if (!redirect) {
      return res.status(404).json({ message: 'Redirect not found' });
    }
    
    // 验证状态
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Status must be either approved or rejected' });
    }
    
    // 保存旧状态
    const previousStatus = redirect.status;
    
    // 更新Redirect状态（审批者信息从 req.user 获取）
    redirect.status = status;
    redirect.approvalInfo = {
      approver: {
        azureId: req.user.azureId,
        displayName: req.user.displayName,
        email: req.user.email
      },
      approvedAt: Date.now(),
      comments
    };
    
    await redirect.save();
    
    // 创建审批记录
    await ApprovalRecord.create({
      project: redirect._id,
      action: status === 'approved' ? 'approve' : 'reject',
      operator: req.user.azureId,
      previousStatus,
      newStatus: status,
      comments
    });

    // 通知 redirect 的所有 owners
    const notificationType = status === 'approved' ? 'redirect_approved' : 'redirect_rejected';
    const notificationMessage = status === 'approved'
      ? `Your redirect "${redirect.name}" has been approved.`
      : `Your redirect "${redirect.name}" has been rejected.${
          comments ? ` Reason: ${comments}` : ''
        }`;
    await Notification.insertMany(
      redirect.owners.map((owner) => ({
        recipientAzureId: owner.azureId,
        type: notificationType,
        message: notificationMessage,
        redirectId: redirect._id,
        redirectName: redirect.name,
      }))
    );
    
    res.json(redirect);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// 查询所有Redirect（管理员）
router.get('/redirects', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const { search, status, page = 1, limit = 10 } = req.query;
    const skip = (page - 1) * limit;
    
    // 构建查询条件
    const query = {};
    
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { shortName: { $regex: search, $options: 'i' } },
        { targetUrl: { $regex: search, $options: 'i' } }
      ];
    }
    
    if (status && status !== 'all') {
      query.status = status;
    }
    
    // 执行查询（owners 和 approver 信息已存储在文档中，无需额外解析）
    const redirects = await Redirect.find(query)
      .sort({ 'stats.updatedAt': -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    // 获取总数
    const total = await Redirect.countDocuments(query);
    
    res.json({ projects: redirects, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// 导出所有Redirect为CSV
router.get('/export/csv', authenticate, authorize(['admin']), async (req, res) => {
  try {
    // 获取所有Redirect（owners 和 approver 信息已存储在文档中）
    const redirects = await Redirect.find({});
    
    // CSV配置
    const csvWriter = createCsvWriter({
      header: [
        { id: 'name', title: 'Redirect Name' },
        { id: 'description', title: 'Description' },
        { id: 'shortName', title: 'Short URL' },
        { id: 'targetUrl', title: 'Target URL' },
        { id: 'status', title: 'Status' },
        { id: 'owners', title: 'Owners' },
        { id: 'createdAt', title: 'Created At' },
        { id: 'updatedAt', title: 'Updated At' },
        { id: 'approver', title: 'Approver' },
        { id: 'approvedAt', title: 'Approved At' },
        { id: 'clickCount', title: 'Click Count' }
      ]
    });
    
    // 转换数据
    const csvData = redirects.map(redirect => ({
      name: redirect.name,
      description: redirect.description,
      shortName: redirect.shortName,
      targetUrl: redirect.targetUrl,
      status: redirect.status,
      owners: redirect.owners.map(o => `${o.displayName} (${o.email})`).join(', '),
      createdAt: redirect.stats.createdAt.toISOString(),
      updatedAt: redirect.stats.updatedAt.toISOString(),
      approver: redirect.approvalInfo?.approver?.displayName || '',
      approvedAt: redirect.approvalInfo?.approvedAt ? new Date(redirect.approvalInfo.approvedAt).toISOString() : '',
      clickCount: redirect.stats.clickCount
    }));
    
    // 设置响应头
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="aka-redirects-${new Date().toISOString().split('T')[0]}.csv"`);
    
    // 写入CSV
    const csvStream = csvWriter.createCsvStreamWriter(res);
    await pipeline(
      require('stream').Readable.from(csvData),
      csvStream
    );
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;