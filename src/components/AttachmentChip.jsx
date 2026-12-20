import React from "react";
import { FileSpreadsheet, FileText, Image as ImageIcon, X } from "lucide-react";

const getFileKind = (file) => {
  const name = (file?.name || "").toLowerCase();
  const type = (file?.type || "").toLowerCase();

  if (type.startsWith("image/") || /\.(png|jpe?g|webp|gif|svg)$/.test(name)) {
    return "image";
  }
  if (
    type.includes("spreadsheet") ||
    type.includes("excel") ||
    type === "text/csv" ||
    /\.(csv|xlsx?)$/.test(name)
  ) {
    return "spreadsheet";
  }
  return "document";
};

const ICON_CONFIG = {
  image: {
    Icon: ImageIcon,
    badgeClass: "bg-sky-500/10 text-sky-600 dark:bg-sky-400/10 dark:text-sky-400",
  },
  spreadsheet: {
    Icon: FileSpreadsheet,
    badgeClass: "bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-400",
  },
  document: {
    Icon: FileText,
    badgeClass: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
  },
};

const AttachmentChip = ({ file, onRemove }) => {
  const fileName = file?.name || "Attachment";
  const kind = getFileKind(file);
  const { Icon, badgeClass } = ICON_CONFIG[kind];

  return (
    <div
      title={fileName}
      className="group inline-flex items-center gap-2 rounded-xl border border-zinc-200/90 bg-white px-2.5 py-1.5 text-xs text-zinc-800 shadow-2xs dark:border-zinc-700/80 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${badgeClass}`}
        aria-hidden="true"
      >
        <Icon size={14} strokeWidth={1.9} />
      </span>
      <span className="max-w-[180px] truncate font-medium tracking-[-0.01em]">
        {fileName}
      </span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${fileName}`}
          title="Remove file"
          className="ml-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/40 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
        >
          <X size={13} strokeWidth={2} />
        </button>
      )}
    </div>
  );
};

export default AttachmentChip;
