import type { ErrorCode } from "./error-codes";

export interface ErrorResponse {
  code: ErrorCode;
  message: string;
  requestId: string;
  timestamp: string;
  details?: unknown;
}