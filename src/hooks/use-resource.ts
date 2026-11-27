import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
export function useResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  { retainOnRefresh = false }: { retainOnRefresh?: boolean } = {},
) {
  const previousLoad = useRef(load);
  const [state, setState] = useState<{
    data: T | null;
    error: string | null;
    loading: boolean;
  }>({ data: null, error: null, loading: true });
  const [revision, setRevision] = useState(0);
  const retry = useCallback(() => setRevision((v) => v + 1), []);
  useFocusEffect(
    useCallback(() => {
      void revision; // A retry deliberately starts a new request even with the same loader.
      let active = true;
      const controller = new AbortController();
      const retain = retainOnRefresh && previousLoad.current === load;
      previousLoad.current = load;
      setState((previous) => ({
        data: retain ? previous.data : null,
        error: null,
        loading: true,
      }));
      void Promise.resolve()
        .then(() => load(controller.signal))
        .then((data) => {
          if (active) setState({ data, error: null, loading: false });
        })
        .catch((error: unknown) => {
          if (active)
            setState((previous) => ({
              data: retain ? previous.data : null,
              error:
                error instanceof Error
                  ? error.message
                  : "Unable to load data. Please try again.",
              loading: false,
            }));
        });
      return () => {
        active = false;
        controller.abort();
      };
    }, [load, revision, retainOnRefresh]),
  );
  return { ...state, retry };
}
