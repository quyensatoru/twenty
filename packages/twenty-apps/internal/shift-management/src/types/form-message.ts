// A form error the screen shows: an English template translated through the
// locale catalog, with the values for its {placeholders}.
export type FormMessage = {
  message: string;
  values?: Record<string, string | number>;
};
