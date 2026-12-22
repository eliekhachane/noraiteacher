"use client";

import { useSyncExternalStore } from "react";
import {
  DEFAULT_PROFILE,
  type Conversation,
  type LearnerProfile,
  type ProgressSnapshot,
  type TranscriptMessage,
  type UsageRecord,
  type VocabularyItem,
} from "./types";
import { newVocabularyScheduling, scheduleReview } from "./srs";
import { todayKey, uid } from "./utils";

const STORAGE_KEY = "aiet:v1";

export interface AppState {
  profile: LearnerProfile;
  conversations: Conversation[];
  vocabulary: VocabularyItem[];
  progress: ProgressSnapshot[];
  usage: UsageRecord[];
}

const EMPTY_STATE: AppState = {
  profile: DEFAULT_PROFILE,
  conversations: [],
  vocabulary: [],
  progress: [],
  usage: [],
};

let state: AppState | null = null;
const listeners = new Set<() => void>();

function migrate(raw: Partial<AppState>): AppState {
  const safe = raw && typeof raw === "object" ? raw : {};
  return {
    profile: { ...DEFAULT_PROFILE, ...(safe.profile && typeof safe.profile === "object" ? safe.profile : {}) },
    conversations: Array.isArray(safe.conversations) ? safe.conversations : [],
    vocabulary: Array.isArray(safe.vocabulary) ? safe.vocabulary : [],
    progress: Array.isArray(safe.progress) ? safe.progress : [],
    usage: Array.isArray(safe.usage) ? safe.usage : [],
  };
}

if (typeof window !== "undefined") {
  // Keep multiple tabs in sync and recover gracefully from corrupted storage.
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    state = null;
    listeners.forEach((listener) => listener());
  });
}

function read(): AppState {
  if (state) return state;
  if (typeof window === "undefined") return EMPTY_STATE;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    state = stored ? migrate(JSON.parse(stored) as Partial<AppState>) : { ...EMPTY_STATE };
  } catch {
    state = { ...EMPTY_STATE };
  }
  return state;
}

function commit(next: AppState) {
  state = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage full or blocked - keep in-memory state.
    }
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useStore(): AppState {
  return useSyncExternalStore(subscribe, read, () => EMPTY_STATE);
}

export function getState(): AppState {
  return read();
}

// --- Profile ------------------------------------------------------------------
export function saveProfile(patch: Partial<LearnerProfile>) {
  const current = read();
  commit({ ...current, profile: { ...current.profile, ...patch, updatedAt: new Date().toISOString() } });
}

// --- Conversations ------------------------------------------------------------
export function startConversation(scenario: string): string {
  const current = read();
  const id = uid();
  const conversation: Conversation = {
    id,
    startedAt: Date.now(),
    scenario,
    level: current.profile.level,
    messageCount: 0,
    durationSeconds: 0,
    mistakes: 0,
    newWords: 0,
    title: scenario.replace(/-/g, " "),
    messages: [],
  };
  commit({ ...current, conversations: [conversation, ...current.conversations].slice(0, 200) });
  return id;
}

export function appendMessage(conversationId: string, message: TranscriptMessage) {
  const current = read();
  commit({
    ...current,
    conversations: current.conversations.map((conversation) =>
      conversation.id === conversationId
        ? {
            ...conversation,
            messages: [...conversation.messages, message].slice(-500),
            messageCount: conversation.messageCount + 1,
            mistakes:
              conversation.mistakes + (message.corrections?.length ?? 0),
            title:
              conversation.messageCount === 0 && message.role === "user"
                ? message.text.slice(0, 60)
                : conversation.title,
          }
        : conversation,
    ),
  });
}

export function updateMessage(conversationId: string, messageId: string, patch: Partial<TranscriptMessage>) {
  const current = read();
  commit({
    ...current,
    conversations: current.conversations.map((conversation) =>
      conversation.id === conversationId
        ? {
            ...conversation,
            messages: conversation.messages.map((message) =>
              message.id === messageId ? { ...message, ...patch } : message,
            ),
          }
        : conversation,
    ),
  });
}

export function endConversation(conversationId: string) {
  const current = read();
  commit({
    ...current,
    conversations: current.conversations.map((conversation) =>
      conversation.id === conversationId
        ? {
            ...conversation,
            endedAt: Date.now(),
            durationSeconds: Math.round(
              ((conversation.endedAt ?? Date.now()) - conversation.startedAt) / 1000,
            ),
          }
        : conversation,
    ),
  });
}

export function deleteConversation(conversationId: string) {
  const current = read();
  commit({
    ...current,
    conversations: current.conversations.filter((c) => c.id !== conversationId),
  });
}

// --- Vocabulary ---------------------------------------------------------------
export function addVocabulary(item: Omit<VocabularyItem, "id" | "createdAt" | "ease" | "intervalDays" | "repetitions" | "dueAt">) {
  const current = read();
  const normalized = item.word.trim().toLowerCase();
  if (current.vocabulary.some((v) => v.word.toLowerCase() === normalized)) return;
  const entry: VocabularyItem = {
    ...item,
    id: uid(),
    createdAt: Date.now(),
    ...newVocabularyScheduling(),
  };
  commit({ ...current, vocabulary: [entry, ...current.vocabulary] });
}

export function reviewVocabulary(id: string, quality: number) {
  const current = read();
  commit({
    ...current,
    vocabulary: current.vocabulary.map((item) =>
      item.id === id
        ? {
            ...item,
            ...scheduleReview(item, quality),
            lastReviewAt: Date.now(),
          }
        : item,
    ),
  });
}

export function deleteVocabulary(id: string) {
  const current = read();
  commit({ ...current, vocabulary: current.vocabulary.filter((v) => v.id !== id) });
}

// --- Progress & usage ---------------------------------------------------------
export function recordPractice(minutes: number, messages: number, mistakes: number, pronunciation = 0) {
  const current = read();
  const date = todayKey();
  const existing = current.progress.find((p) => p.date === date);
  const progress = existing
    ? current.progress.map((p) =>
        p.date === date
          ? {
              ...p,
              practiceMinutes: p.practiceMinutes + minutes,
              messagesSpoken: p.messagesSpoken + messages,
              mistakesCorrected: p.mistakesCorrected + mistakes,
              pronunciationScore: pronunciation
                ? Math.round((p.pronunciationScore + pronunciation) / 2)
                : p.pronunciationScore,
            }
          : p,
      )
    : [
        {
          date,
          practiceMinutes: minutes,
          wordsLearned: 0,
          mistakesCorrected: mistakes,
          messagesSpoken: messages,
          pronunciationScore: pronunciation,
        },
        ...current.progress,
      ];
  commit({ ...current, progress: progress.slice(0, 400) });
}

export function countWordsLearnedToday(): number {
  const start = new Date(todayKey()).getTime();
  return read().vocabulary.filter((v) => v.createdAt >= start).length;
}

export function recordVoiceSession() {
  const current = read();
  const date = todayKey();
  const usage = current.usage.find((u) => u.date === date);
  commit({
    ...current,
    usage: usage
      ? current.usage.map((u) => (u.date === date ? { ...u, voiceSessions: u.voiceSessions + 1 } : u))
      : [{ date, voiceSessions: 1, textRequests: 0, audioMinutes: 0, estimatedCostUsd: 0 }, ...current.usage].slice(0, 400),
  });
}

export function getTodayUsage(): UsageRecord {
  const date = todayKey();
  return read().usage.find((u) => u.date === date) ?? {
    date,
    voiceSessions: 0,
    textRequests: 0,
    audioMinutes: 0,
    estimatedCostUsd: 0,
  };
}

export function clearAll() {
  commit({ ...EMPTY_STATE });
}
