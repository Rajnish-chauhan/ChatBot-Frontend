import React, { useState } from "react";
import {
  MessageSquare,
  SquarePen,
  Trash2,
  Pencil,
  Check,
  Settings,
  LogIn,
  PanelLeft,
  X,
} from "lucide-react";
import Logo from "./Logo";

export default function Sidebar({
  sessions = [],
  activeSessionId,
  onSelectSession,
  onNewChat,
  onDeleteSession,
  onRenameSession,
  user,
  onOpenSettings,
  onOpenProfile,
  onOpenLogin,
  isOpen = true,
  isMobile = false,
  onClose,
  onToggle,
}) {
  const [editingSessionId, setEditingSessionId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");

  const isGuest = Boolean(
    !user ||
    user.isGuest === true ||
    user.guest === true ||
    (typeof user?.username === "string" && user.username.toLowerCase().startsWith("guest_"))
  );

  const displayName = user?.username || "User";
  const userInitial = displayName.charAt(0).toUpperCase();

  const startEditing = (e, session) => {
    e.stopPropagation();
    setEditingSessionId(session.id);
    setEditingTitle(session.title || "New Chat");
  };

  const submitRename = (e, sessionId) => {
    e.stopPropagation();
    if (editingTitle.trim() && onRenameSession) {
      onRenameSession(sessionId, editingTitle.trim());
    }
    setEditingSessionId(null);
    setEditingTitle("");
  };

  const actionVisibilityClass = isMobile
    ? "opacity-100"
    : "opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 [@media(hover:none)]:opacity-100";

  return (
    <aside
      className={`h-[100dvh] flex flex-col border-r transition-[width] duration-200 select-none ${
        isOpen ? "w-64" : "w-0 overflow-hidden border-r-0"
      } bg-zinc-50 border-zinc-200 text-zinc-700 dark:bg-zinc-950 dark:border-zinc-800/80 dark:text-zinc-300`}
    >
      {/* Brand header */}
      <div className="p-4 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800/70">
        <div className="flex items-center gap-2.5">
          <Logo size={32} />
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-zinc-900 dark:text-zinc-100 tracking-tight text-base">
              Chat<span className="text-blue-500">Bot</span>
            </span>
            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400 rounded-md border border-blue-500/20 dark:border-blue-500/30">
              AI
            </span>
          </div>
        </div>

        {(onToggle || (isMobile && onClose)) && (
          <button
            type="button"
            onClick={isMobile && onClose ? onClose : onToggle}
            className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 rounded-lg hover:bg-zinc-200/70 dark:hover:bg-zinc-800/80 transition-colors"
            title={isMobile ? "Close sidebar" : "Toggle Sidebar"}
            aria-label={isMobile ? "Close sidebar" : "Toggle Sidebar"}
          >
            {isMobile ? <X size={18} /> : <PanelLeft size={18} />}
          </button>
        )}
      </div>

      {/* New chat button */}
      <div className="p-3">
        <button
          type="button"
          onClick={onNewChat}
          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:text-zinc-100 text-sm font-medium transition-transform shadow-xs active:scale-[0.98]"
        >
          <SquarePen size={16} className="text-zinc-500 dark:text-zinc-400" />
          <span>New chat</span>
        </button>
      </div>

      {/* ChatGPT / Claude style session list */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1 custom-scrollbar">
        <div className="px-2 py-1.5 text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
          Recent chats
        </div>

        {sessions && sessions.length > 0 ? (
          sessions.map((s) => {
            const isActive = s.id === activeSessionId;
            const isEditing = editingSessionId === s.id;

            return (
              <div
                key={s.id}
                onClick={() => !isEditing && onSelectSession(s.id)}
                className={`group flex items-center justify-between px-3 py-2 rounded-xl text-sm cursor-pointer ${
                  isActive
                    ? "bg-zinc-200/80 text-zinc-900 font-medium dark:bg-zinc-800/80 dark:text-zinc-100 shadow-2xs"
                    : "text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-200"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-1">
                  <MessageSquare
                    size={16}
                    className={`shrink-0 ${
                      isActive ? "text-blue-500 dark:text-blue-400" : "text-zinc-400 dark:text-zinc-500"
                    }`}
                  />
                  {isEditing ? (
                    <input
                      type="text"
                      value={editingTitle}
                      autoFocus
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") submitRename(e, s.id);
                        if (e.key === "Escape") {
                          setEditingSessionId(null);
                          setEditingTitle("");
                        }
                      }}
                      onBlur={(e) => submitRename(e, s.id)}
                      className="w-full bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-xs px-2 py-1 rounded border border-blue-500 focus:outline-none"
                    />
                  ) : (
                    <span className="truncate">{s.title || "New Chat"}</span>
                  )}
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  {isEditing ? (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => submitRename(e, s.id)}
                      className="p-1.5 md:p-1 text-emerald-600 dark:text-emerald-400 hover:opacity-80 rounded-md"
                      title="Save title"
                      aria-label="Save chat title"
                    >
                      <Check size={14} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => startEditing(e, s)}
                      className={`${actionVisibilityClass} p-1.5 md:p-1 text-zinc-500 dark:text-zinc-400 hover:text-blue-500 active:text-blue-500 rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-opacity`}
                      title="Rename chat"
                      aria-label="Rename chat"
                    >
                      <Pencil size={13} />
                    </button>
                  )}

                  <button
                    type="button"
                    onMouseDown={(e) => {
                      if (isEditing) e.preventDefault();
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isEditing) {
                        setEditingSessionId(null);
                        setEditingTitle("");
                      }
                      onDeleteSession(s.id);
                    }}
                    className={`${isEditing ? "opacity-100" : actionVisibilityClass} p-1.5 md:p-1 text-zinc-500 dark:text-zinc-400 hover:text-red-500 active:text-red-500 rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-opacity`}
                    title="Delete chat"
                    aria-label="Delete chat"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div className="px-3 py-6 text-center text-xs text-zinc-400 dark:text-zinc-500">
            No chat history yet.
          </div>
        )}
      </div>

      {/* Bottom user profile card */}
      <div className="p-3 border-t border-zinc-200 dark:border-zinc-800/80 bg-zinc-50 dark:bg-zinc-950">
        {isGuest ? (
          <button
            type="button"
            onClick={() => onOpenLogin && onOpenLogin("welcome")}
            className="w-full h-9 flex items-center justify-center gap-2 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 font-medium text-xs transition-colors"
            title="Register or sign in to save chat history"
          >
            <LogIn size={15} className="shrink-0 pointer-events-none" />
            <span>Register / Log In</span>
          </button>
        ) : (
          <div
            onClick={onOpenProfile}
            className="flex items-center justify-between p-2 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-100 dark:bg-zinc-900 dark:border-zinc-800 dark:hover:bg-zinc-800/80 cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-full border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 overflow-hidden flex items-center justify-center text-zinc-700 dark:text-zinc-200 font-semibold text-xs shrink-0">
                {user?.profilePic ? (
                  <img
                    src={user.profilePic}
                    alt={displayName}
                    className="w-full h-full object-cover rounded-full"
                  />
                ) : (
                  userInitial
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {displayName}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Profile & Settings
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (onOpenSettings) onOpenSettings();
                else if (onOpenProfile) onOpenProfile();
              }}
              className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
              title="Profile & Settings"
            >
              <Settings size={17} />
            </button>
          </div>
        )}

        <div className="mt-3 text-center">
          <a
            href="/privacy-policy.html"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 transition-colors"
          >
            Privacy and Policy
          </a>
        </div>
      </div>
    </aside>
  );
}