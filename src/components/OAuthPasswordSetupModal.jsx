import React, { useState, useEffect } from "react";
import { Eye, EyeOff } from "lucide-react";
import { setCredentials, checkUsernameExists } from "../api/ChatApi";
import PasswordStrengthIndicator from "./PasswordStrengthIndicator";

export default function OAuthPasswordSetupModal({
  isOpen,
  initialUsername,
  onSuccess,
  onSkip,
}) {
  const [setupUsername, setSetupUsername] = useState(initialUsername || "");
  const [setupPassword, setSetupPassword] = useState("");
  const [setupConfirmPassword, setSetupConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [setupLoading, setSetupLoading] = useState(false);
  const [setupError, setSetupError] = useState("");

  const [usernameExists, setUsernameExists] = useState(false);
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [prevSync, setPrevSync] = useState({ isOpen, initialUsername });

  if (prevSync.isOpen !== isOpen || prevSync.initialUsername !== initialUsername) {
    setPrevSync({ isOpen, initialUsername });
    if (isOpen) {
      setSetupUsername(initialUsername || "");
      setSetupPassword("");
      setSetupConfirmPassword("");
      setSetupError("");
      setUsernameExists(false);
      setCheckingUsername(false);
    }
  }

  useEffect(() => {
    const trimmed = setupUsername.trim();
    if (!isOpen || !trimmed || trimmed.length < 2 || trimmed === initialUsername || trimmed.toLowerCase().startsWith("guest_")) {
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
  }, [setupUsername, initialUsername, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSetupError("");

    const cleanUsername = setupUsername.trim();
    if (!cleanUsername || !setupPassword) {
      setSetupError("Please fill in all required fields.");
      return;
    }
    if (cleanUsername.length < 2 || cleanUsername.length > 40) {
      setSetupError("Username must be between 2 and 40 characters.");
      return;
    }
    if (cleanUsername.toLowerCase().startsWith("guest_")) {
      setSetupError("Usernames cannot start with 'guest_'.");
      return;
    }
    if (usernameExists) {
      setSetupError("This username is already taken. Please choose another.");
      return;
    }
    if (setupPassword.length < 6) {
      setSetupError("Password must be at least 6 characters long.");
      return;
    }
    if (setupPassword !== setupConfirmPassword) {
      setSetupError("Passwords do not match. Please ensure both passwords match.");
      return;
    }

    setSetupLoading(true);
    try {
      const res = await setCredentials(cleanUsername, setupPassword);
      if (onSuccess) onSuccess(res.token, res.username);
    } catch (err) {
      setSetupError(err.message || "Failed to set credentials.");
    } finally {
      setSetupLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/20 dark:bg-black/75 backdrop-blur-sm px-4 animate-fadeIn">
      <div className="bg-white dark:bg-zinc-950 p-6 rounded-2xl shadow-xl w-full max-w-sm border border-zinc-200 dark:border-zinc-800">
        <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
          Complete account setup
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4 leading-relaxed">
          Set a username and password so you can also sign in directly without Google.
        </p>

        {setupError && (
          <div className="mb-3 p-2.5 text-xs bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 rounded-lg">
            {setupError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Username
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={40}
              value={setupUsername}
              onChange={(e) => {
                const val = e.target.value;
                setSetupUsername(val);
                setUsernameExists(false);
                const trimmedVal = val.trim();
                setCheckingUsername(
                  trimmedVal.length >= 2 &&
                  trimmedVal !== initialUsername &&
                  !trimmedVal.toLowerCase().startsWith("guest_")
                );
              }}
              className={`w-full h-9 px-3 rounded-lg bg-zinc-50 dark:bg-zinc-900 border text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 ${
                usernameExists || setupUsername.trim().toLowerCase().startsWith("guest_")
                  ? "border-red-500 focus:border-red-500 focus:ring-red-500/15"
                  : "border-zinc-200 dark:border-zinc-800 focus:border-zinc-400 focus:ring-zinc-900/5 dark:focus:border-zinc-600 dark:focus:ring-white/10"
              }`}
            />
            {setupUsername.trim().toLowerCase().startsWith("guest_") ? (
              <p className="text-[11px] mt-1 text-red-600 dark:text-red-400">
                Usernames cannot start with &apos;guest_&apos;.
              </p>
            ) : setupUsername.trim().length >= 2 && setupUsername.trim() !== initialUsername && (
              <p className={`text-[11px] mt-1 ${usernameExists ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                {checkingUsername
                  ? "Checking username..."
                  : usernameExists
                  ? "Username is already taken."
                  : "Username is available."}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Password
            </label>
            <div className="relative flex items-center">
              <input
                type={showPassword ? "text" : "password"}
                required
                autoComplete="new-password"
                placeholder="Min. 6 characters"
                value={setupPassword}
                onChange={(e) => setSetupPassword(e.target.value)}
                className="w-full h-9 px-3 pr-9 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 text-sm focus:outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-900/5 dark:focus:border-zinc-600 dark:focus:ring-white/10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                aria-label="Toggle password visibility"
              >
                {showPassword ? <Eye className="w-4 h-4 pointer-events-none" /> : <EyeOff className="w-4 h-4 pointer-events-none" />}
              </button>
            </div>
            <PasswordStrengthIndicator password={setupPassword} />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Confirm password
            </label>
            <div className="relative flex items-center">
              <input
                type={showConfirmPassword ? "text" : "password"}
                required
                autoComplete="new-password"
                placeholder="••••••••"
                value={setupConfirmPassword}
                onChange={(e) => setSetupConfirmPassword(e.target.value)}
                className={`w-full h-9 px-3 pr-9 rounded-lg bg-zinc-50 dark:bg-zinc-900 border text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 text-sm focus:outline-none focus:ring-2 ${
                  setupConfirmPassword && setupPassword !== setupConfirmPassword
                    ? "border-red-500 focus:border-red-500 focus:ring-red-500/15"
                    : "border-zinc-200 dark:border-zinc-800 focus:border-zinc-400 focus:ring-zinc-900/5 dark:focus:border-zinc-600 dark:focus:ring-white/10"
                }`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-2.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                aria-label="Toggle confirm password visibility"
              >
                {showConfirmPassword ? <Eye className="w-4 h-4 pointer-events-none" /> : <EyeOff className="w-4 h-4 pointer-events-none" />}
              </button>
            </div>
            {setupConfirmPassword && setupPassword !== setupConfirmPassword && (
              <p className="text-red-600 dark:text-red-400 text-[11px] mt-1">Passwords do not match.</p>
            )}
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="submit"
              disabled={
                setupLoading ||
                usernameExists ||
                checkingUsername ||
                setupUsername.trim().toLowerCase().startsWith("guest_") ||
                Boolean(setupConfirmPassword && setupPassword !== setupConfirmPassword)
              }
              className="w-full h-9 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 rounded-lg font-medium text-xs transition-colors disabled:opacity-45"
            >
              {setupLoading ? "Saving..." : "Save credentials"}
            </button>

            {onSkip && (
              <button
                type="button"
                onClick={onSkip}
                disabled={setupLoading}
                className="w-full py-1.5 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
              >
                Skip for now
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
