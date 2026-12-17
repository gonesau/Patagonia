import { logger } from "firebase-functions";

export type RegistroLogContext = Record<string, string | number | boolean | undefined>;

export interface RegistroLogger {
  info(message: string, context?: RegistroLogContext): void;
  warn(message: string, context?: RegistroLogContext): void;
  error(message: string, context?: RegistroLogContext): void;
}

export const registroLogger: RegistroLogger = {
  info: (message, context) => logger.info(message, context),
  warn: (message, context) => logger.warn(message, context),
  error: (message, context) => logger.error(message, context),
};
