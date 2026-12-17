"use client";

import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { MAX_QUESTIONS, QUESTION_TYPES, type CustomQuestion, type QuestionType } from "@/lib/offlineTournaments/config";

function newId() {
  return Math.random().toString(36).slice(2, 10).padEnd(8, "0");
}

const NEEDS_OPTIONS: QuestionType[] = ["choice", "checkboxes"];

function OptionsEditor({ options, onChange }: { options: string[]; onChange: (next: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const clean = draft.trim();
    if (clean && !options.includes(clean)) onChange([...options, clean]);
    setDraft("");
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <span key={option} className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-3 py-1 text-sm font-bold text-brand">
            {option}
            <button type="button" aria-label={`Remove ${option}`} onClick={() => onChange(options.filter((item) => item !== option))} className="rounded-full p-0.5 hover:bg-brand/20">
              <X size={13} />
            </button>
          </span>
        ))}
        {options.length < 2 ? <span className="text-xs font-bold text-amber-700">Add at least 2 choices.</span> : null}
      </div>
      <div className="flex gap-2">
        <input
          className="input flex-1"
          value={draft}
          placeholder="Add a choice"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="btn-outline inline-flex items-center gap-1" onClick={add}>
          <Plus size={15} /> Add
        </button>
      </div>
    </div>
  );
}

/** The organisers' own questions: text, type, choices, required or not, order. */
export default function QuestionBuilder({ questions, onChange }: { questions: CustomQuestion[]; onChange: (next: CustomQuestion[]) => void }) {
  const update = (index: number, patch: Partial<CustomQuestion>) => onChange(questions.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  const move = (index: number, by: number) => {
    const next = [...questions];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item);
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {questions.map((question, index) => (
        <div key={question.id} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black uppercase tracking-wide text-slate-500">Question {index + 1}</span>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Move up" disabled={index === 0} onClick={() => move(index, -1)} className="rounded-lg p-1.5 text-slate-600 hover:bg-white disabled:opacity-30">
                <ArrowUp size={15} />
              </button>
              <button type="button" aria-label="Move down" disabled={index === questions.length - 1} onClick={() => move(index, 1)} className="rounded-lg p-1.5 text-slate-600 hover:bg-white disabled:opacity-30">
                <ArrowDown size={15} />
              </button>
              <button type="button" aria-label="Delete question" onClick={() => onChange(questions.filter((_, i) => i !== index))} className="rounded-lg p-1.5 text-rose-700 hover:bg-white">
                <Trash2 size={15} />
              </button>
            </div>
          </div>
          <input className="input" value={question.text} placeholder="Question, e.g. School name" maxLength={200} onChange={(e) => update(index, { text: e.target.value })} />
          <input className="input text-sm" value={question.help} placeholder="Help text (optional)" maxLength={200} onChange={(e) => update(index, { help: e.target.value })} />
          <div className="flex flex-wrap items-center gap-3">
            <select className="input w-auto" value={question.type} onChange={(e) => update(index, { type: e.target.value as QuestionType })}>
              {QUESTION_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-bold">
              {[true, false].map((required) => (
                <button
                  key={String(required)}
                  type="button"
                  aria-pressed={question.required === required}
                  onClick={() => update(index, { required })}
                  className={`rounded-md px-2.5 py-1 ${question.required === required ? "bg-brand text-white" : "text-slate-600 hover:bg-slate-100"}`}
                >
                  {required ? "Required" : "Optional"}
                </button>
              ))}
            </div>
          </div>
          {NEEDS_OPTIONS.includes(question.type) ? <OptionsEditor options={question.options} onChange={(options) => update(index, { options })} /> : null}
        </div>
      ))}
      {questions.length < MAX_QUESTIONS ? (
        <button
          type="button"
          onClick={() => onChange([...questions, { id: newId(), text: "", help: "", type: "text", options: [], required: false }])}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-brand/25 px-4 py-3 text-sm font-bold text-brand hover:bg-brand/5"
        >
          <Plus size={16} /> Add a question
        </button>
      ) : (
        <p className="text-xs text-slate-500">You can add up to {MAX_QUESTIONS} questions.</p>
      )}
    </div>
  );
}
