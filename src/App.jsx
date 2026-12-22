import React, { useState, useEffect, useRef, useCallback } from 'react';
import { PanelLeft, User, LogIn, Menu } from 'lucide-react';
import Sidebar from './components/Sidebar';
import ChatBox from './components/ChatBox';
import MessageInput from './components/MessageInput';
import ThemeToggle from './components/ThemeToggle';
import Logo from './components/Logo';
import Login from './components/Login';
import ProfileModal from './components/ProfileModal';
import OAuthPasswordSetupModal from './components/OAuthPasswordSetupModal';
import DeleteConfirmModal from './components/DeleteConfirmModal';
import LogoutConfirmModal from './components/LogoutConfirmModal';
import GuestUpgradeModal from './components/GuestUpgradeModal';
import {
  getChatSessions,
  createSession,
  deleteSession,
  renameSession,
  getSessionMessages,
  streamMessage,
  getUserProfile,
  getToken,
  setToken,
  clearGuestCache,
  clearSessionHistoryCache,
  logout,
  consumeStoredOAuthNonce,
  exchangeOAuth2Handoff,
  notifyOAuthPopupResult,
  OAUTH_CHANNEL_NAME,
} from './api/ChatApi';

// Resolve OAuth2 URL callback parameters at most once per page load so React StrictMode double-mounts never drop tokens or errors
let initialOAuthResolutionPromise = null;
const resolveInitialOAuthCallback = () => {
  if (initialOAuthResolutionPromise) {
    return initialOAuthResolutionPromise;
  }

  initialOAuthResolutionPromise = (async () => {
    const urlParams = new URLSearchParams(window.location.search);
    const urlToken = urlParams.get('token');
    const urlUsername = urlParams.get('username');
    const urlError = urlParams.get('error');
    const urlOAuthHandoff = urlParams.get('oauth_handoff');
    const isNewOAuth = urlParams.get('new_oauth') === 'true';

    const hasOAuthParams = Boolean(urlToken || urlError || urlOAuthHandoff);
    if (hasOAuthParams) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    const isPopup = Boolean(window.opener && window.opener !== window);

    if (urlOAuthHandoff) {
      const clientNonce = consumeStoredOAuthNonce();
      try {
        const exchangeRes = await exchangeOAuth2Handoff(urlOAuthHandoff, clientNonce);
        if (exchangeRes?.status === 'AUTHENTICATED' && exchangeRes?.token) {
          if (isPopup) {
            notifyOAuthPopupResult({
              token: exchangeRes.token,
              username: exchangeRes.username || null,
              isNewOAuth: Boolean(exchangeRes.newOAuth),
            });
            window.close();
            return { kind: 'popup_closed' };
          }
          clearGuestCache();
          clearSessionHistoryCache();
          setToken(exchangeRes.token);
          return {
            kind: 'authenticated',
            username: exchangeRes.username || null,
            isNewOAuth: Boolean(exchangeRes.newOAuth),
          };
        }

        if (exchangeRes?.status === 'CONFIRMATION_REQUIRED' && exchangeRes?.confirmToken) {
          return {
            kind: 'confirm',
            pendingConfirm: {
              handoffId: urlOAuthHandoff,
              confirmToken: exchangeRes.confirmToken,
              email: exchangeRes.email || '',
              username: exchangeRes.username || '',
            },
          };
        }

        const fallbackErr = exchangeRes?.error || 'Google sign-in could not be completed. Please try again.';
        if (isPopup) {
          notifyOAuthPopupResult({ error: fallbackErr });
          window.close();
          return { kind: 'popup_closed' };
        }
        return { kind: 'error', error: fallbackErr };
      } catch (err) {
        const errMsg = err?.message || 'Google sign-in failed. Please try again.';
        if (isPopup) {
          notifyOAuthPopupResult({ error: errMsg });
          window.close();
          return { kind: 'popup_closed' };
        }
        return { kind: 'error', error: errMsg };
      }
    }

    if (urlError) {
      if (isPopup) {
        notifyOAuthPopupResult({ error: urlError });
        window.close();
        return { kind: 'popup_closed' };
      }
      return { kind: 'error', error: urlError };
    }

    if (urlToken) {
      if (isPopup) {
        notifyOAuthPopupResult({
          token: urlToken,
          username: urlUsername || null,
          isNewOAuth,
        });
        window.close();
        return { kind: 'popup_closed' };
      }
      clearGuestCache();
      clearSessionHistoryCache();
      setToken(urlToken);
      return {
        kind: 'authenticated',
        username: urlUsername || null,
        isNewOAuth,
      };
    }

    return { kind: 'none' };
  })();

  return initialOAuthResolutionPromise;
};

// Local cache helpers so switching between sessions feels instant while syncing with PostgreSQL
const getCachedMessages = (sessionId) => {
  if (!sessionId) return null;
  try {
    const raw = localStorage.getItem(`chat_history_session_${sessionId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const setCachedMessages = (sessionId, msgs) => {
  if (!sessionId || !Array.isArray(msgs)) return;
  try {
    localStorage.setItem(`chat_history_session_${sessionId}`, JSON.stringify(msgs));
  } catch {
    // Ignore storage quota errors
  }
};

const removeCachedMessages = (sessionId) => {
  if (!sessionId) return;
  try {
    localStorage.removeItem(`chat_history_session_${sessionId}`);
  } catch {
    // Ignore storage access errors
  }
};

const normalizeServerMessages = (history) => {
  if (!Array.isArray(history)) return [];
  return history.map((m, idx) => {
    let rawText = m.text || m.content || '';
    let attachments = Array.isArray(m.attachments) ? m.attachments : [];

    // Convert legacy "[Attached N File(s)]" suffix into an attachment pill when structured attachments are absent
    const legacyMatch = rawText.match(/\s*\[Attached\s+(\d+)\s+File\(s\)\]$/i);
    if (legacyMatch) {
      rawText = rawText.slice(0, legacyMatch.index).trim();
      if (attachments.length === 0) {
        const count = Number(legacyMatch[1]) || 1;
        attachments = [{ name: `${count} Attached File${count > 1 ? 's' : ''}` }];
      }
    }

    return {
      id: m.id || `msg_${idx}`,
      role: m.sender?.toLowerCase() === 'user' ? 'user' : 'assistant',
      sender: m.sender,
      text: rawText,
      content: rawText,
      attachments,
    };
  });
};

const getInitialIsMobile = () =>
  typeof window !== 'undefined' ? window.innerWidth < 768 : false;

const App = () => {
  const [isMobile, setIsMobile] = useState(getInitialIsMobile);
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => !getInitialIsMobile());
  const prevIsMobileRef = useRef(getInitialIsMobile());

  const [user, setUser] = useState(null);
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [loginInitialMode, setLoginInitialMode] = useState('welcome');
  const [loginInitialError, setLoginInitialError] = useState('');
  const [loginInitialEmail, setLoginInitialEmail] = useState('');
  const [pendingOAuthConfirm, setPendingOAuthConfirm] = useState(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isGuestUpgradeOpen, setIsGuestUpgradeOpen] = useState(false);
  const [isOAuthPasswordOpen, setIsOAuthPasswordOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isStreaming, setIsStreaming] = useState(false);

  const abortControllerRef = useRef(null);
  const isStreamingRef = useRef(false);
  const newCreatedSessionIdRef = useRef(null);

  const streamQueueRef = useRef('');
  const displayedContentRef = useRef('');
  const streamTimerRef = useRef(null);
  const networkDoneRef = useRef(false);

  useEffect(() => {
    isStreamingRef.current = isStreaming;
  }, [isStreaming]);

  useEffect(() => {
    return () => {
      if (streamTimerRef.current) {
        clearInterval(streamTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (prevIsMobileRef.current !== mobile) {
        prevIsMobileRef.current = mobile;
        setIsSidebarOpen(!mobile);
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Load all sessions for the authenticated user and select the most recent session
  const fetchAndHydrateSessions = useCallback(async (selectLatest = true) => {
    try {
      const data = await getChatSessions();
      const list = Array.isArray(data) ? data : [];
      setSessions(list);

      if (list.length > 0 && selectLatest) {
        const targetId = list[0].id;
        setActiveSessionId(targetId);

        // Pre-populate from embedded messages or fetch from server
        if (Array.isArray(list[0].messages) && list[0].messages.length > 0) {
          const normalized = normalizeServerMessages(list[0].messages);
          setMessages(normalized);
          setCachedMessages(targetId, normalized);
        } else {
          const remoteHistory = await getSessionMessages(targetId);
          const normalized = normalizeServerMessages(remoteHistory);
          setMessages(normalized);
          setCachedMessages(targetId, normalized);
        }
      } else if (list.length === 0) {
        setActiveSessionId(null);
        setMessages([]);
      }
    } catch (err) {
      console.warn('Could not load sessions:', err);
      setSessions([]);
    }
  }, []);

  // Initialize authentication and load user's saved sessions on page load
  useEffect(() => {
    let cancelled = false;

    const initAuth = async () => {
      const oauthOutcome = await resolveInitialOAuthCallback();
      if (cancelled || oauthOutcome.kind === 'popup_closed') {
        return;
      }

      if (oauthOutcome.kind === 'confirm') {
        setPendingOAuthConfirm(oauthOutcome.pendingConfirm);
        setLoginInitialMode('oauth_confirm');
        setIsLoginOpen(true);
        return;
      }

      if (oauthOutcome.kind === 'error') {
        setLoginInitialError(oauthOutcome.error);
        setLoginInitialMode('welcome');
        setIsLoginOpen(true);
        return;
      }

      const oauthAuthenticated = oauthOutcome.kind === 'authenticated';
      if (oauthAuthenticated) {
        if (oauthOutcome.username) {
          setUser({
            username: oauthOutcome.username,
            isGuest: false,
            isPasswordSet: !oauthOutcome.isNewOAuth,
          });
        }
        if (oauthOutcome.isNewOAuth) {
          setIsOAuthPasswordOpen(true);
        }
      }

      const token = getToken();
      if (!token) {
        setUser(null);
        setLoginInitialMode('welcome');
        setIsLoginOpen(true);
        return;
      }

      try {
        const profile = await getUserProfile();
        if (cancelled) return;
        setUser(profile);
        setIsLoginOpen(false);

        const isGuestUser = profile?.isGuest ?? profile?.guest ?? false;
        const hasPassword = profile?.isPasswordSet ?? profile?.passwordSet ?? false;

        if (!isGuestUser && !hasPassword) {
          setIsOAuthPasswordOpen(true);
        }

        await fetchAndHydrateSessions(true);
      } catch (err) {
        if (cancelled) return;
        console.warn('Profile validation warning:', err);
        if (!oauthAuthenticated) {
          logout();
          setUser(null);
          setLoginInitialMode('welcome');
          setIsLoginOpen(true);
        } else {
          await fetchAndHydrateSessions(true);
        }
      }
    };

    initAuth();
    return () => {
      cancelled = true;
    };
  }, [fetchAndHydrateSessions]);

  // Listen for OAuth2 completion results from popup windows or cross-tab BroadcastChannel
  useEffect(() => {
    const applyOAuthResult = async (payload) => {
      if (!payload || payload.type !== 'chatbot_oauth2_result') return;

      if (payload.error) {
        setPendingOAuthConfirm(null);
        setLoginInitialError(payload.error);
        setLoginInitialMode('welcome');
        setIsLoginOpen(true);
        return;
      }

      if (payload.token) {
        clearGuestCache();
        clearSessionHistoryCache();
        setToken(payload.token);
        setLoginInitialError('');
        setPendingOAuthConfirm(null);
        setIsLoginOpen(false);

        try {
          const profile = await getUserProfile();
          setUser(profile);
          const isGuestUser = profile?.isGuest ?? profile?.guest ?? false;
          const hasPassword = profile?.isPasswordSet ?? profile?.passwordSet ?? false;
          if (payload.isNewOAuth || (!isGuestUser && !hasPassword)) {
            setIsOAuthPasswordOpen(true);
          }
          await fetchAndHydrateSessions(true);
        } catch {
          if (payload.username) {
            setUser({
              username: payload.username,
              isGuest: false,
              isPasswordSet: !payload.isNewOAuth,
            });
          }
          if (payload.isNewOAuth) {
            setIsOAuthPasswordOpen(true);
          }
        }
      }
    };

    const handleWindowMessage = (event) => {
      if (event.origin !== window.location.origin) return;
      applyOAuthResult(event.data);
    };

    window.addEventListener('message', handleWindowMessage);

    let channel = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(OAUTH_CHANNEL_NAME);
        channel.onmessage = (event) => applyOAuthResult(event.data);
      } catch {
        channel = null;
      }
    }

    return () => {
      window.removeEventListener('message', handleWindowMessage);
      if (channel) {
        channel.close();
      }
    };
  }, [fetchAndHydrateSessions]);

  const handleProfileUpdated = async () => {
    try {
      const updatedProfile = await getUserProfile();
      setUser(updatedProfile);
    } catch (err) {
      console.error('Failed to reload user profile:', err);
    }
  };

  // Load messages whenever user switches activeSessionId in the sidebar
  useEffect(() => {
    const loadMessagesForActiveSession = async () => {
      if (!activeSessionId) {
        setMessages([]);
        return;
      }

      if (isStreamingRef.current || newCreatedSessionIdRef.current === activeSessionId) {
        newCreatedSessionIdRef.current = null;
        return;
      }

      // Show cached messages immediately for zero-latency switching
      const cached = getCachedMessages(activeSessionId);
      if (cached && cached.length > 0) {
        setMessages(cached);
      }

      try {
        const history = await getSessionMessages(activeSessionId);
        if (Array.isArray(history)) {
          const normalized = normalizeServerMessages(history);
          setMessages(normalized);
          setCachedMessages(activeSessionId, normalized);
        }
      } catch (err) {
        console.warn('Failed to load session messages:', err);
        if (!cached) setMessages([]);
      }
    };

    loadMessagesForActiveSession();
  }, [activeSessionId]);

  const handleNewChat = async () => {
    if (isStreaming) {
      handleStopGeneration();
    }

    if (messages.length === 0 && activeSessionId) {
      const currentSession = sessions.find((s) => s.id === activeSessionId);
      if (currentSession && (currentSession.title === 'New chat' || currentSession.title === 'New Chat')) {
        return;
      }
    }

    try {
      const newSession = await createSession('New Chat');
      newCreatedSessionIdRef.current = newSession.id;
      setSessions((prev) => [newSession, ...prev.filter((s) => s.id !== newSession.id)]);
      setActiveSessionId(newSession.id);
      setMessages([]);
    } catch (err) {
      console.error('Failed to create new session:', err);
      setActiveSessionId(null);
      setMessages([]);
    }
  };

  const handleSelectSession = (sessionId) => {
    if (sessionId === activeSessionId) {
      return;
    }
    if (isStreaming) {
      handleStopGeneration();
    }
    newCreatedSessionIdRef.current = null;
    setActiveSessionId(sessionId);
  };

  const handleDeleteSession = async (sessionId) => {
    try {
      await deleteSession(sessionId);
      removeCachedMessages(sessionId);

      const remaining = sessions.filter((s) => s.id !== sessionId);
      setSessions(remaining);

      if (activeSessionId === sessionId) {
        if (remaining.length > 0) {
          setActiveSessionId(remaining[0].id);
        } else {
          setActiveSessionId(null);
          setMessages([]);
        }
      }
    } catch (err) {
      console.error('Failed to delete chat session:', err);
    }
  };

  const handleRenameSession = async (sessionId, newTitle) => {
    try {
      await renameSession(sessionId, newTitle);
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, title: newTitle } : s))
      );
    } catch (err) {
      console.error('Failed to rename session:', err);
    }
  };

  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (streamTimerRef.current) {
      clearInterval(streamTimerRef.current);
      streamTimerRef.current = null;
    }
    streamQueueRef.current = '';
    networkDoneRef.current = true;
    setIsStreaming(false);
    isStreamingRef.current = false;
  };

  const startSmoothTicker = (sessionIdForSync) => {
    if (streamTimerRef.current) {
      clearInterval(streamTimerRef.current);
    }

    streamTimerRef.current = setInterval(() => {
      const queue = streamQueueRef.current;
      if (queue.length > 0) {
        const charsToTake = Math.max(2, Math.min(14, Math.ceil(queue.length / 8)));
        const nextSlice = queue.slice(0, charsToTake);
        streamQueueRef.current = queue.slice(charsToTake);
        displayedContentRef.current += nextSlice;
        const snapshot = displayedContentRef.current;

        setMessages((prev) => {
          const updated = [...prev];
          const lastIdx = updated.length - 1;
          if (lastIdx >= 0 && updated[lastIdx].role === 'assistant') {
            updated[lastIdx] = {
              ...updated[lastIdx],
              text: snapshot,
              content: snapshot,
            };
          }
          if (sessionIdForSync) {
            setCachedMessages(sessionIdForSync, updated);
          }
          return updated;
        });
      } else if (networkDoneRef.current) {
        clearInterval(streamTimerRef.current);
        streamTimerRef.current = null;
        setIsStreaming(false);
        isStreamingRef.current = false;
        abortControllerRef.current = null;

        // Sync persisted messages and updated session title from PostgreSQL after stream finishes
        if (sessionIdForSync) {
          setTimeout(() => {
            getSessionMessages(sessionIdForSync)
              .then((history) => {
                if (Array.isArray(history) && history.length > 0) {
                  const normalized = normalizeServerMessages(history);
                  setMessages((prev) => {
                    const lastPrev = prev[prev.length - 1];
                    if (lastPrev?.isRateLimitError || lastPrev?.isFileSizeError) {
                      return prev;
                    }

                    // Preserve non-persisted local guard/error reply if server history ends on a user turn
                    const lastNorm = normalized[normalized.length - 1];
                    if (lastPrev?.role === 'assistant' && lastPrev.text && lastNorm?.role === 'user') {
                      const prevUser = prev[prev.length - 2];
                      const merged = normalized.map((m, i) =>
                        i === normalized.length - 1 && prevUser?.attachments?.length && !m.attachments?.length
                          ? { ...m, attachments: prevUser.attachments }
                          : m
                      );
                      const withReply = [...merged, lastPrev];
                      setCachedMessages(sessionIdForSync, withReply);
                      return withReply;
                    }

                    setCachedMessages(sessionIdForSync, normalized);
                    return normalized;
                  });
                }
              })
              .catch(() => {});

            getChatSessions()
              .then((updatedSessions) => {
                if (Array.isArray(updatedSessions)) {
                  setSessions(updatedSessions);
                }
              })
              .catch(() => {});
          }, 350);
        }
      }
    }, 18);
  };

  const handleSendMessage = async (text, files = []) => {
    if ((!text.trim() && files.length === 0) || isStreaming) return;

    const token = getToken();
    if (!token || !user) {
      setLoginInitialMode('welcome');
      setIsLoginOpen(true);
      return;
    }

    let currentSessionId = activeSessionId;
    const cleanPrompt = text.trim();
    const generatedTitle =
      cleanPrompt.length > 32
        ? cleanPrompt.slice(0, 32) + '...'
        : cleanPrompt || (files[0] ? files[0].name : 'New Chat');

    if (!currentSessionId) {
      try {
        const newSession = await createSession(generatedTitle);
        currentSessionId = newSession.id;
        newCreatedSessionIdRef.current = currentSessionId;
        setActiveSessionId(currentSessionId);
        setSessions((prev) => [newSession, ...prev.filter((s) => s.id !== currentSessionId)]);
      } catch (err) {
        console.error('Failed to create new session:', err);
        setMessages((prev) => [
          ...prev,
          {
            id: 'err_' + Date.now(),
            role: 'assistant',
            sender: 'assistant',
            text: 'Failed to create chat session. Please verify your connection or sign in again.',
            content: 'Failed to create chat session. Please verify your connection or sign in again.',
            isError: true,
          },
        ]);
        return;
      }
    } else {
      const currentSession = sessions.find((s) => s.id === currentSessionId);
      if (currentSession && (!currentSession.title || currentSession.title.toLowerCase() === 'new chat')) {
        setSessions((prev) =>
          prev.map((s) => (s.id === currentSessionId ? { ...s, title: generatedTitle } : s))
        );
      }
    }

    const userMessage = {
      id: 'msg_' + Date.now(),
      sender: 'user',
      role: 'user',
      text: cleanPrompt,
      content: cleanPrompt,
      attachments: files.map((f) => ({ name: f.name, type: f.type || '' })),
    };

    const assistantPlaceholder = {
      id: 'msg_ai_' + (Date.now() + 1),
      sender: 'assistant',
      role: 'assistant',
      text: '',
      content: '',
    };

    streamQueueRef.current = '';
    displayedContentRef.current = '';
    networkDoneRef.current = false;

    setMessages((prev) => {
      const next = [...prev, userMessage, assistantPlaceholder];
      if (currentSessionId) setCachedMessages(currentSessionId, next);
      return next;
    });

    setIsStreaming(true);
    isStreamingRef.current = true;

    abortControllerRef.current = new AbortController();
    startSmoothTicker(currentSessionId);

    await streamMessage({
      sessionId: currentSessionId,
      message: cleanPrompt,
      files,
      signal: abortControllerRef.current.signal,
      onChunk: (chunk, isRateLimit = false, isGuestLimit = false) => {
        if (isRateLimit) {
          if (streamTimerRef.current) {
            clearInterval(streamTimerRef.current);
            streamTimerRef.current = null;
          }
          streamQueueRef.current = '';
          networkDoneRef.current = true;
          setIsStreaming(false);
          isStreamingRef.current = false;

          setMessages((prev) => {
            const updated = [...prev];
            const lastIdx = updated.length - 1;
            if (lastIdx >= 0 && updated[lastIdx].role === 'assistant') {
              updated[lastIdx] = {
                ...updated[lastIdx],
                text: chunk,
                content: chunk,
                isRateLimitError: true,
                isGuestError: Boolean(isGuestLimit),
              };
            }
            return updated;
          });
          return;
        }

        streamQueueRef.current += chunk;
      },
      onError: (err) => {
        console.error('SSE Stream error:', err);
        if (streamTimerRef.current) {
          clearInterval(streamTimerRef.current);
          streamTimerRef.current = null;
        }
        streamQueueRef.current = '';
        networkDoneRef.current = true;
        setIsStreaming(false);
        isStreamingRef.current = false;

        setMessages((prev) => {
          const updated = [...prev];
          const lastIdx = updated.length - 1;
          if (lastIdx >= 0 && updated[lastIdx].role === 'assistant') {
            updated[lastIdx] = {
              ...updated[lastIdx],
              text: displayedContentRef.current || 'An error occurred while generating the response. Please check server logs.',
              content: displayedContentRef.current || 'An error occurred while generating the response. Please check server logs.',
              isError: true,
            };
          }
          return updated;
        });
      },
      onFinish: () => {
        networkDoneRef.current = true;
      },
    });
  };

  // Handle login/registration completion: load saved sessions for returning users or open a fresh chat for new accounts
  const handleLoginSuccess = async (userData, isNewRegistration = false) => {
    setActiveSessionId(null);
    setMessages([]);
    setSessions([]);

    try {
      const fullProfile = await getUserProfile();
      setUser(fullProfile);

      const isGuestUser = fullProfile?.isGuest ?? fullProfile?.guest ?? false;
      const hasPassword = fullProfile?.isPasswordSet ?? fullProfile?.passwordSet ?? false;

      if (!isGuestUser && !hasPassword) {
        setIsOAuthPasswordOpen(true);
      }
    } catch {
      setUser(userData);
    }

    setIsLoginOpen(false);

    if (isNewRegistration) {
      setActiveSessionId(null);
      setMessages([]);
      setSessions([]);
      return;
    }

    await fetchAndHydrateSessions(true);
  };

  const handleLogout = () => {
    if (isStreaming) {
      handleStopGeneration();
    }
    logout();
    setUser(null);
    setSessions([]);
    setActiveSessionId(null);
    setMessages([]);
    setIsProfileOpen(false);
    setIsOAuthPasswordOpen(false);
    setIsLogoutConfirmOpen(false);
    setPendingOAuthConfirm(null);
    setLoginInitialError('');
    setLoginInitialEmail('');
    setLoginInitialMode('login');
    setIsLoginOpen(true);
  };

  const handleAccountDeleted = () => {
    if (isStreaming) {
      handleStopGeneration();
    }
    logout();
    setUser(null);
    setSessions([]);
    setActiveSessionId(null);
    setMessages([]);
    setIsDeleteConfirmOpen(false);
    setIsProfileOpen(false);
    setIsOAuthPasswordOpen(false);
    setPendingOAuthConfirm(null);
    setLoginInitialError('');
    setLoginInitialEmail('');
    setLoginInitialMode('welcome');
    setIsLoginOpen(true);
  };

  const isGuest = Boolean(!user || user.isGuest === true || user.guest === true);

  return (
    <div className="flex h-[100dvh] w-screen overflow-hidden bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      {isMobile && isSidebarOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs"
        />
      )}

      <div
        className={`${
          isMobile
            ? 'fixed inset-y-0 left-0 z-40 shadow-2xl'
            : 'relative'
        }`}
      >
        <Sidebar
          isOpen={isSidebarOpen}
          isMobile={isMobile}
          onClose={() => setIsSidebarOpen(false)}
          sessions={sessions}
          activeSessionId={activeSessionId}
          onSelectSession={handleSelectSession}
          onNewChat={handleNewChat}
          onDeleteSession={handleDeleteSession}
          onRenameSession={handleRenameSession}
          user={user}
          onProfileUpdated={handleProfileUpdated}
          onOpenLogin={(initialView = 'welcome') => {
            setLoginInitialMode(initialView);
            setIsLoginOpen(true);
          }}
          onOpenProfile={() => setIsProfileOpen(true)}
          onOpenSettings={() => setIsProfileOpen(true)}
          onToggle={() => setIsSidebarOpen(!isSidebarOpen)}
        />
      </div>

      <div className="flex-1 flex flex-col h-full min-w-0 relative">
        <header className="h-14 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between px-4 z-10 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-sm shrink-0">
          <div className="flex items-center gap-2.5">
            {(!isSidebarOpen || isMobile) && (
              <button
                type="button"
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 transition-colors"
                aria-label="Toggle sidebar"
              >
                {isMobile ? <Menu className="w-5 h-5" /> : <PanelLeft className="w-5 h-5" />}
              </button>
            )}

            {(!isSidebarOpen || isMobile) && (
              <div className="flex items-center gap-2 select-none">
                <Logo size={28} />
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-zinc-900 dark:text-zinc-100 tracking-tight text-sm sm:text-base">
                    Chat<span className="text-blue-500">Bot</span>
                  </span>
                  <span className="px-1.5 py-0.5 text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400 rounded-md border border-blue-500/20 dark:border-blue-500/30">
                    AI
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />

            {isMobile && isGuest && user && (
              <button
                type="button"
                onClick={() => {
                  setLoginInitialMode('welcome');
                  setIsLoginOpen(true);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 text-xs font-medium rounded-lg transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Register</span>
              </button>
            )}

            {isMobile && !isGuest && user && (
              <button
                type="button"
                onClick={() => setIsProfileOpen(true)}
                className="w-8 h-8 rounded-full border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 overflow-hidden text-zinc-700 dark:text-zinc-200 flex items-center justify-center font-semibold text-xs"
                title="Profile & Settings"
              >
                {user?.profilePic ? (
                  <img
                    src={user.profilePic}
                    alt="Profile"
                    className="w-full h-full object-cover rounded-full"
                  />
                ) : (
                  user?.username?.[0]?.toUpperCase() || <User className="w-4 h-4" />
                )}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 md:px-0 flex flex-col">
          <ChatBox
            messages={messages}
            isStreaming={isStreaming}
            onOpenLogin={() => {
              setLoginInitialMode('welcome');
              setIsLoginOpen(true);
            }}
          />
        </main>

        <footer className="shrink-0 p-4 max-w-4xl w-full mx-auto">
          <MessageInput
            onSendMessage={handleSendMessage}
            isStreaming={isStreaming}
            onStopStreaming={handleStopGeneration}
            onStopGeneration={handleStopGeneration}
          />
        </footer>
      </div>

      {isLoginOpen && (
        <Login
          key={pendingOAuthConfirm ? `oauth-${pendingOAuthConfirm.handoffId}` : 'auth-modal'}
          isOpen={isLoginOpen}
          initialMode={loginInitialMode}
          initialError={loginInitialError}
          initialEmail={loginInitialEmail}
          pendingOAuthConfirm={pendingOAuthConfirm}
          canClose={Boolean(user)}
          onClearInitialError={() => {
            setLoginInitialError('');
            setLoginInitialEmail('');
          }}
          onClearOAuthConfirm={() => {
            setPendingOAuthConfirm(null);
            setLoginInitialMode('welcome');
          }}
          onClose={() => {
            if (user) setIsLoginOpen(false);
          }}
          onSuccess={handleLoginSuccess}
          onLoginSuccess={handleLoginSuccess}
        />
      )}

      {isProfileOpen && (
        <ProfileModal
          isOpen={isProfileOpen}
          onClose={() => setIsProfileOpen(false)}
          currentUser={user}
          onProfileUpdated={handleProfileUpdated}
          onOpenLogoutConfirm={() => {
            setIsProfileOpen(false);
            setIsLogoutConfirmOpen(true);
          }}
          onOpenDeleteConfirm={() => {
            setIsProfileOpen(false);
            setIsDeleteConfirmOpen(true);
          }}
          onOpenLogin={(targetMode = 'login') => {
            setIsProfileOpen(false);
            setLoginInitialMode(targetMode);
            setIsLoginOpen(true);
          }}
          onOpenGuestUpgrade={() => {
            setIsProfileOpen(false);
            setIsGuestUpgradeOpen(true);
          }}
          onOpenForgotPassword={(userEmail) => {
            setIsProfileOpen(false);
            setLoginInitialEmail(userEmail || '');
            setLoginInitialMode('forgot_email');
            setIsLoginOpen(true);
          }}
        />
      )}

      {isGuestUpgradeOpen && (
        <GuestUpgradeModal
          isOpen={isGuestUpgradeOpen}
          onClose={() => setIsGuestUpgradeOpen(false)}
          onSuccess={handleLoginSuccess}
        />
      )}

      {isLogoutConfirmOpen && (
        <LogoutConfirmModal
          isOpen={isLogoutConfirmOpen}
          onClose={() => setIsLogoutConfirmOpen(false)}
          onConfirm={handleLogout}
        />
      )}

      {isOAuthPasswordOpen && (
        <OAuthPasswordSetupModal
          isOpen={isOAuthPasswordOpen}
          initialUsername={user?.username}
          onSkip={() => setIsOAuthPasswordOpen(false)}
          onSuccess={() => {
            setIsOAuthPasswordOpen(false);
            getUserProfile()
              .then((data) => {
                setUser(data);
                fetchAndHydrateSessions(!activeSessionId);
              })
              .catch((err) => {
                console.warn('Failed to reload profile after credential setup:', err);
              });
          }}
        />
      )}

      {isDeleteConfirmOpen && (
        <DeleteConfirmModal
          isOpen={isDeleteConfirmOpen}
          onClose={() => setIsDeleteConfirmOpen(false)}
          currentUser={user}
          onDeleted={handleAccountDeleted}
          onSuccess={handleAccountDeleted}
        />
      )}
    </div>
  );
};

export default App;