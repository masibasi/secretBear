"use client";
import { useEffect, useState } from "react";

const COLORS = ["#d4a43a", "#7a1f2b", "#fbf5e9", "#2f6b4f", "#f0cf75"];

export default function Confetti() {
  const [pieces, setPieces] = useState<{ left: number; delay: number; color: string; dur: number }[]>([]);
  useEffect(() => {
    // Random positions are generated only on the client to avoid hydration mismatch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPieces(
      Array.from({ length: 60 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 1.2,
        dur: 2.5 + Math.random() * 2,
        color: COLORS[i % COLORS.length],
      })),
    );
  }, []);
  return (
    <div aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti"
          style={{ left: `${p.left}%`, background: p.color, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` }}
        />
      ))}
    </div>
  );
}
