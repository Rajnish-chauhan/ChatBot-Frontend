import React, { useState } from "react";
import { AlertTriangle, Eye, EyeOff } from "lucide-react";
import { deleteUserAccount } from "../api/ChatApi";

const DeleteConfirmModal = ({ isOpen, onClose, onDeleted, currentUser }) => {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const isPasswordRequired = currentUser
    ? Boolean(currentUser.isPasswordSet ?? currentUser.passwordSet)
    : true;

  const handleDelete = async (e) => {
    e.preventDefault();
    setError("");

    if (isPasswordRequired && !password.trim()) {
      setError("Please enter your password to confirm account deletion.");
      return;
    }

    try {
      setLoading(true);
      await deleteUserAccount(password.trim());
      if (onDeleted) {
        onDeleted();
      } else {
        window.location.href = "/?login=true";
      }
      onClose();
    } catch (err) {
      setError(err.message || "Incorrect password. Account deletion denied.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/20 dark:bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-sm bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-6 space-y-4">
        <div className="flex items-center gap-3 text-red-600 dark:text-red-400">
          <div className="p-2 rounded-xl bg-red-500/10 border border-red-500/20">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Delete account?</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">This action cannot be undone.</p>
          </div>
        </div>

        <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
          All of your saved chats and account data will be permanently deleted.
        </p>

        {error && (
          <div className="text-xs text-red-600 dark:text-red-400 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/40 leading-relaxed">
            {error}
          </div>
        )}

        <form onSubmit={handleDelete} className="space-y-4 pt-1">
          {isPasswordRequired && (
            <div className="space-y-1.5 text-left">
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Confirm password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  className="w-full h-9 px-3 pr-9 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/15 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-100"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <Eye className="w-4 h-4 pointer-events-none" /> : <EyeOff className="w-4 h-4 pointer-events-none" />}
                </button>
              </div>
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="flex-1 h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 text-xs font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 h-9 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium transition-colors disabled:opacity-50"
            >
              {loading ? "Deleting..." : "Delete account"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default DeleteConfirmModal;
