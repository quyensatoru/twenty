import 'twenty-ui/style.css';

import { type ReactNode } from 'react';
import { useColorScheme } from 'twenty-sdk/front-component';
import { ThemeProvider } from 'twenty-ui/theme';

import { BD_TOKENS } from './bd-theme';

// Without the provider and the stylesheet the sandbox has no --t-* variables
// and twenty-ui renders with browser defaults.
export const BdThemeRoot = ({ children }: { children: ReactNode }) => (
  <ThemeProvider colorScheme={useColorScheme()}>
    <div
      style={{
        background: BD_TOKENS.background,
        boxSizing: 'border-box',
        color: BD_TOKENS.textPrimary,
        display: 'flex',
        flexDirection: 'column',
        fontFamily: BD_TOKENS.fontFamily,
        fontSize: BD_TOKENS.fontSizeMd,
        fontVariantNumeric: 'tabular-nums',
        height: '100%',
        lineHeight: 1.5,
        minWidth: 0,
        overflow: 'hidden',
        position: 'relative',
        width: '100%',
      }}
    >
      {children}
    </div>
  </ThemeProvider>
);
