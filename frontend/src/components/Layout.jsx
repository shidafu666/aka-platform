import React, { useState, useEffect, useRef } from 'react';
import { Layout, Menu, Avatar, Dropdown, Typography, Drawer, Button, Grid } from 'antd';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { msalInstance } from '../config/authConfig';
import { CopyOutlined, LogoutOutlined, DashboardOutlined, AppstoreOutlined, MenuOutlined } from '@ant-design/icons';
import { api } from '../services/api';
import NotificationBell from './NotificationBell';

const { Header, Content, Sider } = Layout;
const { Title } = Typography;
const { useBreakpoint } = Grid;

// 样式常量
const styles = {
  header: {
    padding: '0 12px 0 16px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: '64px',
    background: '#001529',
  },
  logo: {
    padding: '16px',
    textAlign: 'center',
  },
  headerLeft: {
    display: 'flex',
    alignItems: 'center',
    minWidth: 0,
    gap: 8,
  },
  mobileTitle: {
    color: '#fff',
    margin: 0,
    fontSize: 16,
    lineHeight: '24px',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  userInfoContainer: {
    display: 'flex',
    justifyContent: 'flex-end',
    alignItems: 'center',
    height: '100%',
    minWidth: 0,
    gap: 8,
  },
  dropdownTrigger: {
    display: 'flex',
    alignItems: 'center',
    padding: '8px',
    cursor: 'pointer',
    borderRadius: 4,
    transition: 'background-color 0.2s',
    minWidth: 0,
  },
  dropdownTriggerHover: {
    backgroundColor: 'rgba(24, 144, 255, 0.1)',
  },
  avatarContainer: {
    width: 32,
    height: 32,
    marginRight: 6,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    backgroundColor: '#1890ff',
    width: '100%',
    height: '100%',
    lineHeight: '32px',
  },
  userNameContainer: {
    width: '140px',
    minWidth: '80px',
    display: 'flex',
    alignItems: 'center',
  },
  userName: {
    maxWidth: '100%',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    fontSize: '14px',
    color: 'white',
  },
  content: {
    margin: '16px',
    padding: 20,
    background: '#fff',
    borderRadius: 8,
  },
  mobileContent: {
    margin: 8,
    padding: 12,
    borderRadius: 8,
  },
};

// 辅助函数：计算用户名字的首字母
const getInitials = (displayName) => {
  if (!displayName) return 'U';
  
  const nameParts = displayName.trim().split(/\s+/);
  
  if (nameParts.length === 1) {
    return nameParts[0].substring(0, Math.min(2, nameParts[0].length)).toUpperCase();
  } else {
    return (nameParts[0].charAt(0) + nameParts[1].charAt(0)).toUpperCase();
  }
};

const LayoutComponent = ({ children }) => {
  const screens = useBreakpoint();
  const isMobile = !screens.md;
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [user, setUser] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();
  // 使用useRef确保API请求只执行一次
  const fetchUserRef = useRef(false);

  useEffect(() => {
    // 获取当前用户信息
    const fetchUser = async () => {
      if (!fetchUserRef.current) {
        fetchUserRef.current = true;
        try {
          const response = await api.getCurrentUser();
          setUser(response.data);
        } catch (error) {
          // 静默失败，不影响应用运行
          console.error('Failed to fetch user:', error);
        }
      }
    };

    // 添加一个延迟，确保msalInstance已经初始化完成
    setTimeout(fetchUser, 1000);
  }, []);

  // 处理退出登录
  const handleLogout = () => {
    msalInstance.logoutPopup();
    navigate('/login');
  };

  // 用户下拉菜单
  const userMenu = {
    items: [
      {
        key: 'full-name',
        label: <div style={{ padding: '0 16px' }}>{user?.displayName || 'User'}</div>,
        disabled: true,
      },
      {
        key: 'email',
        label: <div style={{ padding: '0 16px', fontSize: '12px', color: '#888' }}>{user?.email || 'user@example.com'}</div>,
        disabled: true,
      },
      {
        type: 'divider',
      },
      {
        key: 'logout',
        icon: <LogoutOutlined />,
        label: 'Logout',
        danger: true,
        onClick: handleLogout,
      },
    ],
  };

  // 导航菜单
  const getMenuItems = () => {
    const items = [
      {
        key: 'redirects',
        icon: <CopyOutlined />,
        label: <Link to="/redirects">My Redirects</Link>,
      },
      {
        key: 'dashboard',
        icon: <DashboardOutlined />,
        label: <Link to="/dashboard">Dashboard</Link>,
      },
    ];

    // 如果是管理员，添加管理员菜单
    if (user?.role === 'admin') {
      items.push({
        key: 'admin',
        icon: <AppstoreOutlined />,
        label: 'Admin',
        children: [
          {
            key: 'admin-dashboard',
            icon: <DashboardOutlined />,
            label: <Link to="/admin/dashboard">Admin Dashboard</Link>,
          },
          {
            key: 'redirect-approval',
            icon: <CopyOutlined />,
            label: <Link to="/admin/approval">Redirect Approval</Link>,
          },
        ],
      });
    }

    return items;
  };

  const menuItems = getMenuItems();

  const getMenuState = () => {
    if (location.pathname.startsWith('/admin/dashboard')) {
      return { selectedKey: 'admin-dashboard', openKeys: ['admin'] };
    }
    if (location.pathname.startsWith('/admin/approval')) {
      return { selectedKey: 'redirect-approval', openKeys: ['admin'] };
    }
    if (location.pathname.startsWith('/dashboard')) {
      return { selectedKey: 'dashboard', openKeys: [] };
    }
    return { selectedKey: 'redirects', openKeys: [] };
  };

  const { selectedKey, openKeys } = getMenuState();

  const renderMenu = () => (
    <Menu
      theme="dark"
      mode="inline"
      className="sider-nav-menu"
      selectedKeys={[selectedKey]}
      defaultOpenKeys={openKeys}
      items={menuItems}
      onClick={() => {
        if (isMobile) {
          setDrawerOpen(false);
        }
      }}
    />
  );

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {!isMobile && (
        <Sider collapsible collapsed={collapsed} onCollapse={setCollapsed} width={232}>
          <div className="logo" style={styles.logo}>
            <Title level={4} style={{ color: '#fff', margin: 0 }}>
              {collapsed ? 'AKA' : 'AKA Platform'}
            </Title>
          </div>
          {renderMenu()}
        </Sider>
      )}
      {isMobile && (
        <Drawer
          title="AKA Platform"
          placement="left"
          width={260}
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          bodyStyle={{ padding: 0, background: '#001529' }}
          headerStyle={{ background: '#001529', color: '#fff', borderBottomColor: '#0b2a48' }}
          styles={{
            header: { color: '#fff' },
            body: { padding: 0, background: '#001529' },
          }}
        >
          {renderMenu()}
        </Drawer>
      )}
      <Layout className="site-layout">
        <Header className="site-layout-background" style={styles.header}>
          <div style={styles.headerLeft}>
            {isMobile && (
              <Button
                type="text"
                icon={<MenuOutlined style={{ color: '#fff', fontSize: 18 }} />}
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
              />
            )}
            {isMobile && <Title level={5} style={styles.mobileTitle}>AKA Platform</Title>}
          </div>

          <div style={styles.userInfoContainer}>
            <NotificationBell isMobile={isMobile} />
            <Dropdown menu={userMenu} trigger={['click']}>
              <div style={styles.dropdownTrigger}>
                <div style={styles.avatarContainer}>
                  <Avatar style={styles.avatar}>
                    {getInitials(user?.displayName)}
                  </Avatar>
                </div>

                {!isMobile && (
                  <div style={styles.userNameContainer}>
                    <span style={styles.userName}>
                      {user?.displayName || 'User'}
                    </span>
                  </div>
                )}
              </div>
            </Dropdown>
          </div>
        </Header>
        <Content style={isMobile ? { ...styles.content, ...styles.mobileContent } : styles.content}>
          {children}
        </Content>
      </Layout>
    </Layout>
  );
};

export default LayoutComponent;
