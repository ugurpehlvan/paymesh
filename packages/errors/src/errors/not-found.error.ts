import { AppError, type AppErrorOptions } from "../app-error";
import { ERROR_CODES } from "../error-codes";

export class NotFoundError extends AppError {
  constructor(message = "Resource not found", options?: AppErrorOptions) {
    super(ERROR_CODES.NOT_FOUND, message, options);
  }
}
