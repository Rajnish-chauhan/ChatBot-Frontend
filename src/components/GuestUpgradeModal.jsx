import React, { useState, useEffect } from "react";
import { X, Eye, EyeOff } from "lucide-react";
import {
  sendOtp,
  verifyOtpCode,
  registerWithOtp,
  checkEmailExists,
  checkUsernameExists,
} from "../api/ChatApi";
import PasswordStrengthIndicator from "./PasswordStrengthIndicator";

const GuestUpgradeModal = ({ isOpen, onClose, onSuccess }) => {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [emailExists, setEmailExists] = useState(false);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [usernameExists, setUsernameExists] = useState(false);
  const [checkingUsername, setCheckingUsername] = useState(false);

  useEffect(() => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@") || step !== 1) {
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
  }, [email, step]);

  useEffect(() => {
    const trimmed = username.trim();
    if (!trimmed || trimmed.length < 2 || step !== 2 || trimmed.toLowerCase().startsWith("guest_")) {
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
  }, [username, step]);

  if (!isOpen) return null;

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!email || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (emailExists) {
      setError("This email is already registered. Please log in instead.");
      return;
    }

    try {
      setLoading(true);
      const checkRes = await checkEmailExists(email);
      if (checkRes && checkRes.exists) {
        setEmailExists(true);
        setError("This email is already registered. Please log in instead.");
        return;
      }

      await sendOtp(email);
      setSuccessMsg("Verification code sent to your email.");
      setStep(2);
    } catch (err) {
      setError(err.message || "Failed to send verification code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteUpgrade = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    const cleanUsername = username.trim();
    if (!cleanUsername || cleanUsername.length < 2 || cleanUsername.length > 40) {
      setError("Username must be between 2 and 40 characters.");
      return;
    }
    if (cleanUsername.toLowerCase().startsWith("guest_")) {
      setError("Usernames cannot start with 'guest_'.");
      return;
    }
    if (usernameExists) {
      setError("This username is already taken. Please choose another.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (!otp.trim() || otp.trim().length !== 6) {
      setError("Please enter the 6-digit verification code sent to your email.");
      return;
    }

    try {
      setLoading(true);
      await verifyOtpCode(email.trim(), otp.trim());
      const data = await registerWithOtp({
        username: cleanUsername,
        email: email.trim(),
        password,
        otp: otp.trim(),
      });

      if (onSuccess) onSuccess(data, false);
      onClose();
    } catch (err) {
      setError(err.message || "Upgrade failed. Please check the code and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/20 dark:bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Upgrade to Full Account</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Save your chat history permanently
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 dark:text-zinc-500 dark:hover:text-zinc-100 dark:hover:bg-zinc-900 rounded-lg transition-colors"
            aria-label="Close upgrade modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="text-xs text-red-600 dark:text-red-400 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/40">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="text-xs text-emerald-700 dark:text-green-400 p-2.5 rounded-lg bg-emerald-50 dark:bg-green-950/40 border border-emerald-200 dark:border-green-800/40">
              {successMsg}
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-600 dark:text-zinc-300">Your Email Address</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEmail(val);
                    setEmailExists(false);
                    setCheckingEmail(val.trim().includes("@"));
                  }}
                  placeholder="name@example.com"
                  required
                  className={`w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none ${
                    emailExists ? "border-red-500" : "border-zinc-200 dark:border-zinc-800 focus:border-blue-500"
                  }`}
                />
                {email.includes("@") && (
                  <p className={`text-[11px] ${emailExists ? "text-red-500 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                    {checkingEmail
                      ? "Checking email..."
                      : emailExists
                      ? "This email is already registered."
                      : "Email is available."}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading || emailExists || checkingEmail}
                className="w-full h-9 px-4 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 rounded-lg text-xs font-medium transition-colors disabled:opacity-45"
              >
                {loading ? "Sending code..." : "Continue"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleCompleteUpgrade} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs text-zinc-500 dark:text-zinc-400">Email</label>
                <input
                  type="text"
                  value={email}
                  disabled
                  className="w-full px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400 cursor-not-allowed"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-zinc-600 dark:text-zinc-300">Verification Code (OTP)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="Enter 6-digit code"
                  required
                  className="w-full px-3.5 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-zinc-600 dark:text-zinc-300">Choose Username</label>
                <input
                  type="text"
                  minLength={2}
                  maxLength={40}
                  value={username}
                  onChange={(e) => {
                    const val = e.target.value;
                    setUsername(val);
                    setUsernameExists(false);
                    const trimmedVal = val.trim();
                    setCheckingUsername(trimmedVal.length >= 2 && !trimmedVal.toLowerCase().startsWith("guest_"));
                  }}
                  placeholder="rajnish_01"
                  required
                  className={`w-full px-3.5 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none ${
                    usernameExists || username.trim().toLowerCase().startsWith("guest_") ? "border-red-500" : "border-zinc-200 dark:border-zinc-800 focus:border-blue-500"
                  }`}
                />
                {username.trim().toLowerCase().startsWith("guest_") ? (
                  <p className="text-[11px] text-red-500 dark:text-red-400">
                    Usernames cannot start with &apos;guest_&apos;.
                  </p>
                ) : username.trim().length >= 2 && (
                  <p className={`text-[11px] ${usernameExists ? "text-red-500 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                    {checkingUsername
                      ? "Checking username..."
                      : usernameExists
                      ? "Username is already taken."
                      : "Username is available."}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs text-zinc-600 dark:text-zinc-300">Create Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    required
                    className="w-full px-3.5 py-2 pr-9 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-100"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                </div>
                <PasswordStrengthIndicator password={password} />
              </div>

              <button
                type="submit"
                disabled={loading || usernameExists || checkingUsername || username.trim().toLowerCase().startsWith("guest_")}
                className="w-full mt-1 h-9 px-4 bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 rounded-lg text-xs font-medium transition-colors disabled:opacity-45"
              >
                {loading ? "Creating account..." : "Complete upgrade"}
              </button>

              <button
                type="button"
                onClick={() => setStep(1)}
                className="w-full text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 text-center mt-1"
              >
                ← Back to change email
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default GuestUpgradeModal;
