// Minimal RFC 4180 reader: quoted fields, doubled quotes inside them, and
// CR/LF or LF line endings. Kept local so the import path pulls in no runtime
// dependency.
export const parseDelimitedText = (
  fileContent: string,
  delimiter = ',',
): string[][] => {
  const records: string[][] = [];
  let currentRecord: string[] = [];
  let currentCell = '';
  let isInsideQuotes = false;

  const pushCell = (): void => {
    currentRecord.push(currentCell);
    currentCell = '';
  };

  const pushRecord = (): void => {
    pushCell();
    records.push(currentRecord);
    currentRecord = [];
  };

  for (let index = 0; index < fileContent.length; index += 1) {
    const character = fileContent[index];

    if (isInsideQuotes) {
      if (character === '"') {
        if (fileContent[index + 1] === '"') {
          currentCell += '"';
          index += 1;
        } else {
          isInsideQuotes = false;
        }
      } else {
        currentCell += character;
      }

      continue;
    }

    if (character === '"') {
      isInsideQuotes = true;
    } else if (character === delimiter) {
      pushCell();
    } else if (character === '\n') {
      pushRecord();
    } else if (character !== '\r') {
      currentCell += character;
    }
  }

  if (currentCell !== '' || currentRecord.length > 0) {
    pushRecord();
  }

  return records;
};
