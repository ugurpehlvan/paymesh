import { AppError, type AppErrorOptions } from "../app-error";
import { ERROR_CODES } from "../error-codes";

export class ValidationError extends AppError {
  constructor(message = "Validation failed", options?: AppErrorOptions) {
    super(ERROR_CODES.VALIDATION_ERROR, message, options);
  }
}
