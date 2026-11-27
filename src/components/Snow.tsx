const FLAKES = Array.from({ length: 14 }, (_, i) => ({
  left: (i * 37) % 100,
  size: 0.7 + ((i * 7) % 5) * 0.2,
  dur: 9 + ((i * 13) % 9),
  delay: -((i * 5) % 14),
}));

export default function Snow() {
  return (
    <div aria-hidden>
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="snowflake"
          style={{ left: `${f.left}%`, fontSize: `${f.size}rem`, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s` }}
        >
          ❄
        </span>
      ))}
    </div>
  );
}
