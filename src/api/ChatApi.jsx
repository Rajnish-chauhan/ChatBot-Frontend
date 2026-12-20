// Resolve backend API base URL dynamically for both Localhost and Live (Vercel / Production)
const resolveApiBaseUrl = () => {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    // Use local Spring Boot backend when running on local machine
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:8080/api';
    }
  }

  // Use VITE_API_URL only if it points to a valid external backend (never the frontend host itself)
  const envUrl = import.meta.env?.VITE_API_URL;
  if (
    envUrl &&
    typeof envUrl === 'string' &&
    envUrl.trim() !== '' &&
    !envUrl.includes('localhost') &&
    !envUrl.includes('127.0.0.1') &&
    !envUrl.includes('chatbot.rajnishsystems.in') &&
    !envUrl.includes('.vercel.app')
  ) {
    return envUrl.trim();
  }

  // Default production backend URL for Vercel and rajnishsystems.in
  return 'https://api.rajnishsystems.in/api';
};

const rawEnvUrl = resolveApiBaseUrl().replace(/\/+$/, '');
export const API_BASE_URL = rawEnvUrl.endsWith('/api') ? rawEnvUrl : `${rawEnvUrl}/api`;
export const BASE_URL = API_BASE_URL.replace(/\/api\/?$/, '');
export const OAUTH2_GOOGLE_URL = `${BASE_URL}/oauth2/authorization/google`;

export const getDeviceId = () => {
  let deviceId = localStorage.getItem('chat_device_id');
  if (!deviceId) {
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const bytes = new Uint8Array(12);
      window.crypto.getRandomValues(bytes);
      deviceId = 'dev_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    } else {
      deviceId = 'dev_' + Date.now().toString(36);
    }
    localStorage.setItem('chat_device_id', deviceId);
  }
  return deviceId;
};

export const getToken = () => {
  return localStorage.getItem('token') || localStorage.getItem('auth_token') || null;
};

export const getAuthToken = getToken;

export const setToken = (token) => {
  if (token) {
    localStorage.setItem('token', token);
  } else {
    localStorage.removeItem('token');
    localStorage.removeItem('auth_token');
  }
};

export const clearGuestCache = () => {
  localStorage.removeItem('guest_token');
  localStorage.removeItem('guest_username');
};

export const clearSessionHistoryCache = () => {
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('chat_history_session_') || key.startsWith('chat_session_'))) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Ignore storage cleanup errors
  }
};

export const getHeaders = (isFormData = false) => {
  const headers = {
    'X-Device-Id': getDeviceId(),
  };

  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
    headers['Accept'] = 'application/json';
  }

  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
};

// Read response body stream once and parse JSON safely to avoid "body stream already read" errors
const handleResponse = async (response) => {
  const rawText = await response.text();

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    if (rawText) {
      try {
        const errorData = JSON.parse(rawText);
        errorMessage = errorData.message || errorData.error || errorMessage;
      } catch {
        if (rawText.trim().startsWith('<')) {
          errorMessage = `Backend service unavailable (${response.status}). Please verify the server is running.`;
        } else {
          errorMessage = rawText;
        }
      }
    }
    throw new Error(errorMessage);
  }

  if (response.status === 204 || !rawText) {
    return {};
  }

  try {
    return JSON.parse(rawText);
  } catch {
    return rawText;
  }
};

export const login = async (emailOrUsername, password) => {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ username: emailOrUsername, password }),
  });
  const data = await handleResponse(response);
  if (data.token) {
    clearGuestCache();
    clearSessionHistoryCache();
    setToken(data.token);
  }
  return data;
};
export const loginUser = login;
export const signIn = login;

export const guestLogin = async (forceNew = false) => {
  const cachedGuestToken = localStorage.getItem('guest_token');
  const cachedGuestUsername = localStorage.getItem('guest_username');

  if (!forceNew && cachedGuestToken) {
    setToken(cachedGuestToken);
    return {
      token: cachedGuestToken,
      username: cachedGuestUsername || 'Guest',
      isGuest: true,
    };
  }

  const response = await fetch(`${API_BASE_URL}/auth/guest`, {
    method: 'POST',
    headers: getHeaders(),
  });
  const data = await handleResponse(response);
  if (data.token) {
    clearSessionHistoryCache();
    setToken(data.token);
    localStorage.setItem('guest_token', data.token);
    localStorage.setItem('guest_username', data.username);
  }
  return data;
};
export const loginAsGuest = guestLogin;

export const register = async (username, email, password) => {
  const response = await fetch(`${API_BASE_URL}/auth/register`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ username, email, password }),
  });
  const data = await handleResponse(response);
  if (data.token) {
    clearGuestCache();
    clearSessionHistoryCache();
    setToken(data.token);
  }
  return data;
};
export const registerUser = register;
export const signUp = register;

export const sendOtp = async (email) => {
  const response = await fetch(`${API_BASE_URL}/auth/send-otp`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ email }),
  });
  return await handleResponse(response);
};

export const verifyOtpCode = async (email, otp) => {
  const response = await fetch(`${API_BASE_URL}/auth/verify-otp`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ email, otp }),
  });
  return await handleResponse(response);
};

export const registerWithOtp = async (userData) => {
  const response = await fetch(`${API_BASE_URL}/auth/register-with-otp`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(userData),
  });
  const data = await handleResponse(response);
  if (data.token) {
    clearGuestCache();
    clearSessionHistoryCache();
    setToken(data.token);
  }
  return data;
};

export const sendLoginOtp = async (emailOrUsername) => {
  const response = await fetch(`${API_BASE_URL}/auth/login-otp/send`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ email: emailOrUsername }),
  });
  return await handleResponse(response);
};

export const verifyLoginOtp = async (emailOrUsername, otp) => {
  const response = await fetch(`${API_BASE_URL}/auth/login-otp/verify`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ email: emailOrUsername, otp }),
  });
  const data = await handleResponse(response);
  if (data.token) {
    clearGuestCache();
    clearSessionHistoryCache();
    setToken(data.token);
  }
  return data;
};

export const getOAuth2Status = async () => {
  const response = await fetch(`${API_BASE_URL}/auth/oauth2/status`, {
    method: 'GET',
    headers: getHeaders(),
  });
  return await handleResponse(response);
};

const OAUTH_NONCE_KEY = 'chatbot_oauth_nonce';
const OAUTH_CHALLENGE_KEY = 'chatbot_oauth_challenge';
export const OAUTH_CHANNEL_NAME = 'chatbot_oauth2_channel';

const toBase64Url = (bytes) => {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export const prepareOAuthClientBinding = async (forceRefresh = false) => {
  if (typeof window === 'undefined' || !window.crypto?.getRandomValues || !window.crypto?.subtle) {
    return '';
  }
  try {
    if (!forceRefresh) {
      const existingNonce =
        sessionStorage.getItem(OAUTH_NONCE_KEY) || localStorage.getItem(OAUTH_NONCE_KEY);
      const existingChallenge =
        sessionStorage.getItem(OAUTH_CHALLENGE_KEY) || localStorage.getItem(OAUTH_CHALLENGE_KEY);
      if (existingNonce && existingChallenge) {
        return existingChallenge;
      }
    }

    const randomBytes = new Uint8Array(32);
    window.crypto.getRandomValues(randomBytes);
    const nonce = toBase64Url(randomBytes);
    const digestBuffer = await window.crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(nonce)
    );
    const challenge = toBase64Url(new Uint8Array(digestBuffer));
    try {
      localStorage.setItem(OAUTH_NONCE_KEY, nonce);
      localStorage.setItem(OAUTH_CHALLENGE_KEY, challenge);
    } catch {
      // Ignore storage quota errors
    }
    try {
      sessionStorage.setItem(OAUTH_NONCE_KEY, nonce);
      sessionStorage.setItem(OAUTH_CHALLENGE_KEY, challenge);
    } catch {
      // Ignore sessionStorage errors
    }
    return challenge;
  } catch {
    return '';
  }
};

export const getOAuthGoogleStartUrl = () => {
  let challenge = '';
  try {
    challenge =
      sessionStorage.getItem(OAUTH_CHALLENGE_KEY) ||
      localStorage.getItem(OAUTH_CHALLENGE_KEY) ||
      '';
  } catch {
    challenge = '';
  }
  const params = new URLSearchParams();
  if (challenge) {
    params.set('cb', challenge);
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    params.set('fe', window.location.origin);
  }
  const query = params.toString();
  return query ? `${OAUTH2_GOOGLE_URL}?${query}` : OAUTH2_GOOGLE_URL;
};

export const notifyOAuthPopupResult = (payload) => {
  const message = {
    type: 'chatbot_oauth2_result',
    token: payload?.token || null,
    username: payload?.username || null,
    isNewOAuth: Boolean(payload?.isNewOAuth),
    error: payload?.error || null,
  };

  let delivered = false;
  if (typeof window !== 'undefined' && window.opener && window.opener !== window) {
    try {
      window.opener.postMessage(message, window.location.origin);
      delivered = true;
    } catch {
      // Ignore cross-origin opener postMessage failures
    }
  }
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const channel = new BroadcastChannel(OAUTH_CHANNEL_NAME);
      channel.postMessage(message);
      channel.close();
      delivered = true;
    } catch {
      // Ignore BroadcastChannel failures
    }
  }
  return delivered;
};

export const consumeStoredOAuthNonce = () => {
  let nonce = '';
  try {
    nonce =
      sessionStorage.getItem(OAUTH_NONCE_KEY) ||
      localStorage.getItem(OAUTH_NONCE_KEY) ||
      '';
  } catch {
    nonce = '';
  }
  try {
    sessionStorage.removeItem(OAUTH_NONCE_KEY);
    sessionStorage.removeItem(OAUTH_CHALLENGE_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
  try {
    localStorage.removeItem(OAUTH_NONCE_KEY);
    localStorage.removeItem(OAUTH_CHALLENGE_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
  return nonce;
};

export const exchangeOAuth2Handoff = async (handoffId, clientNonce = '') => {
  const response = await fetch(`${API_BASE_URL}/auth/oauth2/exchange`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ handoffId, clientNonce }),
  });
  const data = await handleResponse(response);
  if (data?.status === 'AUTHENTICATED' && data?.token) {
    clearGuestCache();
    clearSessionHistoryCache();
    setToken(data.token);
  }
  return data;
};

export const confirmOAuth2Handoff = async (handoffId, confirmToken) => {
  const response = await fetch(`${API_BASE_URL}/auth/oauth2/confirm`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ handoffId, confirmToken }),
  });
  const data = await handleResponse(response);
  if (data?.token) {
    clearGuestCache();
    clearSessionHistoryCache();
    setToken(data.token);
  }
  return data;
};

export const checkEmailExists = async (email) => {
  const response = await fetch(`${API_BASE_URL}/auth/check-email?email=${encodeURIComponent(email)}`, {
    method: 'GET',
    headers: getHeaders(),
  });
  const data = await handleResponse(response);
  return typeof data === 'object' && data !== null ? data : { exists: false };
};

export const checkUsernameExists = async (username) => {
  const response = await fetch(`${API_BASE_URL}/auth/check-username?username=${encodeURIComponent(username)}`, {
    method: 'GET',
    headers: getHeaders(),
  });
  const data = await handleResponse(response);
  return typeof data === 'object' && data !== null ? data : { exists: false };
};

export const sendForgotPasswordOtp = async (email) => {
  const response = await fetch(`${API_BASE_URL}/auth/forgot-password/send-otp`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ email }),
  });
  return await handleResponse(response);
};
export const forgotPassword = sendForgotPasswordOtp;
export const sendPasswordResetOtp = sendForgotPasswordOtp;

export const resetPasswordWithOtp = async (email, otp, newPassword) => {
  const response = await fetch(`${API_BASE_URL}/auth/reset-password`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ email, otp, newPassword }),
  });
  return await handleResponse(response);
};
export const resetPassword = resetPasswordWithOtp;
export const resetUserPassword = resetPasswordWithOtp;

export const getUserProfile = async () => {
  const response = await fetch(`${API_BASE_URL}/users/me`, {
    method: 'GET',
    headers: getHeaders(),
  });
  const data = await handleResponse(response);
  if (typeof data !== 'object' || data === null) {
    throw new Error('Invalid profile response from server');
  }
  return data;
};
export const getCurrentUser = getUserProfile;
export const getProfile = getUserProfile;
export const fetchUserProfile = getUserProfile;
export const getUser = getUserProfile;

export const updateUserProfile = async (profileData) => {
  const response = await fetch(`${API_BASE_URL}/users/profile`, {
    method: 'PUT',
    headers: getHeaders(),
    body: JSON.stringify(profileData),
  });
  const data = await handleResponse(response);
  if (data?.token) {
    clearGuestCache();
    setToken(data.token);
  }
  return data;
};
export const updateProfile = updateUserProfile;

export const setCredentials = async (username, password) => {
  const payload = typeof username === 'object' ? username : { username, password };
  const response = await fetch(`${API_BASE_URL}/auth/set-credentials`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await handleResponse(response);
  if (data.token) {
    clearGuestCache();
    setToken(data.token);
  }
  return data;
};
export const setUserCredentials = setCredentials;
export const setupCredentials = setCredentials;

export const changePassword = async (oldPassword, newPassword) => {
  const response = await fetch(`${API_BASE_URL}/users/change-password`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ oldPassword, newPassword }),
  });
  const data = await handleResponse(response);
  if (data?.token) {
    setToken(data.token);
  }
  return data;
};
export const changeUserPassword = changePassword;
export const updatePassword = changePassword;
export const updateUserPassword = changePassword;

export const deleteAccount = async (password) => {
  const response = await fetch(`${API_BASE_URL}/users/me`, {
    method: 'DELETE',
    headers: getHeaders(),
    body: JSON.stringify({ password }),
  });
  const result = await handleResponse(response);
  setToken(null);
  clearGuestCache();
  clearSessionHistoryCache();
  return result;
};
export const deleteUserAccount = deleteAccount;
export const deleteUser = deleteAccount;

export const logout = () => {
  setToken(null);
  clearGuestCache();
  clearSessionHistoryCache();
};
export const logoutUser = logout;
export const signOut = logout;

export const getChatSessions = async () => {
  const response = await fetch(`${API_BASE_URL}/chat/sessions`, {
    method: 'GET',
    headers: getHeaders(),
  });
  return await handleResponse(response);
};
export const getSessions = getChatSessions;
export const fetchSessions = getChatSessions;
export const getAllSessions = getChatSessions;

export const createSession = async (title = 'New chat') => {
  const response = await fetch(`${API_BASE_URL}/chat/sessions`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ title }),
  });
  return await handleResponse(response);
};
export const createChatSession = createSession;
export const createNewSession = createSession;

export const getSessionMessages = async (sessionId) => {
  const response = await fetch(`${API_BASE_URL}/chat/sessions/${sessionId}/messages`, {
    method: 'GET',
    headers: getHeaders(),
  });
  return await handleResponse(response);
};
export const getMessages = getSessionMessages;
export const fetchMessages = getSessionMessages;
export const fetchSessionMessages = getSessionMessages;

export const renameSession = async (sessionId, title) => {
  const response = await fetch(`${API_BASE_URL}/chat/sessions/${sessionId}`, {
    method: 'PATCH',
    headers: getHeaders(),
    body: JSON.stringify({ title }),
  });
  return await handleResponse(response);
};
export const updateSessionTitle = renameSession;
export const renameChatSession = renameSession;

export const deleteSession = async (sessionId) => {
  const response = await fetch(`${API_BASE_URL}/chat/sessions/${sessionId}`, {
    method: 'DELETE',
    headers: getHeaders(),
  });
  return await handleResponse(response);
};
export const deleteChatSession = deleteSession;
export const removeSession = deleteSession;

export const transcribeAudio = async (audioBlob, filename = 'voice.webm', language = 'auto') => {
  const formData = new FormData();
  formData.append('file', audioBlob, filename);
  if (language) {
    formData.append('language', language);
  }

  const response = await fetch(`${API_BASE_URL}/chat/transcribe`, {
    method: 'POST',
    headers: getHeaders(true),
    body: formData,
  });

  return await handleResponse(response);
};

export const streamMessage = async ({
  sessionId,
  message,
  files = [],
  onChunk,
  onError,
  onFinish,
  signal,
}) => {
  try {
    const hasFiles = files && files.length > 0;
    let fetchOptions;

    if (hasFiles) {
      const formData = new FormData();
      formData.append('text', message || '');
      files.slice(0, 3).forEach((file) => {
        formData.append('files', file);
      });

      fetchOptions = {
        method: 'POST',
        headers: {
          'X-Device-Id': getDeviceId(),
          ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
          Accept: 'text/event-stream, text/plain, */*',
        },
        body: formData,
        signal,
      };
    } else {
      fetchOptions = {
        method: 'POST',
        headers: {
          ...getHeaders(),
          Accept: 'text/event-stream, text/plain, */*',
        },
        body: JSON.stringify({ text: message }),
        signal,
      };
    }

    const response = await fetch(`${API_BASE_URL}/chat/${sessionId}/stream`, fetchOptions);

    if (response.status === 429) {
      const rawLimitText = await response.text();
      let errJson = null;
      try {
        errJson = JSON.parse(rawLimitText);
      } catch {
        // Fall back to default rate-limit notice when body is not JSON
      }
      const limitMsg = errJson?.message || 'Daily quota exceeded. Please sign in or try again after 24 hours.';
      if (onChunk) onChunk(limitMsg, true, errJson?.isGuest);
      if (onFinish) onFinish();
      return;
    }

    if (!response.ok) {
      const rawErr = await response.text();
      let cleanErr = `Streaming failed with status ${response.status}`;
      if (rawErr) {
        try {
          const parsed = JSON.parse(rawErr);
          cleanErr = parsed?.message || parsed?.error || cleanErr;
        } catch {
          cleanErr = rawErr.trim().startsWith('<') ? cleanErr : rawErr;
        }
      }
      throw new Error(cleanErr);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const events = buffer.replace(/\r\n/g, '\n').split('\n\n');
      buffer = events.pop() || '';

      for (const event of events) {
        if (!event) continue;
        const lines = event.split('\n');
        const dataLines = [];

        for (const line of lines) {
          if (line.startsWith('data:')) {
            const dataContent = line.slice(5);
            if (dataContent.trim() === '[DONE]') {
              if (onFinish) onFinish();
              return;
            }
            dataLines.push(dataContent);
          }
        }

        if (dataLines.length > 0 && onChunk) {
          const chunkText = dataLines.length === 1 && dataLines[0] === '' ? '\n' : dataLines.join('\n');
          onChunk(chunkText);
        }
      }
    }

    if (buffer.trim()) {
      const lines = buffer.replace(/\r\n/g, '\n').split('\n');
      const dataLines = [];
      for (const line of lines) {
        if (line.startsWith('data:')) {
          const dataContent = line.slice(5);
          if (dataContent.trim() !== '[DONE]') {
            dataLines.push(dataContent);
          }
        }
      }
      if (dataLines.length > 0 && onChunk) {
        const chunkText = dataLines.length === 1 && dataLines[0] === '' ? '\n' : dataLines.join('\n');
        onChunk(chunkText);
      }
    }

    if (onFinish) onFinish();
  } catch (err) {
    if (err.name === 'AbortError') {
      if (onFinish) onFinish();
      return;
    }
    if (onError) {
      onError(err);
    } else {
      console.error('SSE Stream error:', err);
    }
  }
};

export const sendMessageStream = streamMessage;
export const streamChatMessage = streamMessage;
export const streamChat = streamMessage;
export const sendChatMessage = streamMessage;

const chatApi = {
  API_BASE_URL,
  BASE_URL,
  OAUTH2_GOOGLE_URL,
  getDeviceId,
  getToken,
  getAuthToken,
  setToken,
  clearGuestCache,
  clearSessionHistoryCache,
  getHeaders,
  login,
  loginUser,
  signIn,
  guestLogin,
  loginAsGuest,
  register,
  registerUser,
  signUp,
  sendOtp,
  verifyOtpCode,
  registerWithOtp,
  sendLoginOtp,
  verifyLoginOtp,
  getOAuth2Status,
  OAUTH_CHANNEL_NAME,
  prepareOAuthClientBinding,
  getOAuthGoogleStartUrl,
  notifyOAuthPopupResult,
  consumeStoredOAuthNonce,
  exchangeOAuth2Handoff,
  confirmOAuth2Handoff,
  checkEmailExists,
  checkUsernameExists,
  sendForgotPasswordOtp,
  forgotPassword,
  sendPasswordResetOtp,
  resetPasswordWithOtp,
  resetPassword,
  resetUserPassword,
  getUserProfile,
  getCurrentUser,
  getProfile,
  fetchUserProfile,
  getUser,
  updateUserProfile,
  updateProfile,
  setCredentials,
  setUserCredentials,
  setupCredentials,
  changePassword,
  changeUserPassword,
  updatePassword,
  updateUserPassword,
  deleteAccount,
  deleteUserAccount,
  deleteUser,
  logout,
  logoutUser,
  signOut,
  getChatSessions,
  getSessions,
  fetchSessions,
  getAllSessions,
  createSession,
  createChatSession,
  createNewSession,
  getSessionMessages,
  getMessages,
  fetchMessages,
  fetchSessionMessages,
  renameSession,
  updateSessionTitle,
  renameChatSession,
  deleteSession,
  deleteChatSession,
  removeSession,
  streamMessage,
  sendMessageStream,
  streamChatMessage,
  streamChat,
  sendChatMessage,
  transcribeAudio,
};

export default chatApi;