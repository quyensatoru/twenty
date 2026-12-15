import { createContext } from 'react';

// True inside a ShiftModal body, whose scroll box clips absolute popovers.
export const ShiftModalBodyContext = createContext(false);
