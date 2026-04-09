import React, { useState, useEffect, useRef } from 'react';
import { Card, Statistic, Row, Col, Progress, List, Tag, Grid } from 'antd';
import { CopyOutlined, CheckCircleOutlined, ClockCircleOutlined, CloseCircleOutlined } from '@ant-design/icons';
import { api } from '../services/api';

const { useBreakpoint } = Grid;

const Dashboard = () => {
  const screens = useBreakpoint();
  const isMobile = !screens.md;
  const [stats, setStats] = useState({
    totalRedirects: 0,
    pendingRedirects: 0,
    approvedRedirects: 0,
    rejectedRedirects: 0
  });
  const [recentRedirects, setRecentRedirects] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // 使用useRef确保API请求只执行一次
  const fetchStatsRef = useRef(false);

  useEffect(() => {
    // 获取用户项目统计
    const fetchStats = async () => {
      try {
        const response = await api.getRedirects();
        const redirects = response.data;
        
        // 统计Redirect状态
        const total = redirects.length;
        const pending = redirects.filter(p => p.status === 'pending').length;
        const approved = redirects.filter(p => p.status === 'approved').length;
        const rejected = redirects.filter(p => p.status === 'rejected').length;

        setStats({
          totalRedirects: total,
          pendingRedirects: pending,
          approvedRedirects: approved,
          rejectedRedirects: rejected
        });

        // 获取最近的5个Redirect
        const sortedRedirects = [...redirects].sort((a, b) => 
          new Date(b.createdAt) - new Date(a.createdAt)
        ).slice(0, 5);

        setRecentRedirects(sortedRedirects);
      } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };
    
    // 确保API请求只执行一次
    if (!fetchStatsRef.current) {
      fetchStats();
      fetchStatsRef.current = true;
    }
  }, []);

  // 获取状态标签
  const getStatusTag = (status) => {
    switch (status) {
      case 'pending':
        return <Tag color="gold"><ClockCircleOutlined /> Pending</Tag>;
      case 'approved':
        return <Tag color="green"><CheckCircleOutlined /> Approved</Tag>;
      case 'rejected':
        return <Tag color="red"><CloseCircleOutlined /> Rejected</Tag>;
      default:
        return <Tag color="default">{status}</Tag>;
    }
  };

  return (
    <div className="page-shell">
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} xl={6}>
          <Card hoverable>
            <Statistic
              title="Total Redirects"
              value={stats.totalRedirects}
              prefix={<CopyOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Card hoverable>
            <Statistic
              title="Pending Redirects"
              value={stats.pendingRedirects}
              prefix={<ClockCircleOutlined />}
              valueStyle={{ color: '#faad14' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Card hoverable>
            <Statistic
              title="Approved Redirects"
              value={stats.approvedRedirects}
              prefix={<CheckCircleOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <Card hoverable>
            <Statistic
              title="Rejected Redirects"
              value={stats.rejectedRedirects}
              prefix={<CloseCircleOutlined />}
              valueStyle={{ color: '#f5222d' }}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card title="Redirect Status Distribution" loading={loading}>
            <div style={{ padding: isMobile ? 8 : 24 }}>
              <Row gutter={[16, 16]}>
                <Col xs={12} sm={8}>
                  <div style={{ textAlign: 'center' }}>
                    <Progress type="circle" width={isMobile ? 84 : 110} percent={stats.totalRedirects > 0 ? (stats.approvedRedirects / stats.totalRedirects) * 100 : 0} 
                              strokeColor="#52c41a" format={(percent) => `${Math.round(percent)}%`} />
                    <div style={{ marginTop: 16 }}>Approved</div>
                  </div>
                </Col>
                <Col xs={12} sm={8}>
                  <div style={{ textAlign: 'center' }}>
                    <Progress type="circle" width={isMobile ? 84 : 110} percent={stats.totalRedirects > 0 ? (stats.pendingRedirects / stats.totalRedirects) * 100 : 0} 
                              strokeColor="#faad14" format={(percent) => `${Math.round(percent)}%`} />
                    <div style={{ marginTop: 16 }}>Pending</div>
                  </div>
                </Col>
                <Col xs={12} sm={8}>
                  <div style={{ textAlign: 'center' }}>
                    <Progress type="circle" width={isMobile ? 84 : 110} percent={stats.totalRedirects > 0 ? (stats.rejectedRedirects / stats.totalRedirects) * 100 : 0} 
                              strokeColor="#f5222d" format={(percent) => `${Math.round(percent)}%`} />
                    <div style={{ marginTop: 16 }}>Rejected</div>
                  </div>
                </Col>
              </Row>
            </div>
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card title="Recent Redirects" loading={loading}>
            <List
              dataSource={recentRedirects}
              renderItem={(redirect) => (
                <List.Item
                  actions={[getStatusTag(redirect.status)]}
                >
                  <List.Item.Meta
                    title={<a href={`/redirects/${redirect._id}`}>{redirect.name}</a>}
                    description={
                      <div>
                        <div>{redirect.description || 'No description'}</div>
                        <div style={{ color: '#666', fontSize: 12, marginTop: 4 }}>
                          {new Date(redirect.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                    }
                  />
                </List.Item>
              )}
              locale={{ emptyText: 'No redirects yet' }}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default Dashboard;