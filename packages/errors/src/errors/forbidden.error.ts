import { AppError, type AppErrorOptions } from "../app-error";
import { ERROR_CODES } from "../error-codes";

export class ForbiddenError extends AppError {
  constructor(message = "Access denied", options?: AppErrorOptions) {
    super(ERROR_CODES.FORBIDDEN, message, options);
  }
}
