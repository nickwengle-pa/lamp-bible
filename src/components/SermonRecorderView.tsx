"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Mic,
  Square,
  Pause,
  Play,
  Upload,
  Sparkles,
  Loader2,
  Clock,
  Trash2,
  AlertCircle,
  Sun,
  Captions,
  FolderOpen,
  Download,
  HardDrive,
  RotateCcw,
  Moon,
  MoonStar,
  MicOff,
} from "lucide-react";
import { AppSettings, StudyNote } from "@/lib/types";
import { formatDuration } from "@/lib/client-api";
import {
  RecoveredRecording,
  SermonDraftFields,
  appendRecordingChunk,
  clearSermonDraft,
  clearUserRecordings,
  deleteRecordingSession,
  loadPendingRecording,
  loadSermonDraft,
  saveSermonDraft,
  startRecordingSession,
  updateRecordingSeconds,
} from "@/lib/recording-store";
import { plainTextToSafeHtml, richHtmlToPlainText, sanitizeRichNoteHtml } from "@/lib/rich-text";
import { detectInstallPlatform } from "@/lib/install-prompt";
import SermonNotesEditor, { SermonNotesEditorHandle } from "./sermon/SermonNotesEditor";
import RecordingBubble from "./sermon/RecordingBubble";
import PreRecordSheet from "./sermon/PreRecordSheet";
import DimScreen from "./sermon/DimScreen";
import Waveform from "./sermon/Waveform";
import {
  DEFAULT_RECORD_PREFS,
  QUIET_OFF_SHORTCUT,
  RecordPrefs,
  loadRecordPrefs,
  runShortcut,
  saveRecordPrefs,
} from "./sermon/record-prefs";

interface SermonRecorderViewProps {
  settings: AppSettings;
  /** Scopes the on-device backup so another person on this device never sees it. */
  userId: string;
  existingSeries?: string[];
  onNoteCreated: (note: StudyNote) => void;
  /** Called when the background transcript finishes and the note is updated. */
  onNoteUpdated?: (note: StudyNote) => void;
  /** Short message for the app-wide notice bar. */
  onNotice?: (message: string) => void;
  onOpenSettings: () => void;
  /** False while another tab of the app is showing (the recorder stays mounted). */
  isVisible?: boolean;
  /** Brings the Record tab back on screen (used by the floating bubble). */
  onShowRecorder?: () => void;
  /** Goes to the Home screen (after a recording is cancelled). */
  onGoHome?: () => void;
  onRecordingStatusChange?: (status: {
    isRecording: boolean;
    isPaused: boolean;
    seconds: number;
    hasUnsaved: boolean;
  }) => void;
}

type SpeechRecInstance = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart?: (() => void) | null;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

interface PendingRecovery {
  recording: RecoveredRecording | null;
  draft: (SermonDraftFields & { updatedAt: string }) | null;
}

function audioExtension(mime: string): string {
  const clean = (mime || "audio/webm").split(";")[0];
  if (clean.includes("mp4") || clean.includes("m4a") || clean.includes("aac")) return "m4a";
  if (clean.includes("mpeg") || clean.includes("mp3")) return "mp3";
  if (clean.includes("wav")) return "wav";
  if (clean.includes("ogg")) return "ogg";
  return "webm";
}

function describeSavedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "earlier";
  return d.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Reads a response that may not be JSON (a 413 or 502 page, for example). */
async function readJsonSafely<T>(res: Response): Promise<Partial<T> & { error?: string }> {
  const raw = await res.text().catch(() => "");
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Partial<T> & { error?: string };
  } catch {
    return {};
  }
}

function sermonErrorForStatus(status: number): string {
  if (status === 413) {
    return "That recording is too large to send. Download it, compress it to a voice bitrate (MP3 or M4A at 32 to 64 kbps), and upload it again.";
  }
  if (status === 429) {
    return "You've reached today's AI limit. Your recording is still here, so you can try again tomorrow or download it.";
  }
  if (status === 401) {
    return "Your sign-in expired. Sign in again; your recording is still saved on this device.";
  }
  return `The server couldn't process this sermon (error ${status}). Your recording is still here, so you can try again or download it.`;
}

export default function SermonRecorderView({
  settings,
  userId,
  existingSeries = [],
  onNoteCreated,
  onNoteUpdated,
  onNotice,
  onOpenSettings,
  isVisible = true,
  onShowRecorder,
  onGoHome,
  onRecordingStatusChange,
}: SermonRecorderViewProps) {
  const [title, setTitle] = useState("");
  const [speaker, setSpeaker] = useState("");
  const [church, setChurch] = useState("");
  const [series, setSeries] = useState("");
  const [rawNotes, setRawNotes] = useState("");
  const [rawNotesHtml, setRawNotesHtml] = useState("");
  const rawNotesHtmlRef = useRef("");
  const notesEditorRef = useRef<SermonNotesEditorHandle | null>(null);

  // Per-device recorder choices (captions, room mic, auto dim, iPhone shortcuts)
  const [prefs, setPrefs] = useState<RecordPrefs>(DEFAULT_RECORD_PREFS);
  const prefsRef = useRef<RecordPrefs>(DEFAULT_RECORD_PREFS);
  const [platform, setPlatform] = useState<"ios" | "android" | "other">("other");
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [dimmed, setDimmed] = useState(false);
  /** The phone has muted or taken the microphone mid-recording. */
  const [micProblem, setMicProblem] = useState(false);
  /** Shown after a recording ends when Do Not Disturb or Silent was ticked. */
  const [quietReminder, setQuietReminder] = useState(false);
  const quietConfirmedRef = useRef(false);
  /** Finalize pressed: make the study notes as soon as the recording has stopped. */
  const [pendingFinalize, setPendingFinalize] = useState(false);
  const liveCaptionsEnabled = prefs.captions;

  // Live Captions state
  const [liveTranscript, setLiveTranscript] = useState("");
  const [interimCaption, setInterimCaption] = useState("");
  const [captionsSupported, setCaptionsSupported] = useState(false);

  // Wake Lock state
  const [wakeLockActive, setWakeLockActive] = useState(false);

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioFileName, setAudioFileName] = useState<string | null>(null);

  // Processing state
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // On-device backup state
  const [pendingRecovery, setPendingRecovery] = useState<PendingRecovery | null>(null);
  const [draftPersistReady, setDraftPersistReady] = useState(false);
  const [backupActive, setBackupActive] = useState(false);
  const [backupFailed, setBackupFailed] = useState(false);
  const recSessionIdRef = useRef<string | null>(null);
  const chunkSeqRef = useRef(0);
  const secondsRef = useRef(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  /** True once the person (not the phone) has asked the recording to stop. */
  const userStopRef = useRef(false);
  /** Cancel Recording pressed: throw this recording away instead of keeping it. */
  const cancelledRef = useRef(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const speechFailsRef = useRef(0);
  const speechRetryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wakeLockRef = useRef<any>(null);
  const speechRef = useRef<SpeechRecInstance | null>(null);
  const isRecordingRef = useRef(false);
  const isPausedRef = useRef(false);
  const audioUrlRef = useRef<string | null>(null);

  useEffect(() => {
    audioUrlRef.current = audioUrl;
  }, [audioUrl]);

  useEffect(() => {
    secondsRef.current = seconds;
  }, [seconds]);

  useEffect(() => {
    const saved = loadRecordPrefs();
    prefsRef.current = saved;
    setPrefs(saved);
    setPlatform(detectInstallPlatform());
  }, []);

  const updatePrefs = (next: RecordPrefs) => {
    prefsRef.current = next;
    setPrefs(next);
    saveRecordPrefs(next);
  };

  /** Sets the notes box from outside it (recovery, reset after saving). */
  const applyNotesHtml = (html: string) => {
    const safe = sanitizeRichNoteHtml(html, 50000);
    notesEditorRef.current?.setHtml(safe);
    rawNotesHtmlRef.current = safe;
    setRawNotesHtml(safe);
    setRawNotes(richHtmlToPlainText(safe));
  };

  // Look for an unfinished sermon left on this device (crash, refresh, closed tab).
  useEffect(() => {
    let cancelled = false;
    setDraftPersistReady(false);
    setPendingRecovery(null);
    (async () => {
      const [recording, draft] = await Promise.all([
        loadPendingRecording(userId),
        loadSermonDraft(userId),
      ]);
      if (cancelled) return;
      if (recording || draft) {
        setPendingRecovery({ recording, draft });
      } else {
        setDraftPersistReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Keep the typed draft on this device as it changes (not while a recovery
  // choice is pending, so an empty form never overwrites the saved draft).
  useEffect(() => {
    if (!draftPersistReady) return;
    const t = setTimeout(() => {
      saveSermonDraft(userId, {
        title,
        speaker,
        church,
        series,
        rawNotes,
        rawNotesHtml,
        liveTranscript,
      });
    }, 800);
    return () => clearTimeout(t);
  }, [draftPersistReady, userId, title, speaker, church, series, rawNotes, rawNotesHtml, liveTranscript]);

  const recoverSavedSermon = ({ includeAudio = true }: { includeAudio?: boolean } = {}) => {
    const pending = pendingRecovery;
    if (!pending) return;
    if (pending.draft) {
      setTitle((v) => v || pending.draft!.title);
      setSpeaker((v) => v || pending.draft!.speaker);
      setChurch((v) => v || pending.draft!.church);
      setSeries((v) => v || pending.draft!.series);
      const draftHtml =
        pending.draft.rawNotesHtml || plainTextToSafeHtml(pending.draft.rawNotes);
      applyNotesHtml(`${draftHtml}${rawNotesHtmlRef.current}`);
      setLiveTranscript((v) =>
        v ? `${pending.draft!.liveTranscript} ${v}` : pending.draft!.liveTranscript
      );
    }
    if (includeAudio && pending.recording && !isRecordingRef.current) {
      const rec = pending.recording;
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      if (recSessionIdRef.current && recSessionIdRef.current !== rec.id) {
        deleteRecordingSession(recSessionIdRef.current);
      }
      recSessionIdRef.current = rec.id;
      setAudioBlob(rec.blob);
      setAudioUrl(URL.createObjectURL(rec.blob));
      setSeconds(rec.seconds);
      const mb = (rec.blob.size / (1024 * 1024)).toFixed(1);
      setAudioFileName(
        `Recovered recording (${formatDuration(rec.seconds) || "clip"} · ${mb} MB)`
      );
    }
    setPendingRecovery(null);
    setDraftPersistReady(true);
  };

  const discardSavedSermon = () => {
    const pending = pendingRecovery;
    if (pending?.recording) deleteRecordingSession(pending.recording.id);
    if (pending?.draft) clearSermonDraft(userId);
    setPendingRecovery(null);
    setDraftPersistReady(true);
  };

  useEffect(() => {
    onRecordingStatusChange?.({
      isRecording,
      isPaused,
      seconds,
      hasUnsaved: Boolean(
        isRecording || audioBlob || rawNotes.trim() || liveTranscript.trim()
      ),
    });
  }, [
    isRecording,
    isPaused,
    seconds,
    audioBlob,
    rawNotes,
    liveTranscript,
    onRecordingStatusChange,
  ]);

  useEffect(() => {
    const win = window as any;
    setCaptionsSupported(
      Boolean(win.SpeechRecognition || win.webkitSpeechRecognition)
    );
    return () => {
      cleanupAudioResources();
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    };
  }, []);

  const requestWakeLock = async () => {
    try {
      const nav = navigator as any;
      if (nav.wakeLock?.request) {
        wakeLockRef.current = await nav.wakeLock.request("screen");
        setWakeLockActive(true);
        wakeLockRef.current.addEventListener?.("release", () => {
          // The phone drops the lock whenever the app leaves the screen;
          // the recording watchdog asks for it again on return.
          wakeLockRef.current = null;
          setWakeLockActive(false);
        });
      }
    } catch {
      setWakeLockActive(false);
    }
  };

  const releaseWakeLock = () => {
    try {
      wakeLockRef.current?.release?.();
    } catch {
      // ignore
    }
    wakeLockRef.current = null;
    setWakeLockActive(false);
  };

  const startLiveCaptions = () => {
    if (!prefsRef.current.captions) return;
    if (speechRef.current) return; // already listening
    if (speechRetryRef.current) {
      clearTimeout(speechRetryRef.current);
      speechRetryRef.current = null;
    }
    const win = window as any;
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      const rec: SpeechRecInstance = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";

      rec.onresult = (event: any) => {
        speechFailsRef.current = 0;
        let finalChunk = "";
        let interimChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const text = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) {
            finalChunk += text + " ";
          } else {
            interimChunk += text;
          }
        }
        if (finalChunk.trim()) {
          setLiveTranscript((prev) =>
            prev ? `${prev} ${finalChunk.trim()}` : finalChunk.trim()
          );
        }
        setInterimCaption(interimChunk);
      };

      rec.onerror = () => {
        // Non-fatal: MediaRecorder still captures audio cleanly
      };

      rec.onend = () => {
        setInterimCaption("");
        if (speechRef.current !== rec) return; // stopped on purpose
        speechRef.current = null;
        // Captions end by themselves every minute or so, and whenever the
        // phone borrows the microphone (keyboard dictation, Siri, a call).
        // Start a fresh listener, backing off if the phone keeps refusing.
        if (!isRecordingRef.current || isPausedRef.current) return;
        const fails = speechFailsRef.current++;
        if (fails >= 10) return; // the watchdog tries again on the next change
        speechRetryRef.current = setTimeout(() => {
          speechRetryRef.current = null;
          if (isRecordingRef.current && !isPausedRef.current) startLiveCaptions();
        }, Math.min(15000, 400 * 2 ** Math.min(fails, 6)));
      };

      speechRef.current = rec;
      rec.start();
    } catch {
      // ignore
    }
  };

  const stopLiveCaptions = () => {
    if (speechRetryRef.current) {
      clearTimeout(speechRetryRef.current);
      speechRetryRef.current = null;
    }
    const rec = speechRef.current;
    speechRef.current = null;
    try {
      rec?.stop();
    } catch {
      // ignore
    }
    setInterimCaption("");
  };

  /**
   * Puts a live recording back on its feet after the phone interferes with it
   * (the keyboard's dictation mic, Siri, a call, a trip to another app).
   * Runs every couple of seconds while recording, and at once on any event
   * that hints at trouble. `nudge` also restarts captions that gave up.
   */
  const healRecording = (nudge = false) => {
    if (!isRecordingRef.current || isPausedRef.current) return;
    const rec = mediaRecorderRef.current;
    const track = streamRef.current?.getAudioTracks()[0];

    // The phone ended the microphone for good: close the clip cleanly so the
    // audio so far is kept (recorder.onstop explains what happened).
    if (!track || track.readyState === "ended") {
      if (rec && rec.state !== "inactive") {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
      return;
    }

    if (rec && rec.state === "paused") {
      try {
        rec.resume();
      } catch {
        // ignore
      }
    }
    const ctx = audioCtxRef.current;
    if (ctx && ctx.state !== "running" && ctx.state !== "closed") {
      ctx.resume().catch(() => {});
    }
    setMicProblem(track.muted);
    if (!wakeLockRef.current && !document.hidden) requestWakeLock();
    if (!speechRef.current && !speechRetryRef.current && (nudge || speechFailsRef.current < 10)) {
      if (nudge) speechFailsRef.current = 0;
      startLiveCaptions();
    }
  };

  const cleanupAudioResources = () => {
    isRecordingRef.current = false;
    isPausedRef.current = false;
    stopLiveCaptions();
    releaseWakeLock();
    if (timerRef.current) clearInterval(timerRef.current);
    analyserRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  const startRecording = async (quietConfirmed = false) => {
    setError(null);
    setChecklistOpen(false);
    setQuietReminder(false);
    setMicProblem(false);
    quietConfirmedRef.current = quietConfirmed;
    userStopRef.current = false;
    cancelledRef.current = false;
    speechFailsRef.current = 0;
    try {
      // Phones clean up microphone audio as if it were a phone call, which
      // thins out a voice coming from across a room through a PA. Room mode
      // asks for the plain microphone (still mono, still level-boosted).
      const room = prefsRef.current.roomMic;
      const wanted: MediaTrackConstraints = {
        channelCount: 1,
        autoGainControl: true,
        echoCancellation: !room,
        noiseSuppression: !room,
      };
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: wanted });
      } catch (err) {
        if ((err as DOMException)?.name !== "OverconstrainedError") throw err;
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      streamRef.current = stream;
      const micTrack = stream.getAudioTracks()[0];
      if (micTrack) {
        micTrack.addEventListener("mute", () => healRecording());
        micTrack.addEventListener("unmute", () => healRecording(true));
        micTrack.addEventListener("ended", () => healRecording());
      }

      // Keep phone screen awake during church!
      await requestWakeLock();

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      analyserRef.current = analyser; // read by <Waveform>, a few times a second

      // 32 kbps Opus keeps a 60-minute sermon to about 14 MB and gives the
      // transcriber noticeably more of the voice to work with than 24 kbps.
      // AAC (older iPhones) needs about twice the bitrate for the same quality.
      const canRecord = (mime: string) => MediaRecorder.isTypeSupported(mime);
      const preferredMime = canRecord("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : canRecord("audio/webm")
        ? "audio/webm"
        : canRecord("audio/mp4")
        ? "audio/mp4"
        : "";

      const recorder = preferredMime
        ? new MediaRecorder(stream, {
            mimeType: preferredMime,
            audioBitsPerSecond: preferredMime.startsWith("audio/mp4") ? 64000 : 32000,
          })
        : new MediaRecorder(stream);

      // The clip from before (if any) is replaced by this one.
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      setAudioBlob(null);
      setAudioUrl(null);
      setAudioFileName(null);

      // A new clip replaces the one in memory, so drop that clip's backup too.
      if (recSessionIdRef.current) {
        deleteRecordingSession(recSessionIdRef.current);
        recSessionIdRef.current = null;
      }
      // Starting fresh while an old sermon waits for recovery: bring back its
      // typed notes (so nothing typed is lost) and keep its audio backup on
      // the device until a sermon is saved or a week passes.
      if (pendingRecovery) recoverSavedSermon({ includeAudio: false });
      const sessionMime = recorder.mimeType || preferredMime || "audio/webm";
      const sessionId = await startRecordingSession(userId, sessionMime);
      recSessionIdRef.current = sessionId;
      chunkSeqRef.current = 0;
      setBackupActive(Boolean(sessionId));
      setBackupFailed(false);

      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size === 0 || cancelledRef.current) return;
        chunksRef.current.push(e.data);
        const id = recSessionIdRef.current;
        if (!id) return;
        const seq = chunkSeqRef.current++;
        appendRecordingChunk(id, seq, e.data, secondsRef.current).then((ok) => {
          if (!ok) {
            setBackupFailed(true);
            setBackupActive(false);
          }
        });
      };
      recorder.onstop = () => {
        if (cancelledRef.current) {
          // Cancelled: keep nothing, not even the on-device backup.
          chunksRef.current = [];
          if (recSessionIdRef.current) {
            deleteRecordingSession(recSessionIdRef.current);
            recSessionIdRef.current = null;
          }
          setBackupActive(false);
          cleanupAudioResources();
          setMicProblem(false);
          setDimmed(false);
          setSeconds(0);
          return;
        }
        const mime = recorder.mimeType || sessionMime;
        const blob = new Blob(chunksRef.current, { type: mime });
        if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
        const url = URL.createObjectURL(blob);
        const finalSeconds = secondsRef.current;
        setAudioBlob(blob);
        setAudioUrl(url);
        const mb = (blob.size / (1024 * 1024)).toFixed(1);
        setAudioFileName(
          `Live Sermon (${formatDuration(finalSeconds) || "clip"} · ${mb} MB)`
        );
        if (recSessionIdRef.current) {
          updateRecordingSeconds(recSessionIdRef.current, finalSeconds);
        }
        setBackupActive(false);
        cleanupAudioResources();
        setMicProblem(false);
        setDimmed(false);
        if (quietConfirmedRef.current) setQuietReminder(true);
        if (!userStopRef.current) {
          // The phone stopped it, not the person.
          setIsRecording(false);
          setIsPaused(false);
          setPendingFinalize(false);
          setError(
            `Your phone stopped the microphone at ${formatDuration(finalSeconds) || "0:00"} (another app or a call took it). Everything up to then is safe below: make study notes from it, or download it before you record again.`
          );
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(1000);
      isRecordingRef.current = true;
      isPausedRef.current = false;
      setIsRecording(true);
      setIsPaused(false);
      setSeconds(0);

      startLiveCaptions();

      timerRef.current = setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);
    } catch {
      cleanupAudioResources();
      setIsRecording(false);
      setIsPaused(false);
      setError(
        "Microphone permission was denied or unavailable. You can still upload an audio file or type your live sermon notes below."
      );
    }
  };

  const togglePause = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (isPaused) {
      rec.resume();
      isPausedRef.current = false;
      setIsPaused(false);
      startLiveCaptions();
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } else {
      rec.pause();
      isPausedRef.current = true;
      setIsPaused(true);
      stopLiveCaptions();
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };

  const stopRecording = () => {
    userStopRef.current = true;
    isRecordingRef.current = false;
    isPausedRef.current = false;
    stopLiveCaptions();
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    }
    setIsRecording(false);
    setIsPaused(false);
  };

  const handleUploadAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 48 * 1024 * 1024) {
      setError(
        "Audio file is larger than 48 MB. Please compress it to voice bitrate (e.g. MP3/M4A 32-64kbps) first."
      );
      return;
    }
    setError(null);
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    // An uploaded file already lives on the device, so no backup is needed,
    // and it replaces any recorded clip (and that clip's backup).
    if (recSessionIdRef.current) {
      deleteRecordingSession(recSessionIdRef.current);
      recSessionIdRef.current = null;
    }
    setAudioBlob(file);
    setAudioUrl(URL.createObjectURL(file));
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    setAudioFileName(`${file.name} (${mb} MB)`);
  };

  const clearAudio = () => {
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    if (recSessionIdRef.current) {
      deleteRecordingSession(recSessionIdRef.current);
      recSessionIdRef.current = null;
    }
    setAudioBlob(null);
    setAudioUrl(null);
    setAudioFileName(null);
    setSeconds(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  /** Cancel Recording: discard the audio, captions and notes, then go Home. */
  const cancelRecording = () => {
    setConfirmCancel(false);
    setPendingFinalize(false);
    cancelledRef.current = true;
    stopRecording();
    setTitle("");
    setSpeaker("");
    setChurch("");
    setSeries("");
    applyNotesHtml("");
    setLiveTranscript("");
    setInterimCaption("");
    setQuietReminder(false);
    setError(null);
    clearSermonDraft(userId);
    onGoHome?.();
  };

  /** Finalize: stop the recording, then make the study notes straight away. */
  const finalizeRecording = () => {
    setPendingFinalize(true);
    stopRecording();
  };

  // Watchdog: keep a live recording healthy without the person noticing.
  useEffect(() => {
    if (!isRecording) return;
    const id = setInterval(() => healRecording(), 2500);
    const nudge = () => healRecording(true);
    const onVisible = () => {
      if (!document.hidden) nudge();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", nudge);
    // Leaving the notes box is when the keyboard (and its mic key) goes away.
    document.addEventListener("focusout", nudge);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", nudge);
      document.removeEventListener("focusout", nudge);
    };
    // healRecording only reads refs, so one subscription per recording is right.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRecording]);

  // Auto Dim: black out the screen after 45 seconds without a touch.
  useEffect(() => {
    if (!isRecording || !prefs.autoDim || dimmed) return;
    let t = setTimeout(() => setDimmed(true), 45000);
    const reset = () => {
      clearTimeout(t);
      t = setTimeout(() => setDimmed(true), 45000);
    };
    window.addEventListener("pointerdown", reset, true);
    window.addEventListener("keydown", reset, true);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointerdown", reset, true);
      window.removeEventListener("keydown", reset, true);
    };
  }, [isRecording, prefs.autoDim, dimmed]);

  const handleGenerate = async () => {
    if (!audioBlob && !rawNotes.trim() && !liveTranscript.trim()) {
      setError(
        "Record or upload sermon audio, capture live captions, or jot down some notes first."
      );
      return;
    }
    if (isRecording) {
      finalizeRecording();
      return;
    }

    setProcessing(true);
    setError(null);
    try {
      const form = new FormData();
      if (title.trim()) form.append("title", title.trim());
      if (speaker.trim()) form.append("speaker", speaker.trim());
      if (church.trim()) form.append("church", church.trim());
      if (series.trim()) form.append("series", series.trim());
      if (rawNotes.trim()) form.append("rawNotes", rawNotes.trim());
      if (rawNotesHtml) form.append("rawNotesHtml", rawNotesHtml);
      if (liveTranscript.trim())
        form.append("liveTranscript", liveTranscript.trim());
      if (seconds > 0) form.append("durationSeconds", String(seconds));

      if (audioBlob) {
        const cleanMime = (audioBlob.type || "audio/webm").split(";")[0];
        const ext = cleanMime.includes("mp4")
          ? "m4a"
          : cleanMime.includes("mpeg")
          ? "mp3"
          : cleanMime.includes("wav")
          ? "wav"
          : "webm";
        const file = new File([audioBlob], `sermon.${ext}`, {
          type: cleanMime,
        });
        form.append("audio", file);
      }

      const headers: Record<string, string> = {};
      if (settings.geminiApiKey.trim()) {
        headers["x-gemini-api-key"] = settings.geminiApiKey.trim();
      }

      const res = await fetch("/api/ai/sermon", {
        method: "POST",
        headers,
        body: form,
      });

      const data = await readJsonSafely<{
        note: StudyNote;
        transcriptJob: { fileName: string; fileUri: string; mimeType: string };
      }>(res);
      if (!res.ok || !data.note) {
        throw new Error(
          data.error || (res.ok ? "Failed to structure sermon notes." : sermonErrorForStatus(res.status))
        );
      }
      const note = data.note;

      // Reset draft cleanly now that the sermon has been saved to the Library,
      // and drop the on-device backup that kept it safe until now.
      clearAudio();
      setTitle("");
      setSpeaker("");
      setChurch("");
      setSeries("");
      applyNotesHtml("");
      setLiveTranscript("");
      setInterimCaption("");
      clearUserRecordings(userId);
      clearSermonDraft(userId);

      onNoteCreated(note);

      if (data.transcriptJob) {
        requestTranscript(note, data.transcriptJob, headers);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setProcessing(false);
    }
  };

  // Finalize pressed while recording: run once the clip has been put together.
  useEffect(() => {
    if (!pendingFinalize || isRecording || !audioBlob) return;
    setPendingFinalize(false);
    handleGenerate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingFinalize, isRecording, audioBlob]);

  /** The full transcript is written in a second, slower request after the notes. */
  const requestTranscript = async (
    note: StudyNote,
    job: { fileName: string; fileUri: string; mimeType: string },
    headers: Record<string, string>
  ) => {
    try {
      const res = await fetch("/api/ai/sermon/transcript", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ noteId: note.id, ...job }),
      });
      const data = await readJsonSafely<{ note: StudyNote }>(res);
      if (!res.ok || !data.note) throw new Error(data.error || `error ${res.status}`);
      onNoteUpdated?.(data.note);
      onNotice?.(`The full transcript for "${data.note.title}" is ready.`);
    } catch {
      onNotice?.(
        `Your sermon notes saved, but the full transcript for "${note.title}" didn't finish.`
      );
    }
  };

  return (
    <div className="max-w-4xl mx-auto pb-16 space-y-6">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight">
          Record a sermon
        </h1>
        <p className="text-sm text-[#6B635B] dark:text-[#A39A90] mt-1">
          Made for a full Sunday service of an hour or more. Lamp keeps the screen awake, shows live captions and turns the recording into study notes.
        </p>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-4 flex items-start gap-3 text-sm text-rose-800 dark:text-rose-200">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p>{error}</p>
            {error.toLowerCase().includes("api key") && (
              <button
                onClick={onOpenSettings}
                className="mt-2 text-xs font-semibold underline"
              >
                Open Settings to check your Gemini API key →
              </button>
            )}
          </div>
        </div>
      )}

      {pendingRecovery && !isRecording && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-4 flex flex-col sm:flex-row sm:items-center gap-3 text-sm text-amber-900 dark:text-amber-100">
          <RotateCcw className="w-5 h-5 shrink-0" />
          <p className="flex-1">
            We kept an unfinished sermon on this device
            {pendingRecovery.recording
              ? `: a ${formatDuration(pendingRecovery.recording.seconds) || "short"} recording from ${describeSavedAt(pendingRecovery.recording.updatedAt)}`
              : pendingRecovery.draft
              ? `: notes from ${describeSavedAt(pendingRecovery.draft.updatedAt)}`
              : ""}
            {pendingRecovery.recording && pendingRecovery.draft ? ", with your notes" : ""}.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => recoverSavedSermon()}
              className="px-3.5 py-2 rounded-xl bg-[#9A6B24] hover:bg-[#7B531A] text-white text-xs font-semibold"
            >
              Recover
            </button>
            <button
              type="button"
              onClick={discardSavedSermon}
              className="px-3.5 py-2 rounded-xl border border-amber-300 dark:border-amber-800 text-xs font-medium hover:bg-amber-100 dark:hover:bg-amber-900/40"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {quietReminder && !isRecording && (
        <div className="rounded-2xl bg-[#FAF4E8] dark:bg-[#251E15] border border-[#DFC9A3] dark:border-[#4A3A22] p-4 flex flex-col sm:flex-row sm:items-center gap-3 text-sm text-[#5F4114] dark:text-[#E8C98F]">
          <MoonStar className="w-5 h-5 shrink-0" />
          <p className="flex-1">
            Recording finished. Remember to turn Do Not Disturb off and your ringer back on.
          </p>
          <div className="flex gap-2">
            {platform === "ios" && prefs.shortcutsReady && (
              <button
                type="button"
                onClick={() => {
                  setQuietReminder(false);
                  runShortcut(QUIET_OFF_SHORTCUT);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#9A6B24] hover:bg-[#7B531A] text-white text-xs font-semibold"
              >
                Turn Off Quiet Mode
              </button>
            )}
            <button
              type="button"
              onClick={() => setQuietReminder(false)}
              className="px-3.5 py-2 rounded-xl border border-[#DFC9A3] dark:border-[#4A3A22] text-xs font-medium hover:bg-[#F3E6CC] dark:hover:bg-[#33281A]"
            >
              Done
            </button>
          </div>
        </div>
      )}

      <PreRecordSheet
        open={checklistOpen}
        platform={platform}
        captionsSupported={captionsSupported}
        prefs={prefs}
        onPrefsChange={updatePrefs}
        onCancel={() => setChecklistOpen(false)}
        onStart={(quietConfirmed) => startRecording(quietConfirmed)}
      />

      {isRecording && !dimmed && (
        <RecordingBubble
          timeLabel={formatDuration(seconds) || "0:00"}
          isPaused={isPaused}
          micProblem={micProblem}
          onOpenRecorder={isVisible ? undefined : onShowRecorder}
          onTogglePause={togglePause}
          onSave={stopRecording}
          onFinalize={finalizeRecording}
          onCancel={cancelRecording}
          onDim={() => setDimmed(true)}
        />
      )}

      {confirmCancel && isRecording && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="cancel-recording-title"
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] lamp-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmCancel(false);
          }}
        >
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[#FDFCFA] dark:bg-[#1D1A17] border-t sm:border border-[#E6DCCB] dark:border-[#2F2A24] shadow-2xl px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 lamp-sheet-up">
            <h2 id="cancel-recording-title" className="font-serif text-xl font-medium">
              Cancel This Recording?
            </h2>
            <p className="mt-1.5 text-sm text-[#6B635B] dark:text-[#A39A90]">
              The audio, captions and notes from this recording are deleted and can&apos;t be brought back.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                className="h-12 rounded-2xl border border-[#DFD5C5] dark:border-[#36302A] text-sm font-semibold"
              >
                Keep Recording
              </button>
              <button
                type="button"
                onClick={cancelRecording}
                className="h-12 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold"
              >
                Yes, Discard
              </button>
            </div>
          </div>
        </div>
      )}

      {isRecording && dimmed && (
        <DimScreen
          timeLabel={formatDuration(seconds) || "0:00"}
          isPaused={isPaused}
          micProblem={micProblem}
          onWake={() => setDimmed(false)}
        />
      )}

      {/* Recorder Console Card */}
      <div className="rounded-3xl bg-[#FDFCFA] dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#2F2A24] p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col items-center text-center">
          {/* Status Pills: Timer + Wake Lock + Captions */}
          <div className="flex flex-wrap items-center justify-center gap-2 mb-5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#FAF7F2] dark:bg-[#141210] border border-[#E6DCCB] dark:border-[#2F2A24] text-xs font-mono font-semibold text-[#574F47] dark:text-[#D5CBC0]">
              <span
                className={`h-2 w-2 rounded-full ${
                  isRecording && !isPaused
                    ? "bg-rose-500 animate-pulse"
                    : isPaused
                    ? "bg-amber-500"
                    : "bg-[#B88435]/50"
                }`}
              />
              <Clock className="w-3.5 h-3.5" />
              <span>{formatDuration(seconds) || "0:00"}</span>
              {isRecording && (
                <span className="text-[11px] font-sans text-rose-600 dark:text-rose-400">
                  {isPaused ? "Paused" : "Live"}
                </span>
              )}
            </div>

            {wakeLockActive && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                <Sun className="w-3 h-3" />
                Screen Awake
              </span>
            )}

            {isRecording && backupActive && (
              <span
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-[11px] font-medium text-emerald-800 dark:text-emerald-300"
                title="If this tab closes or the phone restarts, you can recover the recording here."
              >
                <HardDrive className="w-3 h-3" />
                Backed up on this device
              </span>
            )}

            {isRecording && backupFailed && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[11px] font-medium text-amber-800 dark:text-amber-200">
                <AlertCircle className="w-3 h-3" />
                No device backup: keep this tab open
              </span>
            )}

            {captionsSupported && (
              <button
                type="button"
                onClick={() => {
                  const next = !liveCaptionsEnabled;
                  updatePrefs({ ...prefs, captions: next });
                  if (isRecording && !isPaused) {
                    if (next) startLiveCaptions();
                    else stopLiveCaptions();
                  }
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-medium transition ${
                  liveCaptionsEnabled
                    ? "bg-[#F7EAD0]/70 border-[#E5CCA0] text-[#7B531A] dark:bg-[#33281A] dark:border-[#4B3A23] dark:text-[#E8C98F]"
                    : "bg-[#FAF7F2] dark:bg-[#141210] border-[#E6DCCB] dark:border-[#2F2A24] text-[#6B635B]"
                }`}
              >
                <Captions className="w-3 h-3" />
                Live Captions: {liveCaptionsEnabled ? "On" : "Off"}
              </button>
            )}
          </div>

          {/* Live Waveform */}
          <Waveform
            analyserRef={analyserRef}
            live={isRecording && !isPaused && !dimmed && isVisible}
          />

          {isRecording && micProblem && (
            <p
              role="status"
              className="mb-5 inline-flex items-center gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 px-3.5 py-2 text-xs font-medium text-amber-900 dark:text-amber-100"
            >
              <MicOff className="w-4 h-4 shrink-0" />
              Your phone took the microphone. Lamp picks it back up by itself as soon as the phone lets go.
            </p>
          )}

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            {!isRecording ? (
              <>
                <button
                  onClick={() => setChecklistOpen(true)}
                  className="relative px-6 py-3.5 rounded-2xl bg-[#9A6B24] hover:bg-[#7B531A] text-white font-semibold text-sm shadow-md inline-flex items-center gap-2.5 transition"
                >
                  <Mic className="w-5 h-5" />
                  {audioBlob ? "Record New Clip" : "Start Live Recording"}
                </button>

                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-5 py-3.5 rounded-2xl border border-[#DFD5C5] dark:border-[#36302A] hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520] text-sm font-medium inline-flex items-center gap-2 transition"
                >
                  <Upload className="w-4 h-4" />
                  Upload Audio (up to 48MB)
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleUploadAudio}
                  className="hidden"
                />
              </>
            ) : (
              <>
                <button
                  onClick={togglePause}
                  className="px-5 py-3 rounded-2xl border border-[#DFD5C5] dark:border-[#36302A] hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520] text-sm font-medium inline-flex items-center gap-2 transition"
                >
                  {isPaused ? (
                    <>
                      <Play className="w-4 h-4" />
                      Resume
                    </>
                  ) : (
                    <>
                      <Pause className="w-4 h-4" />
                      Pause
                    </>
                  )}
                </button>

                <button
                  onClick={stopRecording}
                  className="px-6 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm shadow-md inline-flex items-center gap-2 transition"
                >
                  <Square className="w-4 h-4 fill-current" />
                  Finish Recording
                </button>

                <button
                  onClick={() => setDimmed(true)}
                  className="px-5 py-3 rounded-2xl border border-[#DFD5C5] dark:border-[#36302A] hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520] text-sm font-medium inline-flex items-center gap-2 transition"
                >
                  <Moon className="w-4 h-4" />
                  Dim Screen
                </button>

                <button
                  onClick={() => setConfirmCancel(true)}
                  className="basis-full sm:basis-auto px-4 py-2.5 rounded-2xl text-sm font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center gap-2 transition"
                >
                  <Trash2 className="w-4 h-4" />
                  Cancel Recording
                </button>
              </>
            )}
          </div>

          {/* Live Captions Preview Strip */}
          {(liveTranscript || interimCaption) && (
            <div className="mt-6 w-full text-left rounded-2xl bg-[#FAF7F2] dark:bg-[#141210] border border-[#E6DCCB] dark:border-[#2F2A24] p-4">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-medium text-[#9A6B24] dark:text-[#DFB164] inline-flex items-center gap-1.5">
                  <Captions className="w-3.5 h-3.5" />
                  Live transcript
                </span>
                {!isRecording && (
                  <button
                    type="button"
                    onClick={() => setLiveTranscript("")}
                    className="text-[11px] text-[#8C8278] hover:text-rose-600"
                  >
                    Clear
                  </button>
                )}
              </div>
              <p className="text-xs leading-relaxed text-[#3F3A35] dark:text-[#CFC5B9] max-h-32 overflow-y-auto">
                {liveTranscript}
                {interimCaption && (
                  <span className="italic text-[#8C8278]"> {interimCaption}</span>
                )}
              </p>
            </div>
          )}

          {/* Audio Playback Preview */}
          {audioUrl && !isRecording && (
            <div className="mt-5 w-full max-w-lg rounded-2xl bg-[#FAF7F2] dark:bg-[#141210] border border-[#E6DCCB] dark:border-[#2F2A24] p-3.5 flex flex-col sm:flex-row items-center gap-3">
              <div className="flex-1 w-full text-left">
                <p className="text-xs font-medium text-[#574F47] dark:text-[#C9BFB3] truncate mb-1.5">
                  {audioFileName}
                </p>
                <audio controls src={audioUrl} className="w-full h-8" />
              </div>
              <div className="flex w-full sm:w-auto gap-2">
                <a
                  href={audioUrl}
                  download={`sermon-${new Date().toISOString().slice(0, 10)}.${audioExtension(
                    audioBlob?.type || "audio/webm"
                  )}`}
                  className="flex-1 sm:flex-none h-10 px-3.5 rounded-xl border border-[#DFD5C5] dark:border-[#36302A] text-xs font-semibold text-[#7B531A] dark:text-[#DFB164] hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520] inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Download className="w-4 h-4" />
                  Download
                </a>
                <button
                  onClick={clearAudio}
                  className="flex-1 sm:flex-none h-10 px-3.5 rounded-xl border border-rose-200 dark:border-rose-900 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Metadata + Live Notes Scratchpad */}
      <div className="rounded-3xl bg-[#FDFCFA] dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#2F2A24] p-6 space-y-4 shadow-sm">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="text-xs font-medium text-[#6B635B] dark:text-[#A39A90] block mb-1">
              Sermon Title (optional)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Walking in Peace"
              className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#141210] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#B88435]/40"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-[#6B635B] dark:text-[#A39A90] block mb-1">
              Pastor / Speaker
            </label>
            <input
              type="text"
              value={speaker}
              onChange={(e) => setSpeaker(e.target.value)}
              placeholder="e.g. Pastor David"
              className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#141210] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#B88435]/40"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-[#6B635B] dark:text-[#A39A90] block mb-1">
              Church / Group
            </label>
            <input
              type="text"
              value={church}
              onChange={(e) => setChurch(e.target.value)}
              placeholder="e.g. Grace Community"
              className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#141210] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#B88435]/40"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-[#6B635B] dark:text-[#A39A90] flex items-center gap-1 mb-1">
              <FolderOpen className="w-3 h-3 text-[#9A6B24]" />
              Series / Folder
            </label>
            <input
              type="text"
              list="vessel-series-suggestions"
              value={series}
              onChange={(e) => setSeries(e.target.value)}
              placeholder="e.g. Book of Romans"
              className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#141210] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#B88435]/40"
            />
            {existingSeries.length > 0 && (
              <datalist id="vessel-series-suggestions">
                {existingSeries.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            )}
          </div>
        </div>

        <div>
          <p className="text-xs font-medium text-[#6B635B] dark:text-[#A39A90] mb-1.5">
            Your Notes
          </p>
          <SermonNotesEditor
            ref={notesEditorRef}
            timestampLabel={formatDuration(seconds) || "0:00"}
            placeholder="Jot down verses, quotes that stood out, or rough points as you listen. Lamp blends your notes with the sermon audio into a study guide."
            onChange={({ html, plainText }) => {
              rawNotesHtmlRef.current = html;
              setRawNotesHtml(html);
              setRawNotes(plainText);
            }}
          />
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <p className="text-xs text-[#6B635B] dark:text-[#A39A90]">
            Audio uploads directly via Gemini Files API for full-length sermons.
          </p>
          <button
            onClick={handleGenerate}
            disabled={
              processing ||
              (!audioBlob && !rawNotes.trim() && !liveTranscript.trim())
            }
            className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-[#1C1917] hover:bg-[#322C27] dark:bg-[#DFB164] dark:hover:bg-[#CCA052] text-white dark:text-[#141210] font-semibold text-sm shadow-sm inline-flex items-center justify-center gap-2 transition disabled:opacity-45"
          >
            {processing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Making Study Notes…
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Make Study Notes
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
