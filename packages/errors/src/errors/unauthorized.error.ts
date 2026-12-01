import { AppError, type AppErrorOptions } from "../app-error";
import { ERROR_CODES } from "../error-codes";

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required", options?: AppErrorOptions) {
    super(ERROR_CODES.UNAUTHORIZED, message, options);
  }
}
