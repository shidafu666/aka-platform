import React, { useState, useEffect, useRef } from 'react';
import { Card, Table, Button, Space, Tag, Select, Input, message, Grid, List, Typography } from 'antd';
import { CheckCircleOutlined, CloseCircleOutlined, EyeOutlined, SearchOutlined, DownloadOutlined } from '@ant-design/icons';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { appConfig } from '../config/appConfig';

const { Option } = Select;
const { Search } = Input;
const { useBreakpoint } = Grid;
const { Text } = Typography;

const RedirectApproval = () => {
  const screens = useBreakpoint();
  const isMobile = !screens.md;
  const [redirects, setRedirects] = useState([]);
  const [totalRedirects, setTotalRedirects] = useState(0);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    status: 'pending',
    search: '',
    page: 1,
    limit: 100,
  });
  const [tableFilters, setTableFilters] = useState({});
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const navigate = useNavigate();
  const fetchRedirectsRef = useRef({});
  const searchInputRefs = useRef({});

  useEffect(() => {
    // 创建一个唯一的键来标识当前请求
    const requestKey = JSON.stringify(filters);
    
    // 如果当前请求已经在进行中，就不要重复请求
    if (fetchRedirectsRef.current[requestKey]) {
      return;
    }
    
    // 标记当前请求正在进行中
    fetchRedirectsRef.current[requestKey] = true;
    
    // 执行请求
    fetchRedirects()
      .finally(() => {
        // 请求完成后移除标记
        delete fetchRedirectsRef.current[requestKey];
      });
  }, [filters]);

  // 获取所有Redirect
  const fetchRedirects = async () => {
    try {
      setLoading(true);
      const response = await api.getAllRedirects({
        page: filters.page,
        limit: filters.limit,
        status: filters.status,
        search: filters.search,
      });
      // 确俛directs始终是一个数组
      setRedirects(Array.isArray(response.data?.projects) ? response.data.projects : []);
      // 设置总Redirect数
      setTotalRedirects(response.data?.total || 0);
    } catch (error) {
      console.error('Failed to fetch redirects:', error);
      message.error('Failed to load redirects');
      setRedirects([]); // 发生错误时设置为空数组
      setTotalRedirects(0);
    } finally {
      setLoading(false);
    }
  };

  // 处理Redirect审批
  const handleApprove = async (id, approved) => {
    try {
      setLoading(true);
      // 将approved参数转换为后端期望的status字段格式
      await api.approveRedirect(id, { status: approved ? 'approved' : 'rejected' });
      message.success(`Redirect ${approved ? 'approved' : 'rejected'} successfully`);
      fetchRedirects(); // 刷新Redirect列表
    } catch (error) {
      console.error('Failed to update redirect status:', error);
      console.error('Error details:', error.response?.data);
      console.error('Error status:', error.response?.status);
      message.error('Failed to update redirect status: ' + (error.response?.data?.message || error.message));
    } finally {
      setLoading(false);
    }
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
        (r.owners || []).map((o) =>
          typeof o === 'object' ? `${o.displayName} (${o.email})` : o
        ).join('; '),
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
        return `${domain}/${text}`;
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
    },
    {      title: 'Owners',
      dataIndex: 'owners',
      key: 'owners',
      render: (owners) => {
        // 确保owners是一个数组
        if (!Array.isArray(owners)) {
          return '-';
        }
        
        return (
          <Space wrap size="small">
            {owners.slice(0, 3).map((owner, index) => (
              <Tag key={index} color="blue">
                {/* 如果owner是一个对象，显示displayName；否则，显示owner本身 */}
                {typeof owner === 'object' && owner !== null ? owner.displayName || owner.azureId : owner}
              </Tag>
            ))}
            {owners.length > 3 && <Tag color="default">+{owners.length - 3}</Tag>}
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
    {
      title: 'Actions',
      key: 'actions',
      render: (_, record) => (
        <Space size="middle">
          <Button type="default" icon={<EyeOutlined />} size="small" onClick={() => navigate(`/redirects/${record._id}`)}>
            View
          </Button>
          {record.status === 'pending' && (
            <>
              <Button type="primary" icon={<CheckCircleOutlined />} size="small" onClick={() => handleApprove(record._id, true)}>
                Approve
              </Button>
              <Button danger icon={<CloseCircleOutlined />} size="small" onClick={() => handleApprove(record._id, false)}>
                Reject
              </Button>
            </>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div className="page-shell">
      <Card title="Redirect Approval" loading={loading}>
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
          {/* 筛选和搜索 */}
          <Space size={isMobile ? 'small' : 'large'} wrap style={{ width: '100%' }}>
            <Select
              value={filters.status}
              onChange={(status) => setFilters(prev => ({ ...prev, status, page: 1 }))}
              style={{ width: isMobile ? '100%' : 150 }}
            >
              <Option value="all">All</Option>
              <Option value="pending">Pending</Option>
              <Option value="approved">Approved</Option>
              <Option value="rejected">Rejected</Option>
            </Select>
            <Search
              placeholder="Search redirects..."
              allowClear
              enterButton="Search"
              size="middle"
              onSearch={(value) => setFilters(prev => ({ ...prev, search: value, page: 1 }))}
              style={{ width: isMobile ? '100%' : 300 }}
            />
            {selectedRowKeys.length > 0 && (
              <Button
                icon={<DownloadOutlined />}
                size={isMobile ? 'small' : 'middle'}
                onClick={() => exportToCSV(redirects.filter((r) => selectedRowKeys.includes(r._id)))}
              >
                Export CSV ({selectedRowKeys.length})
              </Button>
            )}
          </Space>

          {/* 项目列表 */}
          {Object.values(tableFilters).some((v) => v && v.length > 0) && (
            <div style={{ marginBottom: 8, textAlign: 'right' }}>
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
                current: filters.page,
                pageSize: filters.limit,
                onChange: (page, pageSize) => setFilters(prev => ({ ...prev, page, limit: pageSize })),
                total: totalRedirects,
                showSizeChanger: false,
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
                          {item.status === 'pending' && (
                            <>
                              <Button size="small" type="primary" icon={<CheckCircleOutlined />} onClick={() => handleApprove(item._id, true)}>
                                Approve
                              </Button>
                              <Button size="small" danger icon={<CloseCircleOutlined />} onClick={() => handleApprove(item._id, false)}>
                                Reject
                              </Button>
                            </>
                          )}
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
                current: filters.page,
                pageSize: filters.limit,
                onChange: (page, pageSize) => setFilters(prev => ({ ...prev, page, limit: pageSize })),
                showSizeChanger: true,
                pageSizeOptions: ['100'],
                total: totalRedirects,
              }}
              locale={{ emptyText: 'No redirects found' }}
              scroll={{ x: 'max-content' }}
            />
          )}
        </Space>
      </Card>
    </div>
  );
};

export default RedirectApproval;
