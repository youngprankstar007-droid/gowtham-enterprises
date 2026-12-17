import { useEffect, useState } from "react";
import { endUpdateMode, getUpdateMode } from "@/lib/update-mode-fns";
import UpdateInProgress from "@/components/UpdateInProgress";

export default function UpdateGuard({ isOwner, children }) {
  const [mode, setMode] = useState({ active: false, until: null, message: "" });
  const [ending, setEnding] = useState(false);

  useEffect(() => {
    let alive = true;
    const check = () => {
      getUpdateMode()
        .then((next) => {
          if (alive) setMode(next);
        })
        .catch(() => {});
    };
    check();
    const id = setInterval(check, 20000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const handleEnd = async () => {
    setEnding(true);
    try {
      setMode(await endUpdateMode());
    } finally {
      setEnding(false);
    }
  };

  if (mode.active) {
    return (
      <UpdateInProgress
        until={mode.until}
        startedAt={mode.started_at}
        message={mode.message}
        canEnd={isOwner}
        ending={ending}
        onEnd={handleEnd}
        onExpired={() => getUpdateMode().then(setMode).catch(() => {})}
      />
    );
  }

  return children;
}