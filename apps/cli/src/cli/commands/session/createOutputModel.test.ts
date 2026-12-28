import { expect, it } from 'vitest';
import { sessionCreateOutput } from './createOutputModel';

it.each([true, false])('reports created=%s independently of session activity', (created) => {
  const session = { id: 's', active: !created, activeAt: 1, createdAt: 1, updatedAt: 1, encryption: { type: 'plain' } };
  expect(sessionCreateOutput({ session, created })).toEqual({
    message: created ? 'session created' : 'session reused',
    data: { session, created },
  });
});

it('does not claim creation or readiness for a pending ID', () => {
  const data = { sessionIdStatus: 'pending', spawnNonce: 'n' };
  expect(sessionCreateOutput(data)).toEqual({ message: 'session accepted, ID pending', data });
  expect(() => sessionCreateOutput({ created: true })).toThrow('session_create_failed');
});
