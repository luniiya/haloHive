import type { MessageKey } from "@/i18n";
import { ApiError } from "./http";

const KEYS: Record<string, MessageKey> = {
    "invalid-credentials": "errInvalidCredentials",
    "invalid-username": "errInvalidUsername",
    "weak-password": "errWeakPassword",
    "username-taken": "errUsernameTaken",
    "registration-closed": "errRegistrationClosed",
    "account-disabled": "errAccountDisabled",
    "last-admin": "errLastAdmin",
    "self-action": "errSelfAction",
    "invalid-password": "errInvalidPassword",
    "invalid-email": "errInvalidEmail",
    "email-taken": "errEmailTaken",
};

/** Message key for a password-auth / admin error, or the generic one. */
export const authErrorKey = (err: unknown): MessageKey => (err instanceof ApiError && KEYS[err.code]) || "errGeneric";
