export const ALL_APPS = 'ALL';

const CRISP_BASE_APPS = ['MIDA', 'FRAUD', 'BLOY'];

// A filtered load only holds the chosen app, so the selection is kept as an option.
export const buildCrispAppFilterValues = (
  loadedAppNames: (string | null)[],
  selectedApp: string,
): string[] => {
  const extraApps = [...loadedAppNames, selectedApp]
    .filter(
      (appName): appName is string =>
        appName !== null &&
        appName !== '' &&
        appName !== ALL_APPS &&
        !CRISP_BASE_APPS.includes(appName),
    )
    .sort((left, right) => left.localeCompare(right));

  return [ALL_APPS, ...CRISP_BASE_APPS, ...new Set(extraApps)];
};

// The appName values the review listings write.
export const REVIEW_APP_FILTER_VALUES = [
  ALL_APPS,
  'MIDA',
  'FRAUD',
  'BLOY',
  'EU',
];

// Product names stay as written in every language.
const APP_LABELS: Record<string, string> = {
  MIDA: 'MIDA Heatmap',
  FRAUD: 'MIDA Fraud',
  BLOY: 'BLOY Loyalty',
  EU: 'MIDA EU Withdrawal',
};

// A review from an unmapped listing keeps the listing name as its appName.
export const readAppLabel = (appName: string | null): string =>
  appName === null || appName === '' ? '—' : (APP_LABELS[appName] ?? appName);
