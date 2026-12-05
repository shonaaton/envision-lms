"use client";

import { usePathname, useRouter } from "next/navigation";

/** Narrows the tournament's game list to one player. */
export function GamesPlayerFilter({ players, value }: { players: Array<{ key: string; name: string }>; value: string }) {
  const router = useRouter();
  const pathname = usePathname() || "";
  return (
    <label className="block min-w-0 text-xs font-semibold text-slate-500">
      <span className="sr-only">Player</span>
      <select
        className="input h-11 min-w-[14rem] font-medium"
        value={value}
        onChange={(event) => router.push(event.target.value ? `${pathname}?player=${encodeURIComponent(event.target.value)}` : pathname)}
      >
        <option value="">All players ({players.length})</option>
        {players.map((player) => (
          <option key={player.key} value={player.key}>
            {player.name}
          </option>
        ))}
      </select>
    </label>
  );
}
