// `message` is an English template translated by the front through the locale
// catalog; `values` fill its {placeholders}.
export type RegistrationError = {
  message: string;
  values?: Record<string, string | number>;
};
