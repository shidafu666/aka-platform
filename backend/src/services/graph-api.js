const { Client } = require('@microsoft/microsoft-graph-client');
const azureADConfig = require('../config/azure-ad');

// 缓存 token
let cachedToken = null;
let tokenExpiry = 0;

// 使用 client_credentials 流直接获取 token，避免 MSAL 内部网络问题
const getAccessTokenDirect = async () => {
  const now = Date.now();
  if (cachedToken && now < tokenExpiry - 60000) {
    return cachedToken;
  }

  const tokenUrl = `https://login.microsoftonline.com/${azureADConfig.credentials.tenantID}/oauth2/v2.0/token`;
  const params = new URLSearchParams({
    client_id: azureADConfig.credentials.clientID,
    client_secret: azureADConfig.credentials.clientSecret,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials',
  });

  console.log('Acquiring Graph API token via direct HTTP call...');
  const response = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Token request failed (${response.status}): ${errorBody}`);
  }

  const data = await response.json();
  cachedToken = data.access_token;
  tokenExpiry = now + data.expires_in * 1000;
  console.log('Graph API token acquired successfully');
  return cachedToken;
};

// Graph API 客户端（单例）
let graphClient = null;

const getGraphClient = () => {
  if (!graphClient) {
    console.log('Creating new Graph API client...');
    graphClient = Client.initWithMiddleware({
      authProvider: { getAccessToken: getAccessTokenDirect },
    });
  }
  return graphClient;
};

// 搜索用户
const searchUsers = async (query) => {
  const client = getGraphClient();
  try {
    console.log(`Searching users with query: ${query}`);
    const result = await client
      .api('/users')
      .filter(`(startswith(displayName, '${query}') or startswith(mail, '${query}') or startswith(userPrincipalName, '${query}'))`)
      .select('id,displayName,mail,givenName,surname,userPrincipalName')
      .top(20)
      .get();

    console.log(`Graph API raw result:`, JSON.stringify(result, null, 2));
    
    // 确保返回的值是数组
    const users = result.value || [];
    console.log(`Found ${users.length} users from Graph API`);
    return users;
  } catch (error) {
    console.error('Error searching users in Graph API:');
    console.error('Error message:', error.message);
    console.error('Error code:', error.code);
    console.error('Error status:', error.statusCode);
    console.error('Error details:', JSON.stringify(error, null, 2));
    console.error('Full error object:', error);
    
    // 重新抛出错误以便上层处理
    throw error;
  }
};

// 通过用户ID获取单个用户
const getUserById = async (userId) => {
  const client = getGraphClient();
  try {
    console.log(`Getting user by ID: ${userId}`);
    const user = await client
      .api(`/users/${userId}`)
      .select('id,displayName,mail,givenName,surname,userPrincipalName')
      .get();

    console.log(`Graph API user result:`, JSON.stringify(user, null, 2));
    
    return user;
  } catch (error) {
    console.error('Error getting user by ID in Graph API:');
    console.error('Error message:', error.message);
    console.error('Error code:', error.code);
    console.error('Error status:', error.statusCode);
    console.error('Error details:', JSON.stringify(error, null, 2));
    console.error('Full error object:', error);
    
    // 重新抛出错误以便上层处理
    throw error;
  }
};

// 获取所有用户（可选，用于测试）
const getAllUsers = async () => {
  const client = getGraphClient();
  try {
    const result = await client
      .api('/users')
      .select('id,displayName,mail,givenName,surname')
      .top(10)
      .get();

    return result.value;
  } catch (error) {
    console.error('Error getting all users from Graph API:', error);
    throw error;
  }
};

module.exports = {
  searchUsers,
  getAllUsers,
  getUserById
};
