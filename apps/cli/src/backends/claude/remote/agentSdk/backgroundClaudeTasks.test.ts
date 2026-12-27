import { describe, expect, it, vi } from 'vitest';

import { backgroundClaudeTasks } from './backgroundClaudeTasks';

describe('backgroundClaudeTasks', () => {
    it('uses the SDK backgroundTasks method when it exists', async () => {
        const backgroundTasks = vi.fn(async () => false);
        const request = vi.fn();
        await expect(backgroundClaudeTasks({ backgroundTasks, request }, 'toolu_1')).resolves.toBe(false);
        expect(backgroundTasks).toHaveBeenCalledWith('toolu_1');
        expect(request).not.toHaveBeenCalled();
    });

    it('falls back to a raw background_tasks control request on older SDKs', async () => {
        const request = vi.fn(async () => ({ response: { backgrounded: true } }));
        await expect(backgroundClaudeTasks({ request })).resolves.toBe(true);
        expect(request).toHaveBeenCalledWith({ subtype: 'background_tasks' });
    });

    it('targets one tool use through the raw request', async () => {
        const request = vi.fn(async () => ({ response: { backgrounded: false } }));
        await expect(backgroundClaudeTasks({ request }, 'toolu_2')).resolves.toBe(false);
        expect(request).toHaveBeenCalledWith({ subtype: 'background_tasks', tool_use_id: 'toolu_2' });
    });

    it('treats a reply without a flag as moved, like the SDK does', async () => {
        await expect(backgroundClaudeTasks({ request: async () => ({ response: {} }) })).resolves.toBe(true);
    });

    it('fails without a query or a way to send the request', async () => {
        await expect(backgroundClaudeTasks(null)).rejects.toThrow('No running Claude query');
        await expect(backgroundClaudeTasks({})).rejects.toThrow('cannot move tasks');
    });
});
