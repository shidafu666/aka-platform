import React, { useState, useEffect, useRef } from 'react';
import { Card, Form, Input, Button, Space, Select, message, Grid } from 'antd';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useMsal } from '@azure/msal-react';
import { api } from '../services/api';
import { searchUsers as searchGraphUsers } from '../services/graphApi';
import { UserOutlined, LinkOutlined, TagOutlined } from '@ant-design/icons';
import { appConfig } from '../config/appConfig';

const ENABLE_OWNER_SEARCH = appConfig.enableOwnerSearch;
const { useBreakpoint } = Grid;

const { Option } = Select;
const { TextArea } = Input;

const RedirectForm = () => {
  const screens = useBreakpoint();
  const isMobile = !screens.md;
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [userSearchLoading, setUserSearchLoading] = useState(false);
  const [users, setUsers] = useState([]);
  const [isEditing, setIsEditing] = useState(false);
  const { id } = useParams();
  const navigate = useNavigate();
  const { instance, accounts } = useMsal();
  // 使用useRef确保API请求只执行一次
  const fetchRedirectRef = useRef({});

  // 如果有ID，获取Redirect详情进行编辑
  useEffect(() => {
    if (id && fetchRedirectRef.current[id] !== true) {
      fetchRedirectRef.current[id] = true;
      setIsEditing(true);
      fetchRedirectDetail();
    }
  }, [id]);

  // 当 owner 搜索关闭时，新建项目自动填入当前登录用户
  useEffect(() => {
    if (!ENABLE_OWNER_SEARCH && !id) {
      const account = instance.getActiveAccount() || accounts[0];
      if (account) {
        const currentUser = {
          azureId: account.localAccountId,
          displayName: account.name || account.username,
          email: account.username,
        };
        setUsers([currentUser]);
        form.setFieldValue('owners', [currentUser.azureId]);
      }
    }
  }, [accounts]);

  // 获取Redirect详情
  const fetchRedirectDetail = async () => {
    try {
      setLoading(true);
      const response = await api.getRedirectById(id);
      const redirect = response.data;
      
      // 添加调试日志
      console.log('API Response:', response);
      console.log('Redirect Data:', redirect);
      console.log('Redirect Short Name:', redirect.shortName);
      
      // 将已选择的所有者信息添加到users状态中，以便Select组件能够正确显示
      if (redirect.owners && redirect.owners.length > 0) {
        // 创建一个临时对象存储用户信息，避免重复
        const userMap = new Map();
        redirect.owners.forEach(owner => {
          userMap.set(owner.azureId, owner);
        });
        
        // 将用户信息转换为数组并设置到users状态
        setUsers(Array.from(userMap.values()));
      }
      
      // 单独设置shortName字段，确保它能正确显示
      form.setFieldsValue({
        ...redirect,
        owners: redirect.owners.map(owner => owner.azureId), // 使用azureId作为值
        shortName: redirect.shortName, // 明确设置shortName字段
      });
      
      // 检查表单字段是否正确设置
      const formValues = await form.getFieldsValue();
      console.log('Form Values After Setting:', formValues);
      console.log('Form Short Name:', formValues.shortName);
    } catch (error) {
      console.error('Failed to fetch redirect:', error);
      message.error('Failed to load redirect details');
      navigate('/redirects');
    } finally {
      setLoading(false);
    }
  };

  // 搜索用户
  const searchUsers = async (value) => {
    if (!value) return;
    
    try {
      setUserSearchLoading(true);
      const results = await searchGraphUsers(value);
      setUsers(results);
    } catch (error) {
      console.error('Failed to search users:', error);
      message.error('Failed to search users');
    } finally {
      setUserSearchLoading(false);
    }
  };

  // 处理表单提交
  const handleSubmit = async (values) => {
    try {
      setLoading(true);
      
      // 准备提交数据 — 将 owners 从 [azureId] 映射为 [{ azureId, displayName, email }]
      const ownerObjects = values.owners.map(azureId => {
        const user = users.find(u => u.azureId === azureId);
        return user
          ? { azureId: user.azureId, displayName: user.displayName, email: user.email }
          : { azureId, displayName: 'Unknown User', email: `${azureId}@unknown.com` };
      });

      const redirectData = {
        ...values,
        owners: ownerObjects,
        targetUrl: values.targetUrl.trim(),
      };

      console.log('Submitting redirect data:', redirectData);

      if (isEditing) {
        // 更新Redirect
        await api.updateRedirect(id, redirectData);
        message.success('Redirect updated successfully');
      } else {
        // 创建Redirect
        await api.createRedirect(redirectData);
        message.success('Redirect created successfully');
      }

      navigate('/redirects');
    } catch (error) {
      console.error('Failed to submit redirect:', error);
      console.error('Error response:', error.response);
      console.error('Error response data:', error.response?.data);
      message.error('Failed to save redirect: ' + (error.response?.data?.message || error.message));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-shell">
      <Card 
        title={isEditing ? 'Edit Redirect' : 'Create New Redirect'} 
        loading={loading}
        style={{ maxWidth: 860, margin: '0 auto' }}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          initialValues={{
            shortName: '',
            targetUrl: '',
            name: '',
            description: '',
            owners: [],
          }}
        >
          <Form.Item
            name="name"
            label="Redirect Name"
            rules={[
              { required: true, message: 'Please input redirect name' },
              { max: 100, message: 'Redirect name should be less than 100 characters' },
            ]}
          >
            <Input placeholder="Enter redirect name" />
          </Form.Item>

          <Form.Item
            name="description"
            label="Description"
            rules={[
              { max: 500, message: 'Description should be less than 500 characters' },
            ]}
          >
            <TextArea rows={4} placeholder="Enter project description" />
          </Form.Item>

          <Form.Item
            name="owners"
            label="Redirect Owners"
            rules={[
              { required: true, message: 'Please select at least one owner' },
              { type: 'array', min: 1, message: 'At least one owner is required' },
            ]}
          >
            {ENABLE_OWNER_SEARCH ? (
              <Select
                mode="multiple"
                placeholder="Search and select redirect owners"
                loading={userSearchLoading}
                onSearch={searchUsers}
                allowClear
                filterOption={false}
                style={{ width: '100%' }}
              >
                {users.map((user) => (
                  <Option key={user.azureId} value={user.azureId}>
                    <Space>
                      <UserOutlined />
                      <span>{user.displayName} ({user.email})</span>
                    </Space>
                  </Option>
                ))}
              </Select>
            ) : (
              <Select
                mode="multiple"
                disabled
                style={{ width: '100%' }}
              >
                {users.map((user) => (
                  <Option key={user.azureId} value={user.azureId}>
                    <Space>
                      <UserOutlined />
                      <span>{user.displayName} ({user.email})</span>
                    </Space>
                  </Option>
                ))}
              </Select>
            )}
          </Form.Item>

          <Form.Item
            name="shortName"
            label="Short URL"
            rules={[
              { required: true, message: 'Please input short URL' },
              { pattern: /^[a-zA-Z0-9_-]+$/, message: 'Short URL can only contain letters, numbers, underscore and hyphen' },
              { max: 50, message: 'Short URL should be less than 50 characters' },
            ]}
          >
            <Input
              addonBefore={`${appConfig.shortUrlDomain}/`}
              prefix={<TagOutlined />}
              placeholder={form.getFieldValue('shortName') || 'Enter short URL path'}
            />
          </Form.Item>

          <Form.Item
            name="targetUrl"
            label="Target URL"
            rules={[
              { required: true, message: 'Please input target URL' },
              { pattern: /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/.+/, message: 'Please input a valid URL (e.g. https://... or weixin://...)' },
            ]}
          >
            <Input prefix={<LinkOutlined />} placeholder="Enter target URL" />
          </Form.Item>

          <Form.Item>
            <Space size={isMobile ? 'small' : 'large'} direction={isMobile ? 'vertical' : 'horizontal'} style={isMobile ? { width: '100%' } : undefined}>
              <Button type="primary" htmlType="submit" loading={loading}>
                {isEditing ? 'Update Redirect' : 'Create Redirect'}
              </Button>
              <Button type="default" onClick={() => navigate('/redirects')}>
                Cancel
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
};

export default RedirectForm;
