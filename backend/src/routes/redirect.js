const express = require('express');
const router = express.Router();
const Redirect = require('../models/Redirect');
const AccessLog = require('../models/AccessLog');
const fs = require('fs');
const path = require('path');

// 发送404 HTML页面的辅助函数
const send404Page = (res) => {
  const htmlPath = path.join(__dirname, '../views/404.html');
  fs.readFile(htmlPath, (err, data) => {
    if (err) {
      return res.status(404).json({ message: 'Short URL not found' });
    }
    res.status(404).set('Content-Type', 'text/html').send(data);
  });
};

// 将短链上的 query 参数合并到目标 URL
const buildRedirectUrl = (targetUrl, incomingQuery) => {
  // 没有额外 query，直接返回原始目标
  if (!incomingQuery || Object.keys(incomingQuery).length === 0) {
    return targetUrl;
  }

  try {
    const url = new URL(targetUrl);
    for (const [key, value] of Object.entries(incomingQuery)) {
      url.searchParams.append(key, value);
    }
    return url.toString();
  } catch {
    // 自定义 scheme（如 weixin://）无法被 URL 解析，手动拼接 query
    const qs = new URLSearchParams(incomingQuery).toString();
    return targetUrl + (targetUrl.includes('?') ? '&' : '?') + qs;
  }
};

// 重定向到目标URL
router.get('/*', async (req, res) => {
  try {
    // 从请求路径中提取短链接，去除开头的斜杠
    const shortName = req.path.slice(1);
    
    // 如果短链接为空，返回404
    if (!shortName) {
      send404Page(res);
      return;
    }
    
    // 查找Redirect
    const redirect = await Redirect.findOne({ shortName });
    
    if (!redirect) {
      send404Page(res);
      return;
    }
    
    // 检查Redirect是否已生效
    if (redirect.status !== 'approved') {
      send404Page(res);
      return;
    }
    
    // 增加点击计数
    redirect.stats.clickCount += 1;
    await redirect.save();
    
    // 创建访问日志
    await AccessLog.create({
      project: redirect._id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      referrer: req.headers['referer'] || req.headers['referrer']
    });
    
    // 合并短链上的 query 参数到目标 URL，然后重定向
    const redirectUrl = buildRedirectUrl(redirect.targetUrl, req.query);
    res.redirect(redirectUrl);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;