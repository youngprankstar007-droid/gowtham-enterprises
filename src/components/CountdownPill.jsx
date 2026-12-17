import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";

function label(purgeAt) {
  const ms = new Date(purgeAt).getTime() - Date.now();
  if (!purgeAt || Number.isNaN(ms) || ms <= 0) return "removing now";
  const hours = Math.floor(ms / 3600000);
  if (hours < 24) return `${hours} hrs left to disappear`;
  const days = Math.floor(hours / 24);
  return `${days} days left to disappear`;
}

export default function CountdownPill({ purgeAt, className }) {
  const [text, setText] = useState(() => label(purgeAt));

  useEffect(() => {
    setText(label(purgeAt));
    const timer = setInterval(() => setText(label(purgeAt)), 30000);
    return () => clearInterval(timer);
  }, [purgeAt]);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.06em] text-destructive",
        className
      )}
    >
      <Clock className="h-3 w-3" />
      {text}
    </span>
  );
}