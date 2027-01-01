import { useEffect, useRef, useState } from "react";

interface RollingNumberProps {
  value: number;
  suffix?: string;
  className?: string;
}

export function RollingNumber({ value, suffix = "", className = "" }: RollingNumberProps) {
  const prevRef = useRef(value);
  const [display, setDisplay] = useState(value);
  const [tick, setTick] = useState<"up" | "down" | "none">("none");

  useEffect(() => {
    if (value === prevRef.current) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const dir = value > prevRef.current ? "up" : "down";
    prevRef.current = value;
    setDisplay(value);
    if (reduced) return;
    setTick(dir);
    const id = window.setTimeout(() => setTick("none"), 360);
    return () => window.clearTimeout(id);
  }, [value]);

  return (
    <span
      className={`rolling-num ${tick !== "none" ? `is-${tick}` : ""} ${className}`}
    >
      {display}
      {suffix}
    </span>
  );
}
