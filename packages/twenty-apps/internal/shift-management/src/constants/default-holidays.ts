// Spec 3.3. Only the date is used to decide whether a holiday exists already,
// so renaming one in Settings never makes the seed add it back.
export type DefaultHoliday = {
  date: string;
  name: string;
  multiplier: 1.5 | 2;
};

export const DEFAULT_HOLIDAYS: DefaultHoliday[] = [
  { date: '2026-09-01', name: 'Nghỉ lễ Quốc khánh (01/09)', multiplier: 1.5 },
  { date: '2026-09-02', name: 'Quốc khánh (02/09)', multiplier: 2 },
  { date: '2026-11-24', name: 'Ngày lễ 24/11', multiplier: 2 },
  { date: '2027-01-01', name: 'Tết Dương lịch', multiplier: 2 },
];
