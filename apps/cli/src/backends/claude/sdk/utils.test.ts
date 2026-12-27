import { describe, expect, it, vi } from 'vitest'

vi.mock('@/ui/logger', () => ({ logger: { debug: vi.fn() } }))

import { waitForClaudeCodePathForAgentSdk } from './utils'

function fakeClock() {
    let t = 0
    return {
        now: () => t,
        sleep: async (ms: number) => {
            t += ms
        },
    }
}

describe('waitForClaudeCodePathForAgentSdk', () => {
    it('returns the path once a self-update puts the binary back', async () => {
        const clock = fakeClock()
        let calls = 0
        const resolve = () => {
            calls += 1
            if (calls < 4) throw new Error('Claude Code is not installed (or not detectable).')
            return '/home/u/.npm-global/bin/claude'
        }
        await expect(
            waitForClaudeCodePathForAgentSdk({ processEnv: {}, resolve, ...clock, intervalMs: 500, timeoutMs: 30_000 }),
        ).resolves.toBe('/home/u/.npm-global/bin/claude')
        expect(calls).toBe(4)
    })

    it('rethrows the lookup error after the timeout', async () => {
        const clock = fakeClock()
        const resolve = () => {
            throw new Error('Claude Code is not installed (or not detectable).')
        }
        await expect(
            waitForClaudeCodePathForAgentSdk({ processEnv: {}, resolve, ...clock, intervalMs: 500, timeoutMs: 2_000 }),
        ).rejects.toThrow('not installed')
        expect(clock.now()).toBe(2_000)
    })

    it('does not wait when the binary is there', async () => {
        const sleep = vi.fn(async () => {})
        await expect(
            waitForClaudeCodePathForAgentSdk({ processEnv: {}, resolve: () => '/bin/claude', sleep }),
        ).resolves.toBe('/bin/claude')
        expect(sleep).not.toHaveBeenCalled()
    })
})
