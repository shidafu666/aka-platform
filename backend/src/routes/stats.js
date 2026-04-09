const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const Redirect = require('../models/Redirect');
const AccessLog = require('../models/AccessLog');

const parseDays = (days, fallback = 30) => {
  const parsed = parseInt(days, 10);
  if (Number.isNaN(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, 3650);
};

// 获取Redirect创建趋势
router.get('/trends/redirects', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(endDate.getDate() - parseInt(days));
    
    // 按天分组统计Redirect创建数量
    const trends = await Redirect.aggregate([
      {
        $match: {
          'stats.createdAt': {
            $gte: startDate,
            $lte: endDate
          }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$stats.createdAt'
            }
          },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);
    
    res.json(trends);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// 获取跳转访问量趋势
router.get('/trends/clicks', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(endDate.getDate() - parseInt(days));
    
    // 按天分组统计访问量
    const trends = await AccessLog.aggregate([
      {
        $match: {
          accessedAt: {
            $gte: startDate,
            $lte: endDate
          }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$accessedAt'
            }
          },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);
    
    res.json(trends);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// 获取Top 10热门短链接
router.get('/top/short-urls', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const days = parseDays(req.query.days);
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(endDate.getDate() - days);

    const redirectCollection = Redirect.collection.name;
    
    // 统计短链接点击量
    const topShortUrls = await AccessLog.aggregate([
      {
        $match: {
          accessedAt: {
            $gte: startDate,
            $lte: endDate
          }
        }
      },
      {
        $group: {
          _id: '$project',
          clickCount: { $sum: 1 }
        }
      },
      {
        $sort: { clickCount: -1 }
      },
      {
        $limit: 10
      },
      {
        $lookup: {
          from: redirectCollection,
          localField: '_id',
          foreignField: '_id',
          as: 'projectInfo'
        }
      },
      {
        $unwind: '$projectInfo'
      },
      {
        $group: {
          _id: '$projectInfo._id',
          shortName: { $first: '$projectInfo.shortName' },
          targetUrl: { $first: '$projectInfo.targetUrl' },
          clickCount: { $first: '$clickCount' }
        }
      },
      {
        $project: {
          _id: 0,
          projectId: '$_id',
          shortName: 1,
          targetUrl: 1,
          clickCount: 1
        }
      },
      {
        $sort: { clickCount: -1, shortName: 1 }
      }
    ]);

    // 当最近 days 天访问日志较少时，用 Redirect 累计点击量补齐到最多 10 条
    if (topShortUrls.length < 10) {
      const existingProjectIds = topShortUrls
        .map((item) => item.projectId)
        .filter(Boolean);

      const fallbackShortUrls = await Redirect.find({
        _id: { $nin: existingProjectIds },
        'stats.clickCount': { $gt: 0 }
      })
        .sort({ 'stats.clickCount': -1, shortName: 1 })
        .limit(10 - topShortUrls.length)
        .select({ shortName: 1, targetUrl: 1, 'stats.clickCount': 1 })
        .lean();

      topShortUrls.push(
        ...fallbackShortUrls.map((item) => ({
          projectId: item._id,
          shortName: item.shortName,
          targetUrl: item.targetUrl,
          clickCount: item.stats?.clickCount || 0,
        }))
      );
    }
    
    res.json(topShortUrls);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// 获取Top用户
router.get('/top/users', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const days = parseDays(req.query.days);
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(endDate.getDate() - days);

    const usersCollection = Redirect.db.model('User').collection.name;
    
    // 统计用户创建的Redirect数量
    const topUsers = await Redirect.aggregate([
      {
        $match: {
          $expr: {
            $and: [
              { $gte: [{ $ifNull: ['$stats.createdAt', '$createdAt'] }, startDate] },
              { $lte: [{ $ifNull: ['$stats.createdAt', '$createdAt'] }, endDate] }
            ]
          }
        }
      },
      {
        $unwind: { path: '$owners', preserveNullAndEmptyArrays: true }
      },
      {
        $addFields: {
          ownerAzureId: {
            $switch: {
              branches: [
                {
                  case: { $eq: [{ $type: '$owners' }, 'object'] },
                  then: '$owners.azureId'
                },
                {
                  case: { $eq: [{ $type: '$owners' }, 'string'] },
                  then: '$owners'
                }
              ],
              default: null
            }
          },
          ownerDisplayName: {
            $cond: [{ $eq: [{ $type: '$owners' }, 'object'] }, '$owners.displayName', null]
          },
          ownerEmail: {
            $cond: [{ $eq: [{ $type: '$owners' }, 'object'] }, '$owners.email', null]
          }
        }
      },
      {
        $match: {
          ownerAzureId: { $exists: true, $nin: [null, ''] }
        }
      },
      {
        $group: {
          _id: '$ownerAzureId',
          ownerDisplayName: { $first: '$ownerDisplayName' },
          ownerEmail: { $first: '$ownerEmail' },
          projectCount: { $sum: 1 }
        }
      },
      {
        $lookup: {
          from: usersCollection,
          localField: '_id',
          foreignField: 'azureId',
          as: 'userInfo'
        }
      },
      {
        $unwind: {
          path: '$userInfo',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $project: {
          _id: 0,
          azureId: '$_id',
          displayName: {
            $ifNull: ['$userInfo.displayName', { $ifNull: ['$ownerDisplayName', 'Unknown User'] }]
          },
          email: {
            $ifNull: ['$userInfo.email', { $ifNull: ['$ownerEmail', 'unknown@example.com'] }]
          },
          projectCount: 1
        }
      },
      {
        $sort: { projectCount: -1 }
      },
      {
        $limit: 10
      }
    ]);
    
    res.json(topUsers);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;