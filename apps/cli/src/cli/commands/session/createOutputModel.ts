import { SessionCreateResultSchema } from '@halohive/protocol';

export function sessionCreateOutput(result: Record<string, unknown>) {
  if (result.sessionIdStatus === 'pending') {
    return {
      message: 'session accepted, ID pending',
      data: { sessionIdStatus: 'pending', spawnNonce: result.spawnNonce },
    };
  }
  const parsed = SessionCreateResultSchema.safeParse(result);
  if (!parsed.success) throw new Error('session_create_failed');
  const { created, session } = parsed.data;
  return {
    message: created ? 'session created' : 'session reused',
    data: { session, created },
  };
}
