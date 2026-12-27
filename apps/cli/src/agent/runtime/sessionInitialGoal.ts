import {
  SessionInitialGoalRequestV1Schema,
  type SessionInitialGoalRequestV1,
} from '@halohive/protocol';

export const HALOHIVE_DAEMON_INITIAL_GOAL_ENV_KEY = 'HALOHIVE_DAEMON_INITIAL_GOAL_V1_JSON';

export function serializeDaemonInitialGoalForEnv(goal: SessionInitialGoalRequestV1): string {
  return JSON.stringify(SessionInitialGoalRequestV1Schema.parse(goal));
}

export function readDaemonInitialGoalFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): SessionInitialGoalRequestV1 | null {
  const raw = typeof env[HALOHIVE_DAEMON_INITIAL_GOAL_ENV_KEY] === 'string'
    ? env[HALOHIVE_DAEMON_INITIAL_GOAL_ENV_KEY]
    : '';
  delete env[HALOHIVE_DAEMON_INITIAL_GOAL_ENV_KEY];
  if (!raw.trim()) return null;

  try {
    return SessionInitialGoalRequestV1Schema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}
