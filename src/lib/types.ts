export type CEFRLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export type CorrectionMode = "gentle" | "normal" | "intensive";
export type Role = "user" | "assistant" | "system";

export interface LearnerProfile {
  displayName: string;
  level: CEFRLevel;
  correctionMode: CorrectionMode;
  nativeLanguage: "ar" | "en" | "other";
  dailyGoalMinutes: number;
  goals: string[];
  voice: string;
  speakingRate: number;
  scenarios: string[];
  onboarded: boolean;
  updatedAt?: string;
}

export interface Correction {
  original: string;
  corrected: string;
  explanationEn: string;
  explanationAr: string;
  category: "grammar" | "vocabulary" | "pronunciation" | "style";
}

export interface TranscriptMessage {
  id: string;
  role: Role;
  text: string;
  translationAr?: string;
  corrections?: Correction[];
  timestamp: number;
  scenario?: string;
  audioDurationMs?: number;
}

export interface VocabularyItem {
  id: string;
  word: string;
  arabic: string;
  pronunciation: string;
  definition: string;
  example: string;
  synonyms: string[];
  usage: string;
  level: CEFRLevel;
  createdAt: number;
  // SM-2 style spaced repetition fields
  ease: number;
  intervalDays: number;
  repetitions: number;
  dueAt: number;
  lastReviewAt?: number;
}

export interface ConversationSummary {
  id: string;
  startedAt: number;
  endedAt?: number;
  scenario: string;
  level: CEFRLevel;
  messageCount: number;
  durationSeconds: number;
  mistakes: number;
  newWords: number;
  title: string;
}

export interface Conversation extends ConversationSummary {
  messages: TranscriptMessage[];
}

export interface ProgressSnapshot {
  date: string;
  practiceMinutes: number;
  wordsLearned: number;
  mistakesCorrected: number;
  messagesSpoken: number;
  pronunciationScore: number;
}

export interface UsageRecord {
  date: string;
  voiceSessions: number;
  textRequests: number;
  audioMinutes: number;
  estimatedCostUsd: number;
}

export const DEFAULT_PROFILE: LearnerProfile = {
  displayName: "Learner",
  level: "A2",
  correctionMode: "normal",
  nativeLanguage: "ar",
  dailyGoalMinutes: 30,
  goals: ["Speak fluently", "Understand native speakers", "Improve pronunciation"],
  voice: "marin",
  speakingRate: 1,
  scenarios: ["everyday", "business", "interview"],
  onboarded: false,
};

export const CEFR_LEVELS: CEFRLevel[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

export const SCENARIOS = [
  { id: "everyday", label: "Everyday conversation", labelAr: "محادثة يومية" },
  { id: "business", label: "Business meeting", labelAr: "اجتماع عمل" },
  { id: "interview", label: "Job interview", labelAr: "مقابلة عمل" },
  { id: "presentation", label: "Presentation", labelAr: "عرض تقديمي" },
  { id: "travel", label: "Travel", labelAr: "سفر" },
  { id: "social", label: "Social conversation", labelAr: "محادثة اجتماعية" },
  { id: "customer-service", label: "Customer service", labelAr: "خدمة العملاء" },
  { id: "it", label: "IT & technology", labelAr: "تكنولوجيا المعلومات" },
  { id: "networking", label: "Networking & cybersecurity", labelAr: "الشبكات والأمن السيبراني" },
  { id: "engineering", label: "Servers, storage & broadcast", labelAr: "الخوادم والتخزين والبث" },
] as const;
