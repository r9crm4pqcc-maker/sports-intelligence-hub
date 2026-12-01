import { useState } from "react";
import { loadOrderedStore, saveOrderedStore, setIncluded } from "@/lib/ordered-decode";

/** Checkbox on each game card: count this game in learning or leave it out. Winner is recorded automatically from the final score. */
export function LearnToggle({ gameId }: { gameId: string }) {
  const [on, setOn] = useState<boolean>(() => {
    const row = loadOrderedStore().games.find((g) => g.id === gameId);
    return row ? row.included !== false : true;
  });

  return (
    <label className="flex items-center gap-2 text-[11px] text-muted-foreground select-none cursor-pointer">
      <input
        type="checkbox"
        className="h-3.5 w-3.5 accent-current"
        checked={on}
        onChange={(e) => {
          const store = loadOrderedStore();
          setIncluded(store, gameId, e.target.checked);
          saveOrderedStore(store);
          setOn(e.target.checked);
        }}
      />
      Count in learning
    </label>
  );
}
