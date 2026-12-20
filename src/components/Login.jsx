import React, { useState, useEffect, useRef } from 'react';
import {
  Mail,
  Lock,
  User,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  LogIn as LogInIcon,
  UserPlus,
  UserCheck,
  ShieldCheck,
  Eye,
  EyeOff,
  Loader2,
  X,
} from 'lucide-react';
import {
  login,
  guestLogin,
  sendOtp,
  verifyOtpCode,
  registerWithOtp,
  checkEmailExists,
  checkUsernameExists,
  sendForgotPasswordOtp,
  resetPasswordWithOtp,
  getOAuth2Status,
  prepareOAuthClientBinding,
  getOAuthGoogleStartUrl,
  notifyOAuthPopupResult,
  confirmOAuth2Handoff,
  OAUTH2_GOOGLE_URL,
} from '../api/ChatApi';
import Logo from './Logo';
import PasswordStrengthIndicator from './PasswordStrengthIndicator';

const INPUT_CLASS =
  'w-full h-10 pl-10 pr-4 rounded-lg text-sm border transition-colors bg-zinc-50 border-zinc-200 text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-900/5 dark:bg-zinc-900 dark:border-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500 dark:focus:border-zinc-600 dark:focus:ring-white/10';

const PasswordInput = ({
  value,
  onChange,
  placeholder,
  show,
  onToggle,
  autoComplete,
  errorBorder = false,
  ariaLabel = 'Toggle password visibility',
}) => (
  <div className="relative">
    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 dark:text-zinc-500 pointer-events-none" />
    <input
      type={show ? 'text' : 'password'}
      required
      autoComplete={autoComplete}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={`w-full h-10 pl-10 pr-10 rounded-lg text-sm border transition-colors bg-zinc-50 text-zinc-900 placeholder-zinc-400 focus:outline-none focus:ring-2 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder-zinc-500 ${
        errorBorder
          ? 'border-red-500 focus:border-red-500 focus:ring-red-500/15'
          : 'border-zinc-200 focus:border-zinc-400 focus:ring-zinc-900/5 dark:border-zinc-800 dark:focus:border-zinc-600 dark:focus:ring-white/10'
      }`}
    />
    <button
      type="button"
      onClick={onToggle}
      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-100 transition-colors"
      aria-label={ariaLabel}
    >
      {show ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
    </button>
  </div>
);

const Login = ({
  isOpen,
  initialMode = 'welcome',
  initialError = '',
  initialEmail = '',
  pendingOAuthConfirm = null,
  canClose = false,
  onClose,
  onSuccess,
  onLoginSuccess,
  onClearInitialError,
  onClearOAuthConfirm,
}) => {
  const [mode, setMode] = useState(pendingOAuthConfirm ? 'oauth_confirm' : (initialMode || 'welcome'));
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleAvailable, setGoogleAvailable] = useState(true);
  const [error, setError] = useState(initialError || '');
  const [successMsg, setSuccessMsg] = useState('');
  const popupMonitorRef = useRef(null);

  // Form field states
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [email, setEmail] = useState(initialEmail || '');
  const [prevSyncProps, setPrevSyncProps] = useState({
    isOpen,
    initialMode,
    initialError,
    initialEmail,
    handoffId: pendingOAuthConfirm?.handoffId || null,
  });

  if (
    prevSyncProps.isOpen !== isOpen ||
    prevSyncProps.initialMode !== initialMode ||
    prevSyncProps.initialError !== initialError ||
    prevSyncProps.initialEmail !== initialEmail ||
    prevSyncProps.handoffId !== (pendingOAuthConfirm?.handoffId || null)
  ) {
    setPrevSyncProps({
      isOpen,
      initialMode,
      initialError,
      initialEmail,
      handoffId: pendingOAuthConfirm?.handoffId || null,
    });
    if (isOpen) {
      if (pendingOAuthConfirm && prevSyncProps.handoffId !== pendingOAuthConfirm.handoffId) {
        setMode('oauth_confirm');
      } else if (initialMode && prevSyncProps.initialMode !== initialMode && !pendingOAuthConfirm) {
        setMode(initialMode);
      }
      if (initialError && prevSyncProps.initialError !== initialError) {
        setError(initialError);
        setGoogleLoading(false);
      }
      if (initialEmail && prevSyncProps.initialEmail !== initialEmail) {
        setEmail(initialEmail);
      }
    }
  }
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [forgotDisplayTarget, setForgotDisplayTarget] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Password visibility toggle states
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showConfirmResetPassword, setShowConfirmResetPassword] = useState(false);

  // Live availability states
  const [emailExists, setEmailExists] = useState(false);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [usernameExists, setUsernameExists] = useState(false);
  const [checkingUsername, setCheckingUsername] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;
    prepareOAuthClientBinding();
    getOAuth2Status()
      .then((res) => {
        if (active && typeof res?.googleConfigured === 'boolean') {
          setGoogleAvailable(res.googleConfigured);
        }
      })
      .catch(() => {
        // Keep Google sign-in enabled if status diagnostic is temporarily unreachable
      });

    const handlePageShow = () => {
      setGoogleLoading(false);
    };
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      active = false;
      window.removeEventListener('pageshow', handlePageShow);
      if (popupMonitorRef.current) {
        clearInterval(popupMonitorRef.current);
        popupMonitorRef.current = null;
      }
    };
  }, [isOpen]);

  useEffect(() => {
    const trimmed = email.trim();
    if (mode !== 'register_email' || !trimmed || !trimmed.includes('@')) {
      return;
    }

    const timer = setTimeout(async () => {
      setCheckingEmail(true);
      try {
        const res = await checkEmailExists(trimmed);
        setEmailExists(Boolean(res?.exists));
      } catch {
        setEmailExists(false);
      } finally {
        setCheckingEmail(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [email, mode]);

  useEffect(() => {
    const trimmed = username.trim();
    if (mode !== 'register_password' || !trimmed || trimmed.length < 2 || trimmed.toLowerCase().startsWith('guest_')) {
      return;
    }

    const timer = setTimeout(async () => {
      setCheckingUsername(true);
      try {
        const res = await checkUsernameExists(trimmed);
        setUsernameExists(Boolean(res?.exists));
      } catch {
        setUsernameExists(false);
      } finally {
        setCheckingUsername(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [username, mode]);

  if (!isOpen) return null;

  const handleAuthSuccess = (userData, isNewRegistration = false) => {
    const callback = onLoginSuccess || onSuccess;
    if (callback) callback(userData, isNewRegistration);
    if (onClose) onClose();
  };

  const switchMode = (newMode) => {
    setMode(newMode);
    setError('');
    setSuccessMsg('');
    if (onClearInitialError) onClearInitialError();
    setEmailExists(false);
    setCheckingEmail(false);
    setUsernameExists(false);
    setCheckingUsername(false);
  };

  const handleGuestEntry = async () => {
    try {
      setLoading(true);
      setError('');
      const data = await guestLogin();
      handleAuthSuccess(data.user || data, false);
    } catch (err) {
      setError(err.message || 'Failed to initialize guest session.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (!emailOrUsername.trim() || !password) {
      setError('Please provide your username/email and password.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      const data = await login(emailOrUsername.trim(), password);
      handleAuthSuccess(data.user || data, false);
    } catch (err) {
      setError(err.message || 'Invalid username or password.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendRegisterOtp = async (e) => {
    e.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (emailExists) {
      setError('This email is already registered. Please sign in instead.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      const checkRes = await checkEmailExists(email.trim());
      if (checkRes?.exists) {
        setEmailExists(true);
        setError('This email is already registered. Please sign in instead.');
        return;
      }

      await sendOtp(email.trim());
      setSuccessMsg(`Verification code sent to ${email.trim()}`);
      setMode('register_otp');
    } catch (err) {
      setError(err.message || 'Failed to send verification code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyRegisterOtp = async (e) => {
    e.preventDefault();
    setError('');

    if (!otp.trim() || otp.trim().length !== 6) {
      setError('Please enter the valid 6-digit OTP code.');
      return;
    }

    try {
      setLoading(true);
      await verifyOtpCode(email.trim(), otp.trim());
      setSuccessMsg('');
      setMode('register_password');
    } catch (err) {
      setError(err.message || 'Invalid or expired OTP code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteRegistration = async (e) => {
    e.preventDefault();
    setError('');

    const cleanUsername = username.trim();
    if (!cleanUsername || cleanUsername.length < 2 || cleanUsername.length > 40) {
      setError('Username must be between 2 and 40 characters.');
      return;
    }
    if (cleanUsername.toLowerCase().startsWith('guest_')) {
      setError("Usernames cannot start with 'guest_'.");
      return;
    }
    if (usernameExists) {
      setError('This username is already taken. Please choose another.');
      return;
    }
    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    try {
      setLoading(true);
      const checkUser = await checkUsernameExists(username.trim());
      if (checkUser?.exists) {
        setUsernameExists(true);
        setError('This username is already taken. Please choose another.');
        return;
      }

      const data = await registerWithOtp({
        email: email.trim(),
        otp: otp.trim(),
        username: username.trim(),
        password,
      });
      handleAuthSuccess(data.user || data, true);
    } catch (err) {
      setError(err.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendForgotOtp = async (e) => {
    if (e) e.preventDefault();
    if (!email.trim()) {
      setError('Please enter your registered email or username.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      const res = await sendForgotPasswordOtp(email.trim());
      if (res?.email) {
        setEmail(res.email);
      }
      const displayTarget = res?.maskedEmail || res?.email || email.trim();
      setForgotDisplayTarget(displayTarget);
      setOtp('');
      setNewPassword('');
      setConfirmNewPassword('');
      setSuccessMsg(`A 6-digit password reset code has been sent to ${displayTarget}.`);
      setMode('forgot_verify');
    } catch (err) {
      setError(err.message || 'No registered account found or failed to send reset code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');

    if (!otp.trim() || otp.trim().length !== 6) {
      setError('Please enter the valid 6-digit OTP code sent to your email.');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }

    try {
      setLoading(true);
      await resetPasswordWithOtp(email.trim(), otp.trim(), newPassword);
      setEmailOrUsername(email.trim());
      setPassword('');
      setSuccessMsg('Password updated successfully! Please sign in with your new password.');
      setMode('login');
    } catch (err) {
      setError(err.message || 'Invalid OTP or failed to reset password.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (loading || googleLoading) return;
    setError('');
    setSuccessMsg('');

    if (!googleAvailable) {
      setError('Google Sign-In is not configured on this server. Please sign in with email or guest access.');
      return;
    }

    if (window.self !== window.top) {
      const targetUrl = getOAuthGoogleStartUrl() || OAUTH2_GOOGLE_URL;
      const popup = window.open(
        targetUrl,
        'chatbot_google_oauth',
        'width=520,height=660,scrollbars=yes,resizable=yes'
      );
      if (!popup) {
        setError(
          'Pop-up blocked. Please allow pop-ups for this site or open ChatBot in a browser tab to continue with Google.'
        );
        return;
      }

      setGoogleLoading(true);
      if (popupMonitorRef.current) {
        clearInterval(popupMonitorRef.current);
      }
      popupMonitorRef.current = setInterval(() => {
        if (popup.closed) {
          clearInterval(popupMonitorRef.current);
          popupMonitorRef.current = null;
          setGoogleLoading(false);
        }
      }, 500);
      return;
    }

    setGoogleLoading(true);
    try {
      await prepareOAuthClientBinding();
    } catch {
      // Proceed with server-side state binding even if WebCrypto is unavailable
    }
    const targetUrl = getOAuthGoogleStartUrl() || OAUTH2_GOOGLE_URL;
    window.location.href = targetUrl;
  };

  const handleConfirmOAuthHandoff = async () => {
    if (!pendingOAuthConfirm) return;
    setError('');
    try {
      setLoading(true);
      const data = await confirmOAuth2Handoff(
        pendingOAuthConfirm.handoffId,
        pendingOAuthConfirm.confirmToken
      );
      if (window.opener && window.opener !== window && data?.token) {
        const sent = notifyOAuthPopupResult({
          token: data.token,
          username: data.username || null,
          isNewOAuth: Boolean(data.newOAuth),
        });
        if (sent) {
          window.close();
          return;
        }
      }
      if (onClearOAuthConfirm) onClearOAuthConfirm();
      handleAuthSuccess(
        {
          username: data.username,
          isGuest: false,
          isPasswordSet: !data.newOAuth,
        },
        false
      );
    } catch (err) {
      setError(err.message || 'Google sign-in confirmation failed. Please try again.');
      if (onClearOAuthConfirm) onClearOAuthConfirm();
      setMode('welcome');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/20 dark:bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-sm sm:max-w-[420px] bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-6 sm:p-7 text-zinc-900 dark:text-zinc-100 max-h-[92dvh] overflow-y-auto">
        {canClose && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 inline-flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 dark:text-zinc-500 dark:hover:text-zinc-100 dark:hover:bg-zinc-900 transition-colors"
            title="Close"
            aria-label="Close modal"
          >
            <X className="w-4 h-4 pointer-events-none" />
          </button>
        )}

        <div className="flex flex-col items-center text-center mb-5">
          <div className="mb-3">
            <Logo size={44} />
          </div>
          <h2 className="text-xl font-semibold tracking-[-0.02em] text-zinc-900 dark:text-zinc-100">
            {mode === 'login'
              ? 'Sign in'
              : mode === 'oauth_confirm'
              ? 'Confirm Google sign-in'
              : mode.startsWith('register_')
              ? 'Create account'
              : mode.startsWith('forgot_')
              ? 'Reset password'
              : 'Welcome to ChatBot'}
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            {mode === 'login'
              ? 'Sign in to access your saved chats'
              : mode === 'oauth_confirm'
              ? 'Verify this Google account before completing sign-in'
              : mode.startsWith('register_')
              ? 'Verify your email to create an account'
              : mode.startsWith('forgot_')
              ? 'Reset your password using email verification'
              : 'Sign in or continue as a guest'}
          </p>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2 p-3 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-4 flex items-start gap-2 p-3 text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 rounded-xl">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {mode === 'welcome' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="flex h-10 items-center justify-center gap-2 px-4 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 rounded-lg text-sm font-medium transition-colors"
              >
                <LogInIcon className="w-4 h-4 pointer-events-none" />
                <span>Log In</span>
              </button>

              <button
                type="button"
                onClick={handleGuestEntry}
                disabled={loading}
                className="flex h-10 items-center justify-center gap-2 px-4 bg-zinc-100 hover:bg-zinc-200/80 border border-zinc-200 text-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:border-zinc-800 dark:text-zinc-200 rounded-lg text-sm font-medium transition-colors"
              >
                <UserCheck className="w-4 h-4 text-zinc-500 dark:text-zinc-400 pointer-events-none" />
                <span>{loading ? 'Entering...' : 'Guest'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading || googleLoading}
              className="w-full h-10 flex items-center justify-center gap-2.5 px-4 bg-white hover:bg-zinc-50 border border-zinc-200 text-zinc-900 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:border-zinc-800 dark:text-zinc-100 rounded-lg text-sm font-medium transition-colors disabled:opacity-60"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin pointer-events-none" />
              ) : (
                <svg className="w-4 h-4 pointer-events-none" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
              )}
              <span>{googleLoading ? 'Connecting to Google...' : 'Continue with Google'}</span>
            </button>

            <button
              type="button"
              onClick={() => switchMode('register_email')}
              className="w-full h-10 flex items-center justify-center gap-2 px-4 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 text-zinc-800 dark:bg-zinc-900/70 dark:hover:bg-zinc-800 dark:border-zinc-800 dark:text-zinc-200 rounded-lg text-sm font-medium transition-colors"
            >
              <UserPlus className="w-4 h-4 text-zinc-500 dark:text-zinc-400 pointer-events-none" />
              <span>Register with Email</span>
            </button>

            <div className="pt-3 text-center text-[11px] text-zinc-400 dark:text-zinc-500 space-y-1">
              <div>
                <a href="/privacy-policy.html" target="_blank" rel="noreferrer" className="hover:text-zinc-600 dark:hover:text-zinc-300 underline">
                  Terms & Conditions
                </a>{' '}
                •{' '}
                <a href="/privacy-policy.html" target="_blank" rel="noreferrer" className="hover:text-zinc-600 dark:hover:text-zinc-300 underline">
                  Privacy Policy
                </a>
              </div>
              <p>© 2026 rajnishsystems.in. All rights reserved.</p>
            </div>
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLoginSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Email or username
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 dark:text-zinc-500 pointer-events-none" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={emailOrUsername}
                  onChange={(e) => setEmailOrUsername(e.target.value)}
                  placeholder="Enter username or email"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    if (emailOrUsername.trim()) {
                      setEmail(emailOrUsername.trim());
                    }
                    switchMode('forgot_email');
                  }}
                  className="text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 underline underline-offset-2"
                >
                  Forgot password?
                </button>
              </div>
              <PasswordInput
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                show={showLoginPassword}
                onToggle={() => setShowLoginPassword(!showLoginPassword)}
                autoComplete="current-password"
              />
            </div>

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="w-full h-10 px-4 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 rounded-lg text-sm font-medium transition-colors disabled:opacity-45"
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </button>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center" aria-hidden="true">
                <div className="w-full border-t border-zinc-200 dark:border-zinc-800" />
              </div>
              <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                <span className="bg-white dark:bg-zinc-950 px-2 text-zinc-400 dark:text-zinc-500">or</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading || googleLoading}
              className="w-full h-10 flex items-center justify-center gap-2.5 px-4 bg-white hover:bg-zinc-50 border border-zinc-200 text-zinc-900 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:border-zinc-800 dark:text-zinc-100 rounded-lg text-sm font-medium transition-colors disabled:opacity-60"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin pointer-events-none" />
              ) : (
                <svg className="w-4 h-4 pointer-events-none" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
              )}
              <span>{googleLoading ? 'Connecting to Google...' : 'Continue with Google'}</span>
            </button>

            <button
              type="button"
              onClick={() => switchMode('welcome')}
              className="w-full flex items-center justify-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 pt-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
          </form>
        )}

        {mode === 'register_email' && (
          <form onSubmit={handleSendRegisterOtp} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Email address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 dark:text-zinc-500 pointer-events-none" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEmail(val);
                    setEmailExists(false);
                    setCheckingEmail(val.trim().includes('@'));
                  }}
                  placeholder="name@example.com"
                  className={`w-full h-10 pl-10 pr-4 bg-zinc-50 dark:bg-zinc-900 border rounded-lg text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 ${
                    emailExists
                      ? 'border-red-500 focus:border-red-500 focus:ring-red-500/15'
                      : 'border-zinc-200 dark:border-zinc-800 focus:border-zinc-400 focus:ring-zinc-900/5 dark:focus:border-zinc-600 dark:focus:ring-white/10'
                  }`}
                />
              </div>
              {email.trim().includes('@') ? (
                <p className={`text-[11px] mt-1 ${emailExists ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {checkingEmail
                    ? 'Checking email availability...'
                    : emailExists
                    ? 'This email is already registered. Please log in.'
                    : 'Email is available.'}
                </p>
              ) : (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                  We will send a 6-digit verification code to your email.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || emailExists || checkingEmail}
              className="w-full h-10 px-4 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 rounded-lg text-sm font-medium transition-colors disabled:opacity-45"
            >
              {loading ? 'Sending code...' : 'Continue'}
            </button>

            <button
              type="button"
              onClick={() => switchMode('welcome')}
              className="w-full flex items-center justify-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 pt-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
          </form>
        )}

        {mode === 'register_otp' && (
          <form onSubmit={handleVerifyRegisterOtp} className="space-y-3.5">
            <div>
              <label className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1.5">
                Verification code sent to{' '}
                <span className="text-zinc-900 dark:text-zinc-100 font-medium">{forgotDisplayTarget || email}</span>
              </label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 dark:text-zinc-500 pointer-events-none" />
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code"
                  className="w-full h-10 pl-10 pr-4 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 text-center tracking-widest focus:outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-900/5 dark:focus:border-zinc-600 dark:focus:ring-white/10 font-mono"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-10 px-4 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 rounded-lg text-sm font-medium transition-colors disabled:opacity-45 flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4 pointer-events-none" />
              <span>{loading ? 'Verifying...' : 'Verify code'}</span>
            </button>

            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 pt-1">
              <button
                type="button"
                onClick={handleSendRegisterOtp}
                disabled={loading}
                className="hover:text-zinc-900 dark:hover:text-zinc-100 underline underline-offset-2"
              >
                Resend code
              </button>
              <button
                type="button"
                onClick={() => switchMode('register_email')}
                className="hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                Change email
              </button>
            </div>
          </form>
        )}

        {mode === 'register_password' && (
          <form onSubmit={handleCompleteRegistration} className="space-y-3.5">
            <div className="px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="truncate">
                Verified: <strong>{email}</strong>
              </span>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Username</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 dark:text-zinc-500 pointer-events-none" />
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={40}
                  value={username}
                  onChange={(e) => {
                    const val = e.target.value;
                    setUsername(val);
                    setUsernameExists(false);
                    const trimmedVal = val.trim();
                    setCheckingUsername(trimmedVal.length >= 2 && !trimmedVal.toLowerCase().startsWith('guest_'));
                  }}
                  placeholder="Choose a username"
                  className={`w-full h-10 pl-10 pr-4 bg-zinc-50 dark:bg-zinc-900 border rounded-lg text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 ${
                    usernameExists || username.trim().toLowerCase().startsWith('guest_')
                      ? 'border-red-500 focus:border-red-500 focus:ring-red-500/15'
                      : 'border-zinc-200 dark:border-zinc-800 focus:border-zinc-400 focus:ring-zinc-900/5 dark:focus:border-zinc-600 dark:focus:ring-white/10'
                  }`}
                />
              </div>
              {username.trim().toLowerCase().startsWith('guest_') ? (
                <p className="text-[11px] mt-1 text-red-600 dark:text-red-400">
                  Usernames cannot start with &apos;guest_&apos;.
                </p>
              ) : username.trim().length >= 2 && (
                <p className={`text-[11px] mt-1 ${usernameExists ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {checkingUsername
                    ? 'Checking username availability...'
                    : usernameExists
                    ? 'This username is already taken.'
                    : 'Username is available.'}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Password</label>
              <PasswordInput
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 6 characters"
                show={showRegisterPassword}
                onToggle={() => setShowRegisterPassword(!showRegisterPassword)}
                autoComplete="new-password"
              />
              <PasswordStrengthIndicator password={password} />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Confirm password</label>
              <PasswordInput
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                show={showConfirmPassword}
                onToggle={() => setShowConfirmPassword(!showConfirmPassword)}
                autoComplete="new-password"
                errorBorder={Boolean(confirmPassword && password !== confirmPassword)}
                ariaLabel="Toggle confirm password visibility"
              />
              {confirmPassword && password !== confirmPassword && (
                <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">Passwords do not match.</p>
              )}
            </div>

            <button
              type="submit"
              disabled={
                loading ||
                usernameExists ||
                checkingUsername ||
                username.trim().toLowerCase().startsWith('guest_') ||
                Boolean(confirmPassword && password !== confirmPassword)
              }
              className="w-full h-10 mt-1 px-4 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 rounded-lg text-sm font-medium transition-colors disabled:opacity-45"
            >
              {loading ? 'Creating account...' : 'Create account'}
            </button>
          </form>
        )}

        {mode === 'forgot_email' && (
          <form onSubmit={handleSendForgotOtp} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Email or username
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 dark:text-zinc-500 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email or username"
                  className={INPUT_CLASS}
                />
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                We will send a 6-digit verification code to reset your password.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-10 px-4 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 rounded-lg text-sm font-medium transition-colors disabled:opacity-45"
            >
              {loading ? 'Sending code...' : 'Send reset code'}
            </button>

            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full flex items-center justify-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 pt-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign in
            </button>
          </form>
        )}

        {mode === 'forgot_verify' && (
          <form onSubmit={handleResetPassword} className="space-y-3.5">
            <div>
              <label className="block text-xs text-zinc-600 dark:text-zinc-400 mb-1.5">
                Verification code sent to{' '}
                <span className="text-zinc-900 dark:text-zinc-100 font-medium">{forgotDisplayTarget || email}</span>
              </label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 dark:text-zinc-500 pointer-events-none" />
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code"
                  className="w-full h-10 pl-10 pr-4 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 text-center tracking-widest focus:outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-900/5 dark:focus:border-zinc-600 dark:focus:ring-white/10 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">New password</label>
              <PasswordInput
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min. 6 characters"
                show={showResetPassword}
                onToggle={() => setShowResetPassword(!showResetPassword)}
                autoComplete="new-password"
                ariaLabel="Toggle new password visibility"
              />
              <PasswordStrengthIndicator password={newPassword} />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Confirm new password</label>
              <PasswordInput
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Repeat new password"
                show={showConfirmResetPassword}
                onToggle={() => setShowConfirmResetPassword(!showConfirmResetPassword)}
                autoComplete="new-password"
                errorBorder={Boolean(confirmNewPassword && newPassword !== confirmNewPassword)}
                ariaLabel="Toggle confirm new password visibility"
              />
              {confirmNewPassword && newPassword !== confirmNewPassword && (
                <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">Passwords do not match.</p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || Boolean(confirmNewPassword && newPassword !== confirmNewPassword)}
              className="w-full h-10 px-4 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 rounded-lg text-sm font-medium transition-colors disabled:opacity-45"
            >
              {loading ? 'Updating password...' : 'Reset password'}
            </button>

            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 pt-1">
              <button
                type="button"
                onClick={handleSendForgotOtp}
                disabled={loading}
                className="hover:text-zinc-900 dark:hover:text-zinc-100 underline underline-offset-2"
              >
                Resend code
              </button>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                ← Back to Sign in
              </button>
            </div>
          </form>
        )}

        {mode === 'oauth_confirm' && pendingOAuthConfirm && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
              <div className="w-9 h-9 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0 text-left">
                <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {pendingOAuthConfirm.email || pendingOAuthConfirm.username}
                </p>
                {pendingOAuthConfirm.username && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    @{pendingOAuthConfirm.username}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleConfirmOAuthHandoff}
                disabled={loading}
                className="w-full h-10 px-4 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 rounded-lg text-sm font-medium transition-colors disabled:opacity-45"
              >
                {loading
                  ? 'Completing sign-in...'
                  : `Continue as ${pendingOAuthConfirm.email || pendingOAuthConfirm.username}`}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onClearOAuthConfirm) onClearOAuthConfirm();
                  switchMode('welcome');
                }}
                disabled={loading}
                className="w-full h-10 px-4 rounded-lg text-sm font-medium border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Login;
