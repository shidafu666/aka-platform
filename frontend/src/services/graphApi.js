import { msalInstance } from '../config/authConfig';

const GRAPH_BASE_URL = 'https://graph.microsoft.com/v1.0';
const GRAPH_SCOPES = ['https://graph.microsoft.com/User.ReadBasic.All'];

const getGraphToken = async () => {
  const accounts = msalInstance.getAllAccounts();
  if (accounts.length === 0) {
    throw new Error('No authenticated account found');
  }

  try {
    const response = await msalInstance.acquireTokenSilent({
      account: accounts[0],
      scopes: GRAPH_SCOPES,
    });
    return response.accessToken;
  } catch (error) {
    if (error.name === 'InteractionRequiredAuthError') {
      const response = await msalInstance.acquireTokenPopup({
        scopes: GRAPH_SCOPES,
      });
      return response.accessToken;
    }
    throw error;
  }
};

export const searchUsers = async (query) => {
  if (!query) return [];

  const token = await getGraphToken();

  const filter = `startswith(displayName,'${query}') or startswith(mail,'${query}') or startswith(userPrincipalName,'${query}')`;
  const select = 'id,displayName,mail,givenName,surname,userPrincipalName';
  const url = `${GRAPH_BASE_URL}/users?$filter=${encodeURIComponent(filter)}&$select=${encodeURIComponent(select)}&$top=20`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Graph API request failed (${response.status}): ${errorBody}`);
  }

  const data = await response.json();
  const users = data.value || [];

  return users.map((user) => ({
    azureId: user.id,
    displayName: user.displayName,
    email: user.mail || user.userPrincipalName,
    givenName: user.givenName,
    surname: user.surname,
  }));
};
