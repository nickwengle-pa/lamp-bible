"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
  Sun,
  Moon,
  Download,
  Sparkles,
  User,
  Users,
  LogOut,
  BookOpen,
  Trash2,
  PlayCircle,
  Smartphone,
} from "lucide-react";
import { AppSettings, StudyNote, UserProfile } from "@/lib/types";
import { BIBLE_TRANSLATIONS } from "@/lib/bible-books";
import { aiHeaders } from "@/lib/client-api";
import { detectInstallPlatform, isStandalone } from "@/lib/install-prompt";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  notes: StudyNote[];
  user?: UserProfile | null;
  members?: UserProfile[];
  inviteCode?: string;
  theologyNotes?: string;
  googleAuthEnabled?: boolean;
  onProfileUpdated?: (
    user: UserProfile,
    nextInviteCode?: string,
    nextTheologyNotes?: string
  ) => void;
  onMembersChanged?: (members: UserProfile[]) => void;
  onOpenGuide?: () => void;
  /** Reopens the Add to Home Screen sheet (shown on phones not yet running Lamp from the Home Screen). */
  onOpenInstall?: () => void;
  onSignOut?: () => void;
  serverConfig?: {
    hasServerGeminiKey: boolean;
    hasServerEsvKey: boolean;
    hasServerApiBibleKey?: boolean;
  };
}

const FALLBACK_GEMINI_MODELS = [
  { id: "gemini-flash-lite-latest", label: "Gemini Flash-Lite, latest (Recommended)" },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite" },
  { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash" },
];

export default function SettingsModal({
  open,
  onClose,
  settings,
  onUpdateSettings,
  notes,
  user,
  members = [],
  inviteCode = "",
  theologyNotes = "",
  googleAuthEnabled = false,
  onProfileUpdated,
  onMembersChanged,
  onOpenGuide,
  onOpenInstall,
  onSignOut,
  serverConfig,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [canInstall, setCanInstall] = useState(false);
  useEffect(() => {
    if (open) setCanInstall(!isStandalone() && detectInstallPlatform() !== "other");
  }, [open]);
  const [accountBusy, setAccountBusy] = useState<"signout-all" | "delete" | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [models, setModels] = useState(FALLBACK_GEMINI_MODELS);
  const [loadingModels, setLoadingModels] = useState(false);
  // App-wide AI model (Owner only, stored on the server). "" = server default.
  const [appModel, setAppModel] = useState("");
  const [appModelDraft, setAppModelDraft] = useState("");
  const [serverDefaultModel, setServerDefaultModel] = useState("");
  const [savingModel, setSavingModel] = useState(false);
  const [modelMsg, setModelMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Profile & Admin Invite / Theology state
  const [profileName, setProfileName] = useState(user?.displayName || "");
  const [profileChurch, setProfileChurch] = useState(user?.church || "");
  const [inviteDraft, setInviteDraft] = useState(inviteCode || "");
  const [theologyDraft, setTheologyDraft] = useState(theologyNotes || "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [savingTheology, setSavingTheology] = useState(false);
  const [theologyMsg, setTheologyMsg] = useState<string | null>(null);
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null);

  const fetchAvailableModels = React.useCallback(async (cfg: AppSettings) => {
    setLoadingModels(true);
    try {
      const res = await fetch("/api/ai/models", {
        headers: aiHeaders(cfg),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          models?: { id: string; label: string }[];
          appModel?: string;
          serverDefault?: string;
        };
        if (Array.isArray(data.models) && data.models.length > 0) {
          setModels(data.models);
        }
        if (typeof data.appModel === "string") {
          setAppModel(data.appModel);
          setAppModelDraft(data.appModel);
        }
        if (data.serverDefault) setServerDefaultModel(data.serverDefault);
      }
    } catch {
      // Keep fallback
    } finally {
      setLoadingModels(false);
    }
  }, []);

  React.useEffect(() => {
    setDraft(settings);
    setTestResult(null);
    setProfileName(user?.displayName || "");
    setProfileChurch(user?.church || "");
    setInviteDraft(inviteCode || "");
    setTheologyDraft(theologyNotes || "");
    setProfileMsg(null);
    setTheologyMsg(null);
    setModelMsg(null);
    if (open && user?.role === "admin") {
      fetchAvailableModels(settings);
    }
  }, [settings, open, user?.id, inviteCode, theologyNotes, fetchAvailableModels]);

  const handleRemoveMember = async (member: UserProfile) => {
    if (!user || user.role !== "admin") return;
    if (
      !window.confirm(
        `Remove ${member.displayName} (${member.email})? They will no longer be able to sign in.`
      )
    ) {
      return;
    }
    setRemovingMemberId(member.id);
    setProfileMsg(null);
    try {
      const res = await fetch(
        `/api/auth/me?memberId=${encodeURIComponent(member.id)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        members?: UserProfile[];
        error?: string;
      };
      if (res.ok && data.members) {
        onMembersChanged?.(data.members);
        setProfileMsg(`Removed ${member.displayName}.`);
      } else {
        setProfileMsg(data.error || "Could not remove member.");
      }
    } finally {
      setRemovingMemberId(null);
    }
  };

  const handleSaveAppModel = async () => {
    if (!user || user.role !== "admin") return;
    setSavingModel(true);
    setModelMsg(null);
    try {
      const res = await fetch("/api/ai/models", {
        method: "PUT",
        headers: aiHeaders(draft),
        body: JSON.stringify({ model: appModelDraft }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        appModel?: string;
        serverDefault?: string;
        error?: string;
      };
      if (res.ok && typeof data.appModel === "string") {
        setAppModel(data.appModel);
        setAppModelDraft(data.appModel);
        if (data.serverDefault) setServerDefaultModel(data.serverDefault);
        setModelMsg({
          ok: true,
          text: `Everyone now uses ${data.appModel || data.serverDefault || "the server default"}.`,
        });
      } else {
        setModelMsg({ ok: false, text: data.error || "Could not save the model." });
      }
    } catch {
      setModelMsg({ ok: false, text: "Network error while saving the model." });
    } finally {
      setSavingModel(false);
    }
  };

  const handleSaveTheology = async () => {
    if (!user || user.role !== "admin") return;
    setSavingTheology(true);
    setTheologyMsg(null);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theologyNotes: theologyDraft }),
      });
      const data = (await res.json()) as {
        user?: UserProfile;
        theologyNotes?: string;
        error?: string;
      };
      if (res.ok && data.user) {
        onProfileUpdated?.(data.user, undefined, data.theologyNotes ?? theologyDraft);
        setTheologyMsg("Statement of faith saved");
      } else {
        setTheologyMsg(data.error || "Could not save theology settings.");
      }
    } finally {
      setSavingTheology(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!user) return;
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: profileName,
          church: profileChurch,
          ...(user.role === "admin" ? { inviteCode: inviteDraft } : {}),
        }),
      });
      const data = (await res.json()) as {
        user?: UserProfile;
        inviteCode?: string;
        error?: string;
      };
      if (res.ok && data.user) {
        onProfileUpdated?.(data.user, data.inviteCode);
        setProfileMsg("Profile saved");
      } else {
        setProfileMsg(data.error || "Could not update profile.");
      }
    } finally {
      setSavingProfile(false);
    }
  };

  if (!open) return null;

  const isAdmin = user?.role === "admin";

  const handleSave = () => {
    onUpdateSettings(draft);
    onClose();
  };

  const handleTestKey = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/ai/test-key", {
        method: "POST",
        headers: aiHeaders(draft),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        model?: string;
        error?: string;
      };
      if (res.ok && data.ok) {
        setTestResult({
          ok: true,
          message: `Connected cleanly to ${data.model || "Gemini"}!`,
        });
        fetchAvailableModels(draft);
      } else {
        setTestResult({
          ok: false,
          message: data.error || "Could not verify key.",
        });
      }
    } catch {
      setTestResult({
        ok: false,
        message: "Network error while checking Gemini key.",
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSignOutEverywhere = async () => {
    setAccountBusy("signout-all");
    setAccountError(null);
    try {
      const res = await fetch("/api/auth/logout?all=1", { method: "POST" });
      if (!res.ok) throw new Error();
      onSignOut?.();
    } catch {
      setAccountError("Couldn't sign out of other devices. Please try again.");
    } finally {
      setAccountBusy(null);
    }
  };

  const handleDeleteAccount = async () => {
    setAccountBusy("delete");
    setAccountError(null);
    try {
      const res = await fetch("/api/auth/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmEmail: deleteConfirm.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Couldn't delete your account.");
      onSignOut?.();
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : "Couldn't delete your account.");
    } finally {
      setAccountBusy(null);
    }
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(notes, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lamp-library-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[#FDFCFA] dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#2F2A24] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6DCCB] dark:border-[#2F2A24]">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-[#F7EAD0] dark:bg-[#3A2D1B] flex items-center justify-center text-[#9A6B24] dark:text-[#DFB164]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif text-xl font-semibold">Lamp Settings</h2>
              <p className="text-xs text-[#6B635B] dark:text-[#A39A90]">
                {isAdmin
                  ? "Owner preferences, members & API settings"
                  : "Manage your profile, Bible translation & reading theme"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-[#6B635B] hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520] transition"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* User Profile & Admin Members */}
          {user && (
            <div className="rounded-2xl bg-[#FAF7F2] dark:bg-[#141210] border border-[#E6DCCB] dark:border-[#2F2A24] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="h-9 w-9 rounded-full text-white font-semibold text-sm flex items-center justify-center shrink-0"
                    style={{ backgroundColor: user.avatarColor || "#9A6B24" }}
                  >
                    {user.displayName.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate flex items-center gap-1.5">
                      {user.displayName}
                      {user.role === "admin" && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#F7EAD0] dark:bg-[#3A2D1B] text-[#7B531A] dark:text-[#DFB164] text-[10px] font-semibold">
                          Owner
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-[#6B635B] dark:text-[#A39A90] truncate">
                      {user.email}
                    </p>
                  </div>
                </div>
                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="px-3 py-1.5 rounded-xl border border-[#DFD5C5] dark:border-[#36302A] hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-medium text-rose-700 dark:text-rose-400 inline-flex items-center gap-1.5 transition"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                )}
              </div>

              <div className="grid sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="Display name"
                  className="rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#1D1A17] px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#B88435]/40"
                />
                <input
                  type="text"
                  value={profileChurch}
                  onChange={(e) => setProfileChurch(e.target.value)}
                  placeholder="Church / Small Group"
                  className="rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#1D1A17] px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#B88435]/40"
                />
              </div>

              {user.role === "admin" && (
                <div className="pt-2.5 border-t border-[#E6DCCB] dark:border-[#2A2520] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <label className="text-xs font-semibold flex items-center gap-1.5 text-[#574F47] dark:text-[#CFC5B9]">
                      <Users className="w-3.5 h-3.5 text-[#9A6B24]" />
                      Registered Members ({members.length})
                    </label>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        googleAuthEnabled
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-stone-200/80 text-stone-700 dark:bg-stone-800 dark:text-stone-300"
                      }`}
                    >
                      {googleAuthEnabled
                        ? "Google Sign-In Active"
                        : "Google Sign-In Ready (Add OAuth keys)"}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={inviteDraft}
                    onChange={(e) => setInviteDraft(e.target.value)}
                    placeholder="Optional Invite Code (leave blank for open sign-up)"
                    className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#1D1A17] px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#B88435]/40"
                  />
                  {members.length > 0 && (
                    <div className="max-h-40 overflow-y-auto space-y-1.5 pt-1">
                      {members.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white dark:bg-[#1D1A17] border border-[#E6DCCB] dark:border-[#2F2A24]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className="h-7 w-7 rounded-full text-white text-[11px] font-semibold flex items-center justify-center shrink-0"
                              style={{ backgroundColor: m.avatarColor || "#9A6B24" }}
                            >
                              {m.displayName.slice(0, 1).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold truncate text-[#1C1917] dark:text-[#EAE3D8] flex items-center gap-1.5">
                                <span className="truncate">{m.displayName}</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[11px] font-medium ${
                                    m.role === "admin"
                                      ? "bg-[#F7EAD0] text-[#7B531A] dark:bg-[#3A2D1B] dark:text-[#DFB164]"
                                      : "bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300"
                                  }`}
                                >
                                  {m.role === "admin" ? "Owner" : "Member"}
                                </span>
                              </p>
                              <p className="text-[11px] text-[#6B635B] dark:text-[#A39A90] truncate">
                                {m.email}
                                {m.church ? ` · ${m.church}` : ""}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] text-[#8C8278]">
                              {new Date(m.createdAt).toLocaleDateString()}
                            </span>
                            {m.role !== "admin" && m.id !== user.id && (
                              <button
                                type="button"
                                disabled={removingMemberId === m.id}
                                onClick={() => handleRemoveMember(m)}
                                title={`Remove ${m.displayName}`}
                                className="p-1 rounded-lg text-[#8C8278] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition disabled:opacity-40"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-xs text-emerald-700 dark:text-emerald-400">
                  {profileMsg || ""}
                </span>
                <button
                  type="button"
                  onClick={handleSaveProfile}
                  disabled={savingProfile}
                  className="px-3 py-1.5 rounded-xl bg-[#9A6B24] hover:bg-[#7B531A] text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5 transition"
                >
                  <User className="w-3.5 h-3.5" />
                  {savingProfile ? "Saving..." : "Save Profile"}
                </button>
              </div>
            </div>
          )}

          {/* Owner-Only API & Model Configuration */}
          {isAdmin && (
            <>
              {/* API Key */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-[#9A6B24] dark:text-[#DFB164]" />
                    Google Gemini API Key
                    {serverConfig?.hasServerGeminiKey && (
                      <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Set on Cloudflare
                      </span>
                    )}
                  </label>
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#9A6B24] dark:text-[#DFB164] hover:underline inline-flex items-center gap-1"
                  >
                    AI Studio
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={draft.geminiApiKey}
                    onChange={(e) =>
                      setDraft({ ...draft, geminiApiKey: e.target.value })
                    }
                    placeholder="Optional local override (Cloudflare secret active)"
                    className="flex-1 rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#141210] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B88435]/50"
                  />
                  <button
                    type="button"
                    onClick={handleTestKey}
                    disabled={testing}
                    className="px-3.5 py-2.5 rounded-xl border border-[#DFD5C5] dark:border-[#36302A] text-sm font-medium hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520] transition inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {testing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      "Test"
                    )}
                  </button>
                </div>
                {testResult && (
                  <div
                    className={`flex items-center gap-2 text-xs px-3 py-2 rounded-lg ${
                      testResult.ok
                        ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                        : "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                    }`}
                  >
                    {testResult.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{testResult.message}</span>
                  </div>
                )}
              </div>

              {/* App-Wide AI Model (stored on the server, applies to every member) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium block">AI Model for Everyone</label>
                  <button
                    type="button"
                    onClick={() => fetchAvailableModels(draft)}
                    disabled={loadingModels}
                    className="text-xs text-[#9A6B24] dark:text-[#DFB164] hover:underline disabled:opacity-50"
                  >
                    {loadingModels ? "Loading Models..." : "Refresh Models"}
                  </button>
                </div>
                <div className="flex gap-2">
                  <select
                    value={appModelDraft}
                    onChange={(e) => {
                      setAppModelDraft(e.target.value);
                      setModelMsg(null);
                    }}
                    className="flex-1 min-w-0 rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#141210] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B88435]/50"
                  >
                    <option value="">
                      Server Default{serverDefaultModel ? ` (${serverDefaultModel})` : ""}
                    </option>
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                    {appModelDraft &&
                      !models.some((m) => m.id === appModelDraft) && (
                        <option value={appModelDraft}>{appModelDraft}</option>
                      )}
                  </select>
                  <button
                    type="button"
                    onClick={handleSaveAppModel}
                    disabled={savingModel || appModelDraft === appModel}
                    className="px-3.5 py-2.5 rounded-xl bg-[#1C1917] hover:bg-[#322C27] dark:bg-[#DFB164] dark:text-[#141210] text-white text-sm font-semibold disabled:opacity-50 transition"
                  >
                    {savingModel ? "Saving..." : "Apply"}
                  </button>
                </div>
                {modelMsg ? (
                  <p
                    className={`text-xs ${
                      modelMsg.ok
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-red-700 dark:text-red-300"
                    }`}
                  >
                    {modelMsg.text}
                  </p>
                ) : (
                  <p className="text-xs text-[#6B635B] dark:text-[#A39A90] leading-relaxed">
                    Changes the model for every member right away, no redeploy. Flash-Lite gets the most free requests a day; Pro models have much lower free limits.
                  </p>
                )}
              </div>

              {/* ESV Bible API Token */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-[#9A6B24] dark:text-[#DFB164]" />
                    ESV Bible API Token
                    {serverConfig?.hasServerEsvKey && (
                      <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Set on Cloudflare
                      </span>
                    )}
                  </label>
                  <a
                    href="https://api.esv.org/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#9A6B24] dark:text-[#DFB164] hover:underline inline-flex items-center gap-1"
                  >
                    api.esv.org
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <input
                  type="password"
                  value={draft.esvApiKey || ""}
                  onChange={(e) =>
                    setDraft({ ...draft, esvApiKey: e.target.value })
                  }
                  placeholder="Optional local override (Cloudflare secret active)"
                  className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#141210] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B88435]/50"
                />
              </div>

              {/* Owner-Only Theology & Church Statement of Faith */}
              <div className="rounded-2xl bg-[#FAF7F2] dark:bg-[#141210] border border-[#E6DCCB] dark:border-[#2F2A24] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <label className="text-sm font-semibold flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-[#9A6B24] dark:text-[#DFB164]" />
                    AI Theology &amp; Church Statement of Faith
                  </label>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F7EAD0] text-[#7B531A] dark:bg-[#3A2D1B] dark:text-[#DFB164]">
                    Owner Only
                  </span>
                </div>
                <p className="text-xs text-[#6B635B] dark:text-[#A39A90] leading-relaxed">
                  <strong>Active Baseline:</strong> Assemblies of God / Classical Pentecostal · Wesleyan-Arminian (Non-Calvinist) · Historical-Grammatical Hermeneutics · Verified Strong&apos;s Grounding.
                </p>
                <textarea
                  rows={4}
                  maxLength={4000}
                  value={theologyDraft}
                  onChange={(e) => setTheologyDraft(e.target.value)}
                  placeholder="Optional: Paste your church's Statement of Faith, distinctives, or extra study guardrails here. Applied automatically across all AI verse studies, chats, and sermon notes (hidden from regular members)."
                  className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#1D1A17] px-3 py-2 text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#B88435]/40"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-emerald-700 dark:text-emerald-400">
                    {theologyMsg || ""}
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveTheology}
                    disabled={savingTheology}
                    className="px-3 py-1.5 rounded-xl bg-[#1C1917] hover:bg-[#322C27] dark:bg-[#DFB164] dark:text-[#141210] text-white text-xs font-semibold disabled:opacity-50 transition"
                  >
                    {savingTheology ? "Saving..." : "Save Doctrinal Notes"}
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Bible Translation */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium block">
              Default Bible Translation
            </label>
            <select
              value={
                draft.defaultTranslation ||
                (serverConfig?.hasServerEsvKey || draft.esvApiKey?.trim()
                  ? "esv"
                  : "bsb")
              }
              onChange={(e) =>
                setDraft({ ...draft, defaultTranslation: e.target.value })
              }
              className="w-full rounded-xl border border-[#DFD5C5] dark:border-[#36302A] bg-white dark:bg-[#141210] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B88435]/50"
            >
              {BIBLE_TRANSLATIONS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          {/* Theme */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium block">Reading Theme</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDraft({ ...draft, theme: "light" })}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm font-medium transition ${
                  draft.theme === "light"
                    ? "border-[#9A6B24] bg-[#F7EAD0]/60 text-[#7B531A] dark:bg-[#3A2D1B] dark:text-[#DFB164]"
                    : "border-[#DFD5C5] dark:border-[#36302A] hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520]"
                }`}
              >
                <Sun className="w-4 h-4" />
                Parchment Light
              </button>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, theme: "dark" })}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm font-medium transition ${
                  draft.theme === "dark"
                    ? "border-[#9A6B24] bg-[#F7EAD0]/60 text-[#7B531A] dark:bg-[#3A2D1B] dark:text-[#DFB164]"
                    : "border-[#DFD5C5] dark:border-[#36302A] hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520]"
                }`}
              >
                <Moon className="w-4 h-4" />
                Candlelight Dark
              </button>
            </div>
          </div>

          {/* Beginner's Guide & Feature Walkthrough (Available to All Users) */}
          {onOpenGuide && (
            <div className="rounded-2xl bg-[#FAF4E8]/85 dark:bg-[#251E15] border border-[#E5CCA0] dark:border-[#4A3A22] p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#1C1917] dark:text-[#F5F0E8] flex items-center gap-1.5">
                  <PlayCircle className="w-4 h-4 text-[#9A6B24] dark:text-[#DFB164]" />
                  Lamp Beginner&apos;s Guide
                </p>
                <p className="text-xs text-[#6B635B] dark:text-[#BDB4AA] mt-0.5">
                  Interactive 7-screen walkthrough of every feature &amp; examples
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGuide();
                }}
                className="px-3.5 py-2 rounded-xl bg-[#9A6B24] hover:bg-[#7B531A] text-white text-xs font-semibold shrink-0 inline-flex items-center gap-1.5 transition"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                Watch Guide
              </button>
            </div>
          )}

          {/* Add to Home Screen (phones and tablets not already running from the Home Screen) */}
          {onOpenInstall && canInstall && (
            <div className="rounded-2xl bg-[#FAF7F2] dark:bg-[#171411] border border-[#E6DCCB] dark:border-[#2F2A24] p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#1C1917] dark:text-[#F5F0E8] flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-[#9A6B24] dark:text-[#DFB164]" />
                  Add Lamp to Your Home Screen
                </p>
                <p className="text-xs text-[#6B635B] dark:text-[#BDB4AA] mt-0.5">
                  Open your Bible with one tap, full screen
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenInstall();
                }}
                className="px-3.5 py-2 rounded-xl bg-[#1C1917] hover:bg-[#2E2924] text-[#FAF7F2] dark:bg-[#DFB164] dark:hover:bg-[#E8C27F] dark:text-[#141210] text-xs font-semibold shrink-0 transition"
              >
                Show Me How
              </button>
            </div>
          )}

          {/* Backup */}
          <div className="pt-2 border-t border-[#E6DCCB] dark:border-[#2F2A24] flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Backup Study Library</p>
              <p className="text-xs text-[#6B635B] dark:text-[#A39A90]">
                Export all {notes.length} notes as portable JSON
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportBackup}
              className="px-3.5 py-2 rounded-xl border border-[#DFD5C5] dark:border-[#36302A] text-xs font-medium hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520] transition inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
          </div>

          {/* Account & privacy */}
          {user && (
            <div className="pt-4 border-t border-[#E6DCCB] dark:border-[#2F2A24] space-y-3">
              <div>
                <p className="text-sm font-medium">Account &amp; Privacy</p>
                <p className="text-xs text-[#6B635B] dark:text-[#A39A90]">
                  Your data belongs to you.{" "}
                  <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline">
                    Read the privacy policy
                  </a>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href="/api/auth/account"
                  download
                  className="px-3.5 py-2 rounded-xl border border-[#DFD5C5] dark:border-[#36302A] text-xs font-medium hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520] transition inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download all my data
                </a>
                <button
                  type="button"
                  onClick={handleSignOutEverywhere}
                  disabled={accountBusy !== null}
                  className="px-3.5 py-2 rounded-xl border border-[#DFD5C5] dark:border-[#36302A] text-xs font-medium hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520] transition inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {accountBusy === "signout-all" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LogOut className="w-3.5 h-3.5" />
                  )}
                  Sign out of all devices
                </button>
                {!isAdmin && !deleteOpen && (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteOpen(true);
                      setAccountError(null);
                    }}
                    className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete my account
                  </button>
                )}
              </div>
              {!isAdmin && deleteOpen && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/20 p-3 space-y-2">
                  <p className="text-xs text-rose-800 dark:text-rose-200">
                    This permanently deletes your account, notes, highlights and
                    reading-plan progress. It can&apos;t be undone. Download your data
                    first if you want a copy. Type <strong>{user.email}</strong> to
                    confirm.
                  </p>
                  <input
                    type="email"
                    value={deleteConfirm}
                    onChange={(e) => setDeleteConfirm(e.target.value)}
                    placeholder={user.email}
                    autoComplete="off"
                    aria-label="Type your email to confirm account deletion"
                    className="w-full rounded-xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-[#141210] px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-rose-400/40"
                  />
                  <div className="flex gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteOpen(false);
                        setDeleteConfirm("");
                      }}
                      className="px-3 py-1.5 rounded-xl text-xs font-medium hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteAccount}
                      disabled={
                        accountBusy !== null ||
                        deleteConfirm.trim().toLowerCase() !== user.email.toLowerCase()
                      }
                      className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
                    >
                      {accountBusy === "delete" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Delete forever
                    </button>
                  </div>
                </div>
              )}
              {isAdmin && (
                <p className="text-[11px] text-[#8C8278]">
                  The Owner account can&apos;t be deleted from here, because it holds the
                  app&apos;s members and settings.
                </p>
              )}
              {accountError && (
                <p className="text-xs text-rose-700 dark:text-rose-400">{accountError}</p>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-[#FAF7F2] dark:bg-[#171411] border-t border-[#E6DCCB] dark:border-[#2F2A24] flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium text-[#6B635B] hover:bg-[#F2ECE1] dark:hover:bg-[#2A2520] transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 rounded-xl text-sm font-semibold bg-[#9A6B24] hover:bg-[#7B531A] text-white shadow-sm transition"
          >
            Save Preferences
          </button>
        </div>
      </div>
    </div>
  );
}
