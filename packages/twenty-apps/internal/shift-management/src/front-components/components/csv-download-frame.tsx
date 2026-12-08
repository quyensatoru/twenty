import { useColorScheme } from 'twenty-sdk/front-component';

import { buildCsvDownloadDocument } from '../utils/build-csv-download-document.util';

type CsvDownloadFrameProps = {
  csv: string;
  fileName: string;
  label: string;
  width?: number;
};

// Key it by the export, so a new export replaces the frame's document.
export const CsvDownloadFrame = ({
  csv,
  fileName,
  label,
  width = 200,
}: CsvDownloadFrameProps) => {
  const colorScheme = useColorScheme();

  return (
    <iframe
      title={label}
      sandbox="allow-downloads"
      srcDoc={buildCsvDownloadDocument({ csv, fileName, label, colorScheme })}
      style={{ border: 'none', flexShrink: 0, height: 30, width }}
    />
  );
};
