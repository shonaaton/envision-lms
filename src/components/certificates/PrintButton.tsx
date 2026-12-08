"use client";

import { Printer } from "lucide-react";

export default function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="btn btn-primary inline-flex items-center gap-1.5">
      <Printer size={14} /> Print / Save as PDF
    </button>
  );
}
