const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();

const apiBaseUrl = (configuredApiUrl || 'http://localhost:8000/api/v1').replace(/\/+$/, '');

export const apiUrl = /\/api\/v1$/i.test(apiBaseUrl) ? apiBaseUrl : `${apiBaseUrl}/api/v1`;
export const API_URL = apiUrl;
export const API_ORIGIN = apiUrl.replace(/\/api\/v1$/i, '');
