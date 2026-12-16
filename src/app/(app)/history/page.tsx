"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, History, Trash2 } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { deleteConversation, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export default function HistoryPage() {
  const { conversations } = useStore();
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <ProfileGate>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Learning History</h1>
          <p className="mt-1 text-sm text-muted">Every conversation, correction and explanation — saved locally and in Supabase when connected.</p>
        </div>

        {conversations.length === 0 ? (
          <div className="card grid place-items-center p-12 text-center">
            <div>
              <History size={34} className="mx-auto text-muted" />
              <p className="mt-4 font-semibold">No history yet</p>
              <p className="mt-1 text-sm text-muted">Start a voice session and it will appear here automatically.</p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {conversations.map((conversation) => {
              const open = expanded === conversation.id;
              return (
                <article key={conversation.id} className="card overflow-hidden">
                  <button
                    className="flex w-full items-center gap-4 p-5 text-left"
                    onClick={() => setExpanded(open ? null : conversation.id)}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold capitalize">{conversation.title}</p>
                      <p className="mt-1 text-xs text-muted">
                        {new Date(conversation.startedAt).toLocaleString()} · {conversation.messageCount} messages ·{" "}
                        {conversation.mistakes} corrections · {conversation.level}
                      </p>
                    </div>
                    <span className="chip hidden sm:inline-flex">{conversation.scenario}</span>
                    {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </button>
                  {open && (
                    <div className="border-t border-border bg-surface2/40 p-5">
                      <div className="space-y-3">
                        {conversation.messages.map((message) => (
                          <div
                            key={message.id}
                            className={cn(
                              "rounded-xl border p-3 text-sm",
                              message.role === "user"
                                ? "border-brand/20 bg-brand/10"
                                : "border-cyanx/20 bg-cyanx/10",
                            )}
                          >
                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                              {message.role} · {new Date(message.timestamp).toLocaleTimeString()}
                            </p>
                            <p className="mt-1 leading-relaxed">{message.text}</p>
                            {message.corrections?.map((correction, index) => (
                              <div key={index} className="mt-2 rounded-lg bg-surface p-2 text-xs">
                                <span className="text-muted line-through">{correction.original}</span>
                                {" → "}
                                <span className="font-semibold text-success">{correction.corrected}</span>
                                <p className="mt-1 text-muted">{correction.explanationEn}</p>
                                <p className="text-muted" dir="rtl">{correction.explanationAr}</p>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                      <button
                        className="btn btn-danger mt-4"
                        onClick={() => {
                          deleteConversation(conversation.id);
                          setExpanded(null);
                        }}
                      >
                        <Trash2 size={15} /> Delete conversation
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </ProfileGate>
  );
}
