import { ERROR_STATUS, type ErrorCode } from "./error-codes";

export interface AppErrorOptions {
  // Client'a aynen gider: SQL, stack, dosya yolu gibi iç bilgi koyma.
  details?: unknown;
  // Orijinal hata (ör. DB hatası); sadece loglanır, client'a gitmez.
  cause?: unknown;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(
    public readonly code: ErrorCode,
    message: string,
    options: AppErrorOptions = {},
  ) {
    super(message, { cause: options.cause });

    this.name = new.target.name;
    this.statusCode = ERROR_STATUS[code];
    this.details = options.details;
  }
}
