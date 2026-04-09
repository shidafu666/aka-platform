import React, { useState, useEffect, useRef } from 'react';
import { Card, Table, Button, Space, Tag, Modal, message, Tooltip, Input, Grid, List, Typography } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, EyeOutlined, SearchOutlined, DownloadOutlined } from '@ant-design/icons';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { appConfig } from '../config/appConfig';

const { useBreakpoint } = Grid;
const { Text } = Typography;

const RedirectList = () => {
  const screens = useBreakpoint();
  const isMobile = !screens.md;
  const [redirects, setRedirects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [selectedRedirectId, setSelectedRedirectId] = useState(null);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10 });
  const [tableFilters, setTableFilters] = useState({});
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const searchInputRefs = useRef({});
  const navigate = useNavigate();
  
  // 使用useRef确保API请求只执行一次
  const fetchRedirectsRef = useRef(false);

  useEffect(() => {
    if (!fetchRedirectsRef.current) {
      fetchRedirects();
      fetchRedirectsRef.current = true;
    }
  }, []);

  // 获取Redirect列表
  const fetchRedirects = async () => {
    try {
      setLoading(true);
      const response = await api.getRedirects();
      
      // 添加更详细的日志信息
      console.log('API Response:', response);
      console.log('Redirects data type:', typeof response.data);
      console.log('Redirects data length:', response.data?.length);
      
      if (response.data?.length > 0) {
        console.log('First redirect:', response.data[0]);
        console.log('First redirect keys:', Object.keys(response.data[0]));
        console.log('First redirect stats:', response.data[0].stats);
        console.log('First redirect createdAt in stats:', response.data[0].stats?.createdAt);
        console.log('First redirect createdAt directly:', response.data[0].createdAt);
      }
      
      setRedirects(response.data);
    } catch (error) {
      console.error('Failed to fetch redirects:', error);
      console.error('Error response:', error.response?.data);
      message.error('Failed to fetch redirects');
    } finally {
      setLoading(false);
    }
  };

  // 处理删除Redirect
  const handleDelete = async () => {
    try {
      setLoading(true);
      
      // 添加日志查看selectedRedirectId
      console.log('Deleting redirect with ID:', selectedRedirectId);
      
      // 确保selectedRedirectId存在
      if (!selectedRedirectId) {
        throw new Error('Redirect ID is undefined');
      }
      
      const response = await api.deleteRedirect(selectedRedirectId);
      
      console.log('Delete response:', response);
      message.success('Redirect deleted successfully');
      setDeleteModalVisible(false);
      fetchRedirects();
    } catch (error) {
      console.error('Failed to delete redirect:', error);
      console.error('Error response:', error.response?.data);
      
      // 显示更具体的错误信息
      if (error.response?.data?.message) {
        message.error(`Failed to delete redirect: ${error.response.data.message}`);
      } else if (error.message) {
        message.error(`Failed to delete redirect: ${error.message}`);
      } else {
        message.error('Failed to delete redirect');
      }
    } finally {
      setLoading(false);
    }
  };

  // 打开删除确认弹窗
  const confirmDelete = (id) => {
    console.log('Confirming delete for redirect ID:', id);
    console.log('Redirect ID type:', typeof id);
    setSelectedRedirectId(id);
    setDeleteModalVisible(true);
  };

  // 关闭删除确认弹窗
  const cancelDelete = () => {
    setDeleteModalVisible(false);
    setSelectedRedirectId(null);
  };

  const exportToCSV = (rows) => {
    const domain = appConfig.shortUrlDomain.replace(/^https?:\/\//, '');
    const headers = ['Name', 'Short URL', 'Target URL', 'Status', 'Owners', 'Created At'];
    const csvRows = rows.map((r) =>
      [
        r.name,
        `${domain}/${r.shortName}`,
        r.targetUrl,
        r.status,
        (r.owners || []).map((o) => `${o.displayName} (${o.email})`).join('; '),
        r.createdAt ? new Date(r.createdAt).toLocaleDateString() : 'N/A',
      ]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = [headers.join(','), ...csvRows].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'redirects.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const rowSelection = {
    selectedRowKeys,
    onChange: (keys) => setSelectedRowKeys(keys),
  };

  // 获取状态标签
  const getStatusTag = (status) => {
    switch (status) {
      case 'pending':
        return <Tag color="gold">Pending</Tag>;
      case 'approved':
        return <Tag color="green">Approved</Tag>;
      case 'rejected':
        return <Tag color="red">Rejected</Tag>;
      default:
        return <Tag color="default">{status}</Tag>;
    }
  };

  const getColumnSearchProps = (dataIndex, placeholder = `Search ${dataIndex}`) => ({
    filterDropdown: ({ setSelectedKeys, selectedKeys, confirm, clearFilters }) => (
      <div style={{ padding: 8 }} onKeyDown={(e) => e.stopPropagation()}>
        <Input
          ref={(el) => { searchInputRefs.current[dataIndex] = el; }}
          placeholder={placeholder}
          value={selectedKeys[0]}
          onChange={(e) => setSelectedKeys(e.target.value ? [e.target.value] : [])}
          onPressEnter={() => confirm()}
          style={{ marginBottom: 8, display: 'block' }}
        />
        <Space>
          <Button
            type="primary"
            onClick={() => confirm()}
            icon={<SearchOutlined />}
            size="small"
            style={{ width: 90 }}
          >
            Search
          </Button>
          <Button
            onClick={() => { clearFilters(); confirm(); }}
            size="small"
            style={{ width: 90 }}
          >
            Reset
          </Button>
        </Space>
      </div>
    ),
    filterIcon: (filtered) => <SearchOutlined style={{ color: filtered ? '#1677ff' : undefined }} />,
    onFilter: (value, record) =>
      String(record[dataIndex] ?? '').toLowerCase().includes(value.toLowerCase()),
    onFilterDropdownOpenChange: (visible) => {
      if (visible) setTimeout(() => searchInputRefs.current[dataIndex]?.select(), 100);
    },
  });

  // 表格列配置
  const columns = [
    {
      title: 'Name',
      dataIndex: 'name',
      key: 'name',
      render: (text, record) => <a href={`/redirects/${record._id}`}>{text}</a>,
      ...getColumnSearchProps('name', 'Search name'),
      filteredValue: tableFilters.name || null,
    },
    {
      title: 'Short URL',
      dataIndex: 'shortName',
      key: 'shortName',
      render: (text) => {
        // 从配置的完整URL中提取域名部分（去除协议）
        const domain = appConfig.shortUrlDomain.replace(/^https?:\/\//, '');
        return (
          <a href={`${appConfig.shortUrlDomain}/${text}`} target="_blank" rel="noopener noreferrer">
            {domain}/{text}
          </a>
        );
      },
      ...getColumnSearchProps('shortName', 'Search short URL'),
      filteredValue: tableFilters.shortName || null,
    },
    {
      title: 'Target URL',
      dataIndex: 'targetUrl',
      key: 'targetUrl',
      render: (text) => (
        <a href={text} target="_blank" rel="noopener noreferrer">
          {text.length > 50 ? `${text.substring(0, 50)}...` : text}
        </a>
      ),
      ...getColumnSearchProps('targetUrl', 'Search target URL'),
      filteredValue: tableFilters.targetUrl || null,
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (status) => getStatusTag(status),
      filters: [
        { text: 'Pending', value: 'pending' },
        { text: 'Approved', value: 'approved' },
        { text: 'Rejected', value: 'rejected' },
      ],
      onFilter: (value, record) => record.status === value,
      filteredValue: tableFilters.status || null,
    },
    {
      title: 'Owners',
      dataIndex: 'owners',
      key: 'owners',
      render: (owners) => {
        if (!owners || owners.length === 0) return 'N/A';
        return (
          <Space size={[4, 4]} wrap>
            {owners.map((owner) => (
              <Tooltip key={owner.azureId} title={owner.email}>
                <Tag>{owner.displayName}</Tag>
              </Tooltip>
            ))}
          </Space>
        );
      },
      ...getColumnSearchProps('owners', 'Search owners'),
      onFilter: (value, record) =>
        (record.owners || []).some(
          (o) =>
            o.displayName?.toLowerCase().includes(value.toLowerCase()) ||
            o.email?.toLowerCase().includes(value.toLowerCase())
        ),
      filteredValue: tableFilters.owners || null,
    },
    {      title: 'Created At',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (date) => {
        if (!date) return 'N/A';
        try {
          return new Date(date).toLocaleDateString();
        } catch (error) {
          console.error('Date formatting error:', error);
          return 'Invalid Date';
        }
      },
      sorter: (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
    },
    {      title: 'Actions',
      key: 'actions',
      render: (_, record) => (
        <Space size="middle">
          <Button type="primary" icon={<EyeOutlined />} size="small" onClick={() => navigate(`/redirects/${record._id}`)}>
            View
          </Button>
          <Button type="default" icon={<EditOutlined />} size="small" onClick={() => navigate(`/redirects/edit/${record._id}`)}>
            Edit
          </Button>
          <Button danger type="dashed" icon={<DeleteOutlined />} size="small" onClick={() => confirmDelete(record._id)}>
            Delete
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <div className="page-shell">
      <Card
        title="My Redirects"
        extra={
          <Space size={8} wrap>
            {selectedRowKeys.length > 0 && (
              <Button
                icon={<DownloadOutlined />}
                size={isMobile ? 'small' : 'middle'}
                onClick={() => exportToCSV(redirects.filter((r) => selectedRowKeys.includes(r._id)))}
              >
                Export ({selectedRowKeys.length})
              </Button>
            )}
            <Button
              type="primary"
              icon={<PlusOutlined />}
              size={isMobile ? 'small' : 'middle'}
              onClick={() => navigate('/redirects/new')}
            >
              Create Redirect
            </Button>
          </Space>
        }
        loading={loading}
      >
        {Object.values(tableFilters).some((v) => v && v.length > 0) && (
          <div style={{ marginBottom: 12, textAlign: 'right' }}>
            <Button size="small" onClick={() => setTableFilters({})}>
              Reset All Filters
            </Button>
          </div>
        )}
        {isMobile ? (
          <List
            dataSource={redirects}
            locale={{ emptyText: 'No redirects found' }}
            pagination={{
              current: pagination.current,
              pageSize: pagination.pageSize,
              onChange: (page, pageSize) => setPagination({ current: page, pageSize }),
              showSizeChanger: true,
              pageSizeOptions: ['5', '10', '20'],
            }}
            renderItem={(item) => {
              const domain = appConfig.shortUrlDomain.replace(/^https?:\/\//, '');
              return (
                <List.Item style={{ paddingInline: 0 }}>
                  <Card size="small" style={{ width: '100%' }}>
                    <Space direction="vertical" size={8} style={{ width: '100%' }}>
                      <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                        <Text strong>{item.name}</Text>
                        {getStatusTag(item.status)}
                      </Space>
                      <Text type="secondary">{domain}/{item.shortName}</Text>
                      <a href={item.targetUrl} target="_blank" rel="noopener noreferrer">
                        {item.targetUrl.length > 60 ? `${item.targetUrl.substring(0, 60)}...` : item.targetUrl}
                      </a>
                      <Space wrap>
                        <Button size="small" icon={<EyeOutlined />} onClick={() => navigate(`/redirects/${item._id}`)}>
                          View
                        </Button>
                        <Button size="small" icon={<EditOutlined />} onClick={() => navigate(`/redirects/edit/${item._id}`)}>
                          Edit
                        </Button>
                        <Button size="small" danger icon={<DeleteOutlined />} onClick={() => confirmDelete(item._id)}>
                          Delete
                        </Button>
                      </Space>
                    </Space>
                  </Card>
                </List.Item>
              );
            }}
          />
        ) : (
          <Table
            columns={columns}
            dataSource={redirects}
            rowKey="_id"
            rowSelection={rowSelection}
            onChange={(_, filters) => setTableFilters(filters)}
            pagination={{
              current: pagination.current,
              pageSize: pagination.pageSize,
              showSizeChanger: true,
              showQuickJumper: true,
              pageSizeOptions: ['10', '20', '50', '100'],
              onChange: (page, pageSize) => setPagination({ current: page, pageSize }),
              onShowSizeChange: (current, size) => setPagination({ current: 1, pageSize: size }),
            }}
            locale={{ emptyText: 'No redirects found' }}
            scroll={{ x: 'max-content' }}
          />
        )}
      </Card>

      {/* 删除确认弹窗 */}
      <Modal
        title="Confirm Delete"
        open={deleteModalVisible}
        onOk={handleDelete}
        onCancel={cancelDelete}
        okText="Delete"
        okType="danger"
        cancelText="Cancel"
        confirmLoading={loading}
      >
        <p>Are you sure you want to delete this redirect? This action cannot be undone.</p>
      </Modal>
    </div>
  );
};

export default RedirectList;
