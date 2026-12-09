"use client";

import { useState } from "react";

/** A review's text, cut to six lines with "Read more" when it runs longer. */
export function ReviewText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 260;
  return (
    <>
      <p className={`mt-2 whitespace-pre-line text-sm leading-6 text-slate-700 ${long && !open ? "line-clamp-6" : ""}`}>{text}</p>
      {long ? (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="mt-1 self-start text-sm font-bold text-brand hover:underline"
        >
          {open ? "Show less" : "Read more"}
        </button>
      ) : null}
    </>
  );
}
