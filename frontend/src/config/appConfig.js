// Application configuration

// Short URL domain configuration
export const appConfig = {
  // Base domain for short URLs (without trailing slash)
  shortUrlDomain: import.meta.env.VITE_SHORT_URL_DOMAIN || 'https://yangsa-mechrevo.tail8131a.ts.net',

  // Feature flag: enable multi-user owner search via Microsoft Graph API.
  // Requires admin consent for the User.ReadBasic.All permission in AAD.
  // Set VITE_ENABLE_OWNER_SEARCH=true in your .env to enable once admin consent is granted.
  enableOwnerSearch: import.meta.env.VITE_ENABLE_OWNER_SEARCH === 'true',
};
