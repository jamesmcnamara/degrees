import { useCallback, useState } from "react";

/** Runs an action and keeps its error message until the next success. */
export function useAttempt() {
  const [error, setError] = useState("");
  const attempt = useCallback((action: () => void) => {
    try {
      action();
      setError("");
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
      return false;
    }
  }, []);
  return [error, attempt] as const;
}
