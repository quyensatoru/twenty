import { PROSPECT_TOKENS as TOKENS } from './prospect-ui-tokens';

type ProspectImportSummaryProps = {
  values: { label: string; value: number }[];
};

export const ProspectImportSummary = ({
  values,
}: ProspectImportSummaryProps) => (
  <div
    style={{
      display: 'flex',
      flexWrap: 'wrap',
      gap: 24,
    }}
  >
    {values.map(({ label, value }) => (
      <div
        key={label}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '4px 0',
        }}
      >
        <div
          style={{
            color: TOKENS.text,
            fontSize: 14,
            fontWeight: 500,
            lineHeight: 1.3,
          }}
        >
          {value}
        </div>
        <div style={{ color: TOKENS.muted, fontSize: 12 }}>{label}</div>
      </div>
    ))}
  </div>
);
