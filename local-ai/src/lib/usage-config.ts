/** Jumlah maksimal permintaan AI untuk setiap akun dalam satu periode. */
export const USAGE_LIMIT = 50;

/** Lama periode sebelum kuota setiap akun di-reset otomatis. */
export const USAGE_RESET_HOURS = 6;

export const USAGE_RESET_MS = USAGE_RESET_HOURS * 60 * 60 * 1000;
