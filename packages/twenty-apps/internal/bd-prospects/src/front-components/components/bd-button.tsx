import { type ComponentProps, useState } from 'react';
import { Button } from 'twenty-ui/primitives/input';

import { BD_TOKENS, spacing } from './bd-theme';

// The host resets every button outside a cascade layer, which beats the
// layered twenty-ui stylesheet, so the button's own variables go inline.
export const BdButton = (props: ComponentProps<typeof Button>) => {
  const [isHovered, setIsHovered] = useState(false);
  const isDisabled = props.disabled === true || props.loading === true;

  return (
    <Button
      {...props}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        background:
          isHovered && !isDisabled
            ? 'var(--tw-button-hover)'
            : 'var(--tw-button-background)',
        border: '1px solid var(--tw-button-border)',
        color: 'var(--tw-button-color)',
        cursor: isDisabled ? 'not-allowed' : 'pointer',
        fontFamily: BD_TOKENS.fontFamily,
        fontSize: BD_TOKENS.fontSizeMd,
        fontWeight: BD_TOKENS.fontWeightMedium,
        opacity: isDisabled ? 0.5 : 1,
        padding: `0 ${spacing(2)}`,
        ...props.style,
      }}
    />
  );
};
