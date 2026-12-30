import { useRef, useState } from 'react';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

export const readErrorMessage = (error: unknown): string =>
  error instanceof Error && error.message !== ''
    ? error.message
    : t('Something went wrong. Try again.');

// Runs one write at a time and tells the member how it ended. Resolves to
// whether it was saved, so a form only clears itself on success.
export const useSave = () => {
  const [isSaving, setIsSaving] = useState(false);
  const isSavingRef = useRef(false);

  const save = async (
    write: () => Promise<unknown>,
    successMessage: string,
  ): Promise<boolean> => {
    if (isSavingRef.current) {
      return false;
    }

    isSavingRef.current = true;
    setIsSaving(true);

    try {
      await write();
      void enqueueSnackbar({ message: successMessage, variant: 'success' });

      return true;
    } catch (error) {
      void enqueueSnackbar({
        message: readErrorMessage(error),
        variant: 'error',
      });

      return false;
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  };

  return { isSaving, save };
};
