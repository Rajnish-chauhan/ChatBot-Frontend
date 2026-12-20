import React, { useState, useRef, useEffect } from "react";
import {
  X,
  Camera,
  Trash2,
  LogOut,
  Eye,
  EyeOff,
} from "lucide-react";
import { updateUserProfile, changeUserPassword, checkUsernameExists } from "../api/ChatApi";
import PasswordStrengthIndicator from "./PasswordStrengthIndicator";

const ProfileModal = ({
  isOpen,
  onClose,
  currentUser,
  onProfileUpdated,
  onOpenDeleteConfirm,
  onOpenLogoutConfirm,
  onOpenLogin,
  onOpenGuestUpgrade,
  onOpenForgotPassword,
}) => {
  const isGuest = Boolean(currentUser?.isGuest ?? currentUser?.guest);
  const isPasswordAlreadySet = Boolean(currentUser?.isPasswordSet ?? currentUser?.passwordSet);

  // Profile picture state
  const [profilePicPreview, setProfilePicPreview] = useState(currentUser?.profilePic || null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [photoSuccess, setPhotoSuccess] = useState("");

  // Editable username state
  const [usernameInput, setUsernameInput] = useState(currentUser?.username || "");
  const [usernameExists, setUsernameExists] = useState(false);
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [usernameLoading, setUsernameLoading] = useState(false);
  const [usernameError, setUsernameError] = useState("");
  const [usernameSuccess, setUsernameSuccess] = useState("");

  // Password form toggle
  const [isPasswordFormOpen, setIsPasswordFormOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");

  const fileInputRef = useRef(null);
  const [prevProfileSync, setPrevProfileSync] = useState({
    isOpen,
    profilePic: currentUser?.profilePic || null,
    username: currentUser?.username || "",
  });

  if (
    prevProfileSync.isOpen !== isOpen ||
    prevProfileSync.profilePic !== (currentUser?.profilePic || null) ||
    prevProfileSync.username !== (currentUser?.username || "")
  ) {
    setPrevProfileSync({
      isOpen,
      profilePic: currentUser?.profilePic || null,
      username: currentUser?.username || "",
    });
    if (isOpen) {
      setProfilePicPreview(currentUser?.profilePic || null);
      setUsernameInput(currentUser?.username || "");
    }
  }

  useEffect(() => {
    const trimmed = usernameInput.trim();
    if (!isOpen || isGuest || !trimmed || trimmed.length < 2 || trimmed === currentUser?.username) {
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
  }, [usernameInput, currentUser?.username, isOpen, isGuest]);

  if (!isOpen) return null;

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setPhotoError("Image size must be under 2 MB.");
      return;
    }

    setPhotoError("");
    setPhotoSuccess("");
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64Data = reader.result;
      setProfilePicPreview(base64Data);

      try {
        setIsUploadingPhoto(true);
        await updateUserProfile({ profilePic: base64Data });
        setPhotoSuccess("Photo updated.");
        if (onProfileUpdated) onProfileUpdated();
      } catch (err) {
        setPhotoError(err.message || "Could not update photo.");
      } finally {
        setIsUploadingPhoto(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = async () => {
    setPhotoError("");
    setPhotoSuccess("");
    try {
      setIsUploadingPhoto(true);
      await updateUserProfile({ removeProfilePic: true });
      setProfilePicPreview(null);
      setPhotoSuccess("Photo removed.");
      if (onProfileUpdated) onProfileUpdated();
    } catch (err) {
      setPhotoError(err.message || "Could not remove photo.");
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleSaveUsername = async (e) => {
    e.preventDefault();
    setUsernameError("");
    setUsernameSuccess("");

    const trimmed = usernameInput.trim();
    if (trimmed.length < 2 || trimmed.length > 40) {
      setUsernameError("Username must be between 2 and 40 characters.");
      return;
    }
    if (trimmed === currentUser?.username) return;
    if (usernameExists) {
      setUsernameError("That username is already taken.");
      return;
    }

    try {
      setUsernameLoading(true);
      await updateUserProfile({ username: trimmed });
      setUsernameSuccess("Username updated.");
      if (onProfileUpdated) onProfileUpdated();
    } catch (err) {
      setUsernameError(err.message || "Could not update username.");
    } finally {
      setUsernameLoading(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");

    if (isPasswordAlreadySet && !currentPassword) {
      setPasswordError("Enter your current password.");
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setPasswordError("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords do not match.");
      return;
    }

    try {
      setPasswordLoading(true);
      await changeUserPassword(currentPassword, newPassword);
      setPasswordSuccess(
        isPasswordAlreadySet
          ? "Password updated."
          : "Password set."
      );
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setIsPasswordFormOpen(false);
      if (onProfileUpdated) onProfileUpdated();
    } catch (err) {
      setPasswordError(err.message || "Could not update password.");
    } finally {
      setPasswordLoading(false);
    }
  };

  const usernameChanged = usernameInput.trim() !== (currentUser?.username || "");
  const displayInitial = (currentUser?.username?.[0] || "U").toUpperCase();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/20 dark:bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-[460px] rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90dvh] border bg-white border-zinc-200 text-zinc-900 dark:bg-zinc-950 dark:border-zinc-800 dark:text-zinc-100">
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-zinc-900 dark:text-zinc-100">
              {isGuest ? "Guest Session" : "Account Settings"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-500 dark:hover:bg-zinc-900 dark:hover:text-zinc-200 transition-colors"
            aria-label="Close settings"
          >
            <X className="w-4 h-4 pointer-events-none" />
          </button>
        </div>

        {isGuest ? (
          <div className="p-6 space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 text-base font-semibold text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                G
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Temporary Guest Session
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                  Create an account or sign in to keep your chat history across devices.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {onOpenGuestUpgrade && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenGuestUpgrade();
                  }}
                  className="w-full h-9 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 text-xs font-medium transition-colors"
                >
                  Save Account with Email
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onOpenLogin) onOpenLogin("welcome");
                }}
                className="w-full h-9 px-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-medium transition-colors"
              >
                Log in or Sign up
              </button>
            </div>

            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onOpenLogoutConfirm) onOpenLogoutConfirm();
                }}
                className="text-xs font-medium text-zinc-500 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400 transition-colors"
              >
                End guest session
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="overflow-y-auto divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
              {/* Profile Overview Row */}
              <div className="px-5 py-4 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="relative group shrink-0">
                      <div className="w-12 h-12 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 overflow-hidden flex items-center justify-center">
                        {profilePicPreview ? (
                          <img
                            src={profilePicPreview}
                            alt={currentUser?.username || "Profile"}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-base font-semibold text-zinc-700 dark:text-zinc-200">
                            {displayInitial}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploadingPhoto}
                        aria-label="Change profile photo"
                        className="absolute inset-0 bg-black/55 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white"
                      >
                        <Camera className="w-3.5 h-3.5 pointer-events-none" />
                      </button>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoSelect}
                        className="hidden"
                      />
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {currentUser?.username || "User"}
                      </p>
                      {currentUser?.email && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                          {currentUser.email}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploadingPhoto}
                      className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors disabled:opacity-50"
                    >
                      {isUploadingPhoto ? "Saving..." : profilePicPreview ? "Change" : "Upload"}
                    </button>
                    {profilePicPreview && (
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        disabled={isUploadingPhoto}
                        className="h-8 px-2 rounded-lg text-xs font-medium text-zinc-500 hover:text-red-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:text-red-400 dark:hover:bg-zinc-900 transition-colors disabled:opacity-50"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                {photoError && <p className="text-xs text-red-600 dark:text-red-400">{photoError}</p>}
                {photoSuccess && <p className="text-xs text-emerald-600 dark:text-emerald-400">{photoSuccess}</p>}
              </div>

              {/* Username Row */}
              <form onSubmit={handleSaveUsername} className="px-5 py-4 space-y-1.5">
                <label
                  htmlFor="profile-username-input"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Username
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="profile-username-input"
                    type="text"
                    value={usernameInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setUsernameInput(val);
                      setUsernameExists(false);
                      setCheckingUsername(
                        val.trim().length >= 2 && val.trim() !== (currentUser?.username || "")
                      );
                      setUsernameError("");
                      setUsernameSuccess("");
                    }}
                    minLength={2}
                    maxLength={40}
                    required
                    className={`flex-1 h-9 px-3 rounded-lg border text-sm bg-zinc-50 text-zinc-900 placeholder-zinc-400 focus:outline-none focus:ring-2 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder-zinc-500 ${
                      usernameExists
                        ? "border-red-500 focus:border-red-500 focus:ring-red-500/15"
                        : "border-zinc-200 focus:border-zinc-400 focus:ring-zinc-900/5 dark:border-zinc-800 dark:focus:border-zinc-600 dark:focus:ring-white/10"
                    }`}
                  />
                  {usernameChanged && (
                    <button
                      type="submit"
                      disabled={usernameLoading || usernameExists || checkingUsername}
                      className="h-9 px-3.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 text-xs font-medium transition-colors disabled:opacity-45 shrink-0"
                    >
                      {usernameLoading ? "Saving..." : "Save"}
                    </button>
                  )}
                </div>

                {usernameChanged && usernameInput.trim().length >= 2 && (
                  <p className={`text-[11px] ${usernameExists ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                    {checkingUsername
                      ? "Checking availability..."
                      : usernameExists
                      ? "This username is already taken."
                      : "Username is available."}
                  </p>
                )}
                {usernameError && <p className="text-xs text-red-600 dark:text-red-400">{usernameError}</p>}
                {usernameSuccess && <p className="text-xs text-emerald-600 dark:text-emerald-400">{usernameSuccess}</p>}
              </form>

              {/* Password Section */}
              <div className="px-5 py-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      Password
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {isPasswordAlreadySet
                        ? "Update your account password"
                        : "Set a password to sign in with email"}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsPasswordFormOpen((prev) => !prev);
                      setPasswordError("");
                    }}
                    className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors shrink-0"
                  >
                    {isPasswordFormOpen
                      ? "Cancel"
                      : isPasswordAlreadySet
                      ? "Change"
                      : "Create"}
                  </button>
                </div>

                {passwordSuccess && !isPasswordFormOpen && (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-2">
                    {passwordSuccess}
                  </p>
                )}

                {isPasswordFormOpen && (
                  <form onSubmit={handlePasswordSubmit} className="pt-3.5 space-y-3">
                    {passwordError && (
                      <div className="text-xs text-red-700 dark:text-red-300 px-3 py-2 rounded-lg bg-red-50/80 dark:bg-red-950/35 border border-red-200 dark:border-red-900/50">
                        {passwordError}
                      </div>
                    )}

                    {isPasswordAlreadySet && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                            Current password
                          </label>
                          {onOpenForgotPassword && currentUser?.email && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenForgotPassword(currentUser.email);
                              }}
                              className="text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 underline underline-offset-2"
                            >
                              Forgot password?
                            </button>
                          )}
                        </div>
                        <div className="relative">
                          <input
                            type={showCurrentPassword ? "text" : "password"}
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            required
                            autoComplete="current-password"
                            placeholder="Enter current password"
                            className="w-full h-9 px-3 pr-9 rounded-lg border text-sm bg-zinc-50 border-zinc-200 text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-900/5 dark:bg-zinc-900 dark:border-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500 dark:focus:border-zinc-600 dark:focus:ring-white/10"
                          />
                          <button
                            type="button"
                            onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-200"
                            aria-label="Toggle current password visibility"
                          >
                            {showCurrentPassword ? <Eye className="w-4 h-4 pointer-events-none" /> : <EyeOff className="w-4 h-4 pointer-events-none" />}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          {isPasswordAlreadySet ? "New password" : "Password"}
                        </label>
                        <div className="relative">
                          <input
                            type={showNewPassword ? "text" : "password"}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            required
                            autoComplete="new-password"
                            placeholder="Min. 6 characters"
                            className="w-full h-9 px-3 pr-9 rounded-lg border text-sm bg-zinc-50 border-zinc-200 text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-900/5 dark:bg-zinc-900 dark:border-zinc-800 dark:text-zinc-100 dark:placeholder-zinc-500 dark:focus:border-zinc-600 dark:focus:ring-white/10"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPassword(!showNewPassword)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-200"
                            aria-label="Toggle new password visibility"
                          >
                            {showNewPassword ? <Eye className="w-4 h-4 pointer-events-none" /> : <EyeOff className="w-4 h-4 pointer-events-none" />}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Confirm password
                        </label>
                        <div className="relative">
                          <input
                            type={showConfirmPassword ? "text" : "password"}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            required
                            autoComplete="new-password"
                            placeholder="Repeat password"
                            className={`w-full h-9 px-3 pr-9 rounded-lg border text-sm bg-zinc-50 text-zinc-900 placeholder-zinc-400 focus:outline-none focus:ring-2 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder-zinc-500 ${
                              confirmPassword && newPassword !== confirmPassword
                                ? "border-red-500 focus:border-red-500 focus:ring-red-500/15"
                                : "border-zinc-200 focus:border-zinc-400 focus:ring-zinc-900/5 dark:border-zinc-800 dark:focus:border-zinc-600 dark:focus:ring-white/10"
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-200"
                            aria-label="Toggle confirm password visibility"
                          >
                            {showConfirmPassword ? <Eye className="w-4 h-4 pointer-events-none" /> : <EyeOff className="w-4 h-4 pointer-events-none" />}
                          </button>
                        </div>
                      </div>
                    </div>

                    <PasswordStrengthIndicator password={newPassword} />

                    {confirmPassword && newPassword !== confirmPassword && (
                      <p className="text-[11px] text-red-600 dark:text-red-400">
                        Passwords do not match.
                      </p>
                    )}

                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={passwordLoading || Boolean(confirmPassword && newPassword !== confirmPassword)}
                        className="h-9 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 text-xs font-medium transition-colors disabled:opacity-45"
                      >
                        {passwordLoading
                          ? "Saving..."
                          : isPasswordAlreadySet
                          ? "Update password"
                          : "Save password"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 flex items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onOpenDeleteConfirm) onOpenDeleteConfirm();
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5 pointer-events-none" />
                <span>Delete account</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onOpenLogoutConfirm) onOpenLogoutConfirm();
                }}
                className="inline-flex h-8 items-center gap-1.5 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5 pointer-events-none" />
                <span>Log out</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default ProfileModal;
