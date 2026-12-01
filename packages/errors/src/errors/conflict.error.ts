import { AppError, type AppErrorOptions } from "../app-error";
import { ERROR_CODES } from "../error-codes";

export class ConflictError extends AppError {
  constructor(message = "Resource already exists", options?: AppErrorOptions) {
    super(ERROR_CODES.CONFLICT, message, options);
  }
}
