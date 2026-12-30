import { useEffect, useRef, useState } from 'react';

import { readErrorMessage } from './use-save';

// Keeps the last result on screen while a newer one loads. `key` names what is
// being loaded: a new key drops the old result unless `shouldKeepPrevious`, a
// reload never does.
export const useLoad = <TResult>(
  key: string,
  load: () => Promise<TResult>,
  { shouldKeepPrevious = false }: { shouldKeepPrevious?: boolean } = {},
) => {
  const [state, setState] = useState<{
    key: string;
    result: TResult | null;
    errorMessage: string | null;
  }>({ key, result: null, errorMessage: null });
  const [reloadCount, setReloadCount] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    let isStale = false;

    loadRef
      .current()
      .then((result) => {
        if (!isStale) {
          setState({ key, result, errorMessage: null });
        }
      })
      .catch((error: unknown) => {
        if (!isStale) {
          setState((current) => ({
            key,
            result:
              current.key === key || shouldKeepPrevious ? current.result : null,
            errorMessage: readErrorMessage(error),
          }));
        }
      });

    return () => {
      isStale = true;
    };
  }, [key, reloadCount, shouldKeepPrevious]);

  const isCurrent = state.key === key;

  return {
    result: isCurrent || shouldKeepPrevious ? state.result : null,
    isLoadingNewKey: !isCurrent,
    errorMessage: isCurrent ? state.errorMessage : null,
    reload: () => setReloadCount((count) => count + 1),
  };
};
