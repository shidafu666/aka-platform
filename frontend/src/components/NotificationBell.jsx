import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Badge, Popover, List, Button, Empty, Typography, Space, Tag } from 'antd';
import { BellOutlined, CheckOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';

const { Text } = Typography;

const POLL_INTERVAL_MS = 30000; // 30 seconds

const typeTag = {
  redirect_approved: { color: 'green', label: 'Approved' },
  redirect_rejected: { color: 'red', label: 'Rejected' },
  redirect_pending: { color: 'gold', label: 'Pending Review' },
};

const NotificationBell = ({ isMobile = false }) => {
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const timerRef = useRef(null);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.getNotifications();
      setNotifications(res.data || []);
    } catch {
      // silent fail
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    timerRef.current = setInterval(fetchNotifications, POLL_INTERVAL_MS);
    return () => clearInterval(timerRef.current);
  }, [fetchNotifications]);

  const handleMarkRead = async (id, redirectId, type) => {
    try {
      await api.markNotificationRead(id);
      setNotifications((prev) => prev.filter((n) => n._id !== id));
      setOpen(false);
      if (type === 'redirect_pending') {
        navigate('/admin/approval');
      } else if (redirectId) {
        navigate(`/redirects/${redirectId}`);
      }
    } catch {
      // silent fail
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications([]);
    } catch {
      // silent fail
    }
  };

  const unreadCount = notifications.length;

  const content = (
    <div style={{ width: isMobile ? 300 : 360, maxWidth: '90vw' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <Text strong>Notifications</Text>
        {notifications.length > 0 && (
          <Button size="small" icon={<CheckOutlined />} onClick={handleMarkAllRead}>
            Mark all read
          </Button>
        )}
      </div>
      {notifications.length === 0 ? (
        <Empty description="No notifications" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      ) : (
        <List
          dataSource={notifications}
          renderItem={(item) => {
            const tag = typeTag[item.type] || { color: 'default', label: item.type };
            return (
              <List.Item
                style={{
                  background: '#e6f4ff',
                  borderRadius: 6,
                  padding: '8px 12px',
                  marginBottom: 4,
                  cursor: 'pointer',
                }}
                onClick={() => handleMarkRead(item._id, item.redirectId, item.type)}
              >
                <Space direction="vertical" size={2} style={{ width: '100%' }}>
                  <Space>
                    <Tag color={tag.color}>{tag.label}</Tag>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {new Date(item.createdAt).toLocaleString()}
                    </Text>
                  </Space>
                  <Text style={{ fontSize: 13 }}>{item.message}</Text>
                </Space>
              </List.Item>
            );
          }}
          style={{ maxHeight: 420, overflowY: 'auto' }}
        />
      )}
    </div>
  );

  return (
    <Popover
      content={content}
      trigger="click"
      open={open}
      onOpenChange={setOpen}
      placement="bottomRight"
      arrow={false}
    >
    <div style={{ marginRight: isMobile ? 4 : 12, display: 'inline-flex', alignItems: 'center' }}>
      <Badge count={unreadCount} size="small">
        <BellOutlined
          style={{
            fontSize: isMobile ? 18 : 20,
            color: 'white',
            cursor: 'pointer',
          }}
        />
      </Badge>
    </div>
    </Popover>
  );
};

export default NotificationBell;
