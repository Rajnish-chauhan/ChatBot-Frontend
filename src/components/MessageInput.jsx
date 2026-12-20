import React, { useState, useRef, useEffect } from "react";
import { Mic, Square, ArrowUp, Plus, X, AlertCircle, Loader2 } from "lucide-react";
import { transcribeAudio } from "../api/ChatApi";
import AttachmentChip from "./AttachmentChip";

const MAX_TOTAL_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB maximum limit enforced in background
const VOICE_LANG_STORAGE_KEY = "chat_voice_lang";
const VOICE_LANG_OPTIONS = [
  { code: "en", shortLabel: "EN", speechLang: "en-IN", title: "English voice input (default)" },
  { code: "hi", shortLabel: "हिं", speechLang: "hi-IN", title: "Hindi (हिंदी) voice input" },
  { code: "bho", shortLabel: "भो", speechLang: null, title: "Bhojpuri (भोजपुरी) voice input" },
  { code: "auto", shortLabel: "Auto", speechLang: null, title: "Auto voice language (English / Hindi / Bhojpuri)" },
];

const getInitialVoiceLang = () => {
  if (typeof window === "undefined") return "en";
  try {
    const saved = window.localStorage.getItem(VOICE_LANG_STORAGE_KEY);
    return VOICE_LANG_OPTIONS.some((opt) => opt.code === saved) ? saved : "en";
  } catch {
    return "en";
  }
};

const safeCall = (fn) => {
  try {
    fn();
  } catch {
    // Ignore cleanup errors on inactive browser media/recognition objects
  }
};

const pickRecorderConfig = () => {
  if (typeof window === "undefined" || typeof window.MediaRecorder === "undefined") {
    return null;
  }
  const candidates = [
    { mimeType: "audio/webm;codecs=opus", ext: "webm" },
    { mimeType: "audio/webm", ext: "webm" },
    { mimeType: "audio/ogg;codecs=opus", ext: "ogg" },
    { mimeType: "audio/mp4", ext: "mp4" },
  ];
  if (typeof MediaRecorder.isTypeSupported === "function") {
    for (const candidate of candidates) {
      if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
        return candidate;
      }
    }
  }
  return { mimeType: "", ext: "webm" };
};

const formatMicAccessError = (err) => {
  const name = err?.name || "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return "Microphone access was blocked or denied. Allow microphone permission in your browser settings and try again.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No microphone device found. Connect or enable a microphone and try again.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Microphone is busy or unavailable because another application is using it.";
  }
  return err?.message || "Unable to access microphone in this browser.";
};

const InlineAlert = ({ variant = "default", message, onDismiss }) => (
  <div
    role="alert"
    className={`w-fit max-w-full flex items-center gap-2.5 rounded-xl border px-3.5 py-2 text-[13px] leading-snug shadow-xs animate-fadeIn ${
      variant === "destructive"
        ? "border-red-200/90 bg-red-50/80 text-red-900 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200"
        : "border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
    }`}
  >
    <AlertCircle
      size={15}
      className={`shrink-0 ${
        variant === "destructive"
          ? "text-red-500 dark:text-red-400"
          : "text-amber-500 dark:text-amber-400"
      }`}
    />
    <span>{message}</span>
    <button
      type="button"
      onClick={onDismiss}
      aria-label="Dismiss notice"
      title="Dismiss"
      className="ml-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
    >
      <X size={13} strokeWidth={2} />
    </button>
  </div>
);

const MessageInput = ({
  onSendMessage,
  onStopStreaming,
  onStopGeneration,
  isLoading,
  isStreaming,
}) => {
  const [text, setText] = useState("");
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [rejectedFiles, setRejectedFiles] = useState([]);
  const [fileLimitWarning, setFileLimitWarning] = useState("");
  const [voiceWarning, setVoiceWarning] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceLang, setVoiceLang] = useState(getInitialVoiceLang);

  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const baseTextRef = useRef("");
  const hadSpeechResultRef = useRef(false);
  const fallbackStartedRef = useRef(false);
  const userStoppedRef = useRef(false);
  const voiceSessionActiveRef = useRef(false);
  const sessionSeqRef = useRef(0);
  const stopTimeoutRef = useRef(null);
  const fileWarningTimeoutRef = useRef(null);
  const [voiceMode, setVoiceMode] = useState("idle");

  const handleStop = onStopStreaming || onStopGeneration;

  const showFileWarning = (message, durationMs = 4000) => {
    if (fileWarningTimeoutRef.current) {
      clearTimeout(fileWarningTimeoutRef.current);
    }
    setFileLimitWarning(message);
    fileWarningTimeoutRef.current = setTimeout(() => {
      setFileLimitWarning("");
      fileWarningTimeoutRef.current = null;
    }, durationMs);
  };

  const clearStopTimeout = () => {
    if (stopTimeoutRef.current) {
      clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
  };

  const stopMediaTracks = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => safeCall(() => track.stop()));
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      sessionSeqRef.current += 1;
      clearStopTimeout();
      if (fileWarningTimeoutRef.current) {
        clearTimeout(fileWarningTimeoutRef.current);
      }
      if (recognitionRef.current) {
        safeCall(() => recognitionRef.current.abort());
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        safeCall(() => mediaRecorderRef.current.stop());
      }
      stopMediaTracks();
    };
  }, []);

  const finalizeRecordedAudio = async (chunks, recorderConfig, activeVoiceLang = voiceLang, sessionId = sessionSeqRef.current) => {
    if (sessionId !== sessionSeqRef.current) {
      return;
    }
    if (!chunks || chunks.length === 0) {
      voiceSessionActiveRef.current = false;
      setVoiceWarning("No audio was captured from your microphone. Check that your microphone is unmuted and allowed in browser settings.");
      return;
    }

    const blobType = recorderConfig.mimeType || "audio/webm";
    const audioBlob = new Blob(chunks, { type: blobType });
    if (audioBlob.size === 0) {
      voiceSessionActiveRef.current = false;
      setVoiceWarning("No audio was captured from your microphone. Check that your microphone is unmuted and allowed in browser settings.");
      return;
    }

    setIsTranscribing(true);
    setVoiceMode("transcribing");
    try {
      const result = await transcribeAudio(audioBlob, `voice.${recorderConfig.ext}`, activeVoiceLang);
      if (sessionId !== sessionSeqRef.current) {
        return;
      }
      if (result?.text) {
        appendSpokenText(result.text);
      } else {
        setVoiceWarning("Could not detect clear speech. Please try speaking closer to your microphone.");
      }
    } catch (err) {
      if (sessionId === sessionSeqRef.current) {
        setVoiceWarning(err?.message || "Voice transcription failed. Please try again.");
      }
    } finally {
      if (sessionId === sessionSeqRef.current) {
        voiceSessionActiveRef.current = false;
        setIsTranscribing(false);
        setVoiceMode("idle");
      }
    }
  };

  const appendSpokenText = (spoken) => {
    const cleanSpoken = (spoken || "").trim();
    const base = baseTextRef.current;
    const fullText = base ? (cleanSpoken ? `${base} ${cleanSpoken}` : base) : cleanSpoken;

    setText(fullText);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  };

  // Fallback for Chromium/Electron webviews and multilingual Auto / Bhojpuri Whisper transcription
  const startMediaRecorderFallback = async (sessionId, activeVoiceLang = voiceLang) => {
    if (sessionId !== sessionSeqRef.current || userStoppedRef.current) {
      return;
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
      voiceSessionActiveRef.current = false;
      setVoiceWarning("Microphone capture is not supported in this browser. Please try Chrome or Edge.");
      setIsRecording(false);
      setVoiceMode("idle");
      return;
    }

    const recorderConfig = pickRecorderConfig();
    if (!recorderConfig) {
      voiceSessionActiveRef.current = false;
      setVoiceWarning("Audio recording is not supported in this browser.");
      setIsRecording(false);
      setVoiceMode("idle");
      return;
    }

    setIsRecording(false);
    try {
      stopMediaTracks();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (sessionId !== sessionSeqRef.current || userStoppedRef.current) {
        stream.getTracks().forEach((track) => safeCall(() => track.stop()));
        return;
      }

      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const recorder = recorderConfig.mimeType
        ? new MediaRecorder(stream, { mimeType: recorderConfig.mimeType })
        : new MediaRecorder(stream);

      let finalized = false;
      const runFinalize = async () => {
        if (finalized) return;
        finalized = true;
        clearStopTimeout();
        stopMediaTracks();
        if (sessionId !== sessionSeqRef.current) {
          audioChunksRef.current = [];
          mediaRecorderRef.current = null;
          return;
        }
        setIsRecording(false);
        setVoiceMode("idle");

        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        mediaRecorderRef.current = null;
        await finalizeRecordedAudio(chunks, recorderConfig, activeVoiceLang, sessionId);
      };

      recorder.ondataavailable = (event) => {
        if (sessionId === sessionSeqRef.current && event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        clearStopTimeout();
        stopMediaTracks();
        mediaRecorderRef.current = null;
        if (sessionId !== sessionSeqRef.current) return;
        voiceSessionActiveRef.current = false;
        setIsRecording(false);
        setVoiceMode("idle");
        setVoiceWarning("Microphone recording failed. Check your audio input device and try again.");
      };

      recorder.onstop = () => {
        runFinalize();
      };

      recorder._finalizeFallback = runFinalize;
      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setVoiceMode("recording-media");
    } catch (err) {
      stopMediaTracks();
      voiceSessionActiveRef.current = false;
      setIsRecording(false);
      setVoiceMode("idle");
      setVoiceWarning(formatMicAccessError(err));
    }
  };

  const cycleVoiceLang = () => {
    if (isRecording || isTranscribing) return;
    const idx = VOICE_LANG_OPTIONS.findIndex((opt) => opt.code === voiceLang);
    const next = VOICE_LANG_OPTIONS[(idx + 1) % VOICE_LANG_OPTIONS.length];
    setVoiceLang(next.code);
    try {
      window.localStorage.setItem(VOICE_LANG_STORAGE_KEY, next.code);
    } catch {
      // Ignore storage persistence errors
    }
  };

  const activeVoiceOption =
    VOICE_LANG_OPTIONS.find((opt) => opt.code === voiceLang) || VOICE_LANG_OPTIONS[0];

  const startRecording = () => {
    if (isTranscribing) return;
    clearStopTimeout();
    setVoiceWarning("");
    baseTextRef.current = text.trim();
    hadSpeechResultRef.current = false;
    fallbackStartedRef.current = false;
    userStoppedRef.current = false;
    voiceSessionActiveRef.current = true;
    sessionSeqRef.current += 1;
    const sessionId = sessionSeqRef.current;
    const selectedLangOption = activeVoiceOption;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition || !selectedLangOption.speechLang) {
      startMediaRecorderFallback(sessionId, selectedLangOption.code);
      return;
    }

    if (recognitionRef.current) {
      safeCall(() => recognitionRef.current.abort());
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = selectedLangOption.speechLang;

    recognition.onstart = () => {
      if (sessionId !== sessionSeqRef.current || userStoppedRef.current) {
        safeCall(() => recognition.abort());
        return;
      }
      setIsRecording(true);
      setVoiceMode("recording-speech");
    };

    recognition.onresult = (event) => {
      if (sessionId !== sessionSeqRef.current) return;
      hadSpeechResultRef.current = true;
      let finalTranscript = "";
      let interimTranscript = "";

      for (let i = 0; i < event.results.length; i++) {
        const item = event.results[i];
        const transcriptText = item[0].transcript;
        if (item.isFinal) {
          finalTranscript += transcriptText + " ";
        } else {
          interimTranscript += transcriptText;
        }
      }

      appendSpokenText(finalTranscript + interimTranscript);
    };

    recognition.onerror = (event) => {
      if (sessionId !== sessionSeqRef.current || userStoppedRef.current) return;
      console.warn("Speech recognition error:", event.error);

      if (event.error === "no-speech" || event.error === "aborted") {
        return;
      }

      if (
        (event.error === "network" || event.error === "service-not-allowed" || event.error === "language-not-supported") &&
        !hadSpeechResultRef.current &&
        !fallbackStartedRef.current
      ) {
        fallbackStartedRef.current = true;
        safeCall(() => recognition.abort());
        recognitionRef.current = null;
        startMediaRecorderFallback(sessionId, selectedLangOption.code);
        return;
      }

      setIsRecording(false);
      setVoiceMode("idle");
      voiceSessionActiveRef.current = false;
      if (event.error === "not-allowed") {
        setVoiceWarning("Microphone access denied. Allow microphone permission in your browser settings.");
      } else if (event.error === "audio-capture") {
        setVoiceWarning("No microphone detected. Please connect or enable a microphone and try again.");
      } else {
        setVoiceWarning(`Voice input stopped (${event.error}). Please try again.`);
      }
    };

    recognition.onend = () => {
      if (sessionId !== sessionSeqRef.current) return;
      if (!fallbackStartedRef.current) {
        voiceSessionActiveRef.current = false;
        setIsRecording(false);
        setVoiceMode("idle");
      }
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
      setIsRecording(true);
      setVoiceMode("recording-speech");
    } catch (err) {
      console.warn("Speech recognition failed to start:", err);
      fallbackStartedRef.current = true;
      startMediaRecorderFallback(sessionId, selectedLangOption.code);
    }
  };

  const discardRecording = () => {
    sessionSeqRef.current += 1;
    userStoppedRef.current = true;
    voiceSessionActiveRef.current = false;
    baseTextRef.current = "";
    clearStopTimeout();

    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      safeCall(() => rec.abort());
    }

    const recorder = mediaRecorderRef.current;
    if (recorder) {
      mediaRecorderRef.current = null;
      recorder.ondataavailable = null;
      recorder.onerror = null;
      recorder.onstop = null;
      recorder._finalizeFallback = null;
      if (recorder.state !== "inactive") {
        safeCall(() => recorder.stop());
      }
    }
    audioChunksRef.current = [];
    stopMediaTracks();
    setIsRecording(false);
    setIsTranscribing(false);
    setVoiceMode("idle");
  };

  const stopRecording = () => {
    userStoppedRef.current = true;
    setIsRecording(false);
    setVoiceMode("stopping");

    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      safeCall(() => rec.stop());
    }

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      if (recorder.state === "recording") {
        safeCall(() => recorder.requestData());
      }
      safeCall(() => recorder.stop());
      stopMediaTracks();

      // Safety fallback in case Chromium/Electron fails to emit MediaRecorder.onstop on silent streams
      clearStopTimeout();
      stopTimeoutRef.current = setTimeout(() => {
        if (typeof recorder._finalizeFallback === "function") {
          recorder._finalizeFallback();
        } else {
          mediaRecorderRef.current = null;
          setVoiceMode("idle");
        }
      }, 1500);
    } else {
      stopMediaTracks();
      setVoiceMode("idle");
    }
  };

  // Validate file size and count in the background without cluttering the UI with byte counters
  const handleFileChange = (e) => {
    const incomingFiles = Array.from(e.target.files || []);
    if (incomingFiles.length === 0) return;

    let currentCount = selectedFiles.length;
    let runningBytes = selectedFiles.reduce((sum, f) => sum + (f.size || 0), 0);

    const acceptedBatch = [];
    const newlyRejected = [];

    for (const file of incomingFiles) {
      const isDuplicate =
        selectedFiles.some(
          (existing) =>
            existing.name === file.name &&
            existing.size === file.size &&
            existing.lastModified === file.lastModified
        ) ||
        acceptedBatch.some(
          (added) =>
            added.name === file.name &&
            added.size === file.size &&
            added.lastModified === file.lastModified
        );
      if (isDuplicate) {
        showFileWarning(`"${file.name}" is already attached.`, 3500);
        continue;
      }

      // Block if single file or cumulative total exceeds 20 MB
      if (file.size > MAX_TOTAL_SIZE_BYTES || runningBytes + file.size > MAX_TOTAL_SIZE_BYTES) {
        newlyRejected.push({
          id: `${file.name}_${Date.now()}_${Math.random()}`,
          name: file.name,
          message: `"${file.name}" exceeds the 20 MB limit and couldn't be attached.`,
        });
        continue;
      }

      // Enforce maximum of 3 files per message
      if (currentCount >= 3) {
        showFileWarning("You can attach up to 3 files per message.", 4500);
        break;
      }

      runningBytes += file.size;
      currentCount += 1;
      acceptedBatch.push(file);
    }

    if (acceptedBatch.length > 0) {
      setSelectedFiles((prev) => [...prev, ...acceptedBatch]);
    }

    if (newlyRejected.length > 0) {
      setRejectedFiles((prev) => [...prev, ...newlyRejected]);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const removeFile = (indexToRemove) => {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== indexToRemove));
    setFileLimitWarning("");
  };

  const dismissRejectedFile = (idToRemove) => {
    setRejectedFiles((prev) => prev.filter((item) => item.id !== idToRemove));
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSend = () => {
    if ((!text.trim() && selectedFiles.length === 0) || isLoading || isStreaming) return;

    if (
      voiceSessionActiveRef.current ||
      isRecording ||
      isTranscribing ||
      recognitionRef.current ||
      mediaRecorderRef.current
    ) {
      discardRecording();
    }

    const msgToSend = text;
    const filesToSend = [...selectedFiles];

    baseTextRef.current = "";
    setText("");
    setSelectedFiles([]);
    setRejectedFiles([]);
    setFileLimitWarning("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    onSendMessage(msgToSend, filesToSend);
  };

  return (
    <div className="flex flex-col gap-2.5 w-full">
      {voiceWarning && (
        <InlineAlert
          message={voiceWarning}
          onDismiss={() => setVoiceWarning("")}
        />
      )}

      {fileLimitWarning && (
        <InlineAlert
          message={fileLimitWarning}
          onDismiss={() => setFileLimitWarning("")}
        />
      )}

      {/* Warning banner shown only for files exceeding the size limit */}
      {rejectedFiles.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {rejectedFiles.map((item) => (
            <InlineAlert
              key={item.id}
              variant="destructive"
              message={item.message}
              onDismiss={() => dismissRejectedFile(item.id)}
            />
          ))}
        </div>
      )}

      {/* Attached file chips */}
      {selectedFiles.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-0.5">
          {selectedFiles.map((file, idx) => (
            <AttachmentChip
              key={`${file.name}-${file.lastModified}-${idx}`}
              file={file}
              onRemove={() => removeFile(idx)}
            />
          ))}
        </div>
      )}

      <div
        data-voice-mode={voiceMode}
        className="relative flex items-end gap-1.5 rounded-2xl border border-zinc-200 bg-white p-2 shadow-xs transition-all duration-150 focus-within:border-zinc-400 focus-within:ring-2 focus-within:ring-zinc-900/5 dark:border-zinc-800 dark:bg-zinc-900 dark:focus-within:border-zinc-600 dark:focus-within:ring-white/10"
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.md,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,text/csv"
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => {
            if (selectedFiles.length >= 3) {
              showFileWarning("You can attach up to 3 files per message.", 4000);
            } else {
              fileInputRef.current?.click();
            }
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          title="Attach files"
          aria-label="Attach files"
        >
          <Plus size={18} strokeWidth={2} className="pointer-events-none" />
        </button>

        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = `${Math.min(e.target.scrollHeight, 180)}px`;
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            isRecording
              ? "Listening... Speak now"
              : isTranscribing
                ? "Transcribing voice..."
                : "Ask me anything..."
          }
          className="flex-1 min-h-[36px] bg-transparent border-0 px-1.5 py-1.5 text-sm leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-0 resize-none max-h-44 dark:text-zinc-100 dark:placeholder:text-zinc-500"
        />

        {!isRecording && !isTranscribing && (
          <button
            type="button"
            onClick={cycleVoiceLang}
            className="mb-1 flex h-7 shrink-0 items-center justify-center rounded-full border border-zinc-200 px-2 text-[11px] font-medium text-zinc-600 transition-colors hover:border-zinc-300 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            title={`${activeVoiceOption.title} (click to switch EN / Hindi / Bhojpuri / Auto)`}
            aria-label={`Voice language: ${activeVoiceOption.shortLabel}`}
          >
            {activeVoiceOption.shortLabel}
          </button>
        )}

        {isRecording ? (
          <button
            key="voice-stop-btn"
            type="button"
            onClick={stopRecording}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-600 text-white shadow-xs ring-2 ring-red-500/25 transition-colors hover:bg-red-500"
            title="Stop voice input"
            aria-label="Stop voice input"
          >
            <Square size={12} className="fill-current pointer-events-none" />
          </button>
        ) : isTranscribing ? (
          <button
            key="voice-transcribing-btn"
            type="button"
            disabled
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-500 opacity-75 cursor-wait dark:text-zinc-400"
            title="Transcribing voice..."
            aria-label="Transcribing voice"
          >
            <Loader2 size={18} className="animate-spin pointer-events-none" />
          </button>
        ) : (
          <button
            key="voice-start-btn"
            type="button"
            onClick={startRecording}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            title="Voice input"
            aria-label="Voice input"
          >
            <Mic size={18} strokeWidth={1.9} className="pointer-events-none" />
          </button>
        )}

        {isStreaming ? (
          <button
            type="button"
            onClick={handleStop}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white shadow-xs transition-all duration-150 hover:bg-zinc-800 active:scale-95 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
            title="Stop generating"
            aria-label="Stop generating"
          >
            <Square size={12} className="fill-current pointer-events-none" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSend}
            disabled={(!text.trim() && selectedFiles.length === 0) || isLoading}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white shadow-xs transition-all duration-150 hover:bg-zinc-800 active:scale-95 disabled:bg-zinc-200 disabled:text-zinc-400 disabled:shadow-none disabled:active:scale-100 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500"
            title="Send message"
            aria-label="Send message"
          >
            <ArrowUp size={17} strokeWidth={2.25} className="pointer-events-none" />
          </button>
        )}
      </div>
    </div>
  );
};

export default MessageInput;