import { expect, it } from 'vitest';
import { modelPricing, priceUsage } from './modelPricing';

it.each([
    ['claude-opus-5-6', 4, 20, .2, 5],
    ['claude-opus-5-5', 4, 20, .2, 5],
    ['claude-opus-4-1-20250805', 15, 75, 1.5, 18.75],
    ['claude-opus-4.6', 5, 25, .5, 6.25],
    ['claude-sonnet-4-5', 3, 15, .3, 3.75],
    ['claude-haiku-4-5', 1, 5, .1, 1.25],
    ['openai/gpt-6.3-astra', 8, 40, .4, 10],
    ['gpt-5.3-codex', 1.75, 14, .175, 1.75],
    ['gpt-5-mini', .25, 2, .025, .25],
    ['gpt-4.1-mini', .4, 1.6, .1, .4],
    ['o3', 2, 8, .5, 2],
    ['o4-mini', 1.1, 4.4, .275, 1.1],
    ['codex-mini-latest', 1.5, 6, .375, 1.5],
    ['gemini-4-neon', 3, 15, .15, 3],
    ['gemini-3-flash-preview', .5, 3, .05, .5],
    ['gemini-2.5-flash-lite', .1, .4, .01, .1],
    ['deepseek-v4.1-flash-1214', .15, .6, .003, .15],
    ['deepseek-v4-pro', .66, 1.98, .022, .66],
    ['deepseek-v3', .27, 1.1, .07, .27],
    ['deepseek-r1', .55, 2.19, .14, .55],
] as const)('uses the specific rate for %s', (model, input, output, cacheRead, cacheWrite) => {
    expect(modelPricing(model)).toMatchObject({ input, output, cacheRead, cacheWrite });
});

it('applies context thresholds and weekday peak rates', () => {
    expect(modelPricing('gpt-6.3-astra', 272000)?.input).toBe(8);
    expect(modelPricing('gpt-6.3-astra', 272001)?.input).toBe(16);
    expect(modelPricing('gemini-2.5-pro', 200001)?.output).toBe(15);
    expect(modelPricing('claude-haiku-5-5', 100001)?.input).toBe(.5);
    expect(modelPricing('deepseek-flash', 0, new Date('2026-12-28T07:00Z'))?.input).toBe(.3);
});

const tokens = { inputTokens: 100, outputTokens: 50, cacheReadTokens: 200, cacheWriteTokens: 100 };
it('nets write premiums against reads', () => {
    expect(priceUsage('claude-opus-5-6', tokens)).toEqual({
        apiEquivalentUsd: .00194, cacheSavingsUsd: .00066, estimated: false, unpriced: false,
    });
    expect(priceUsage('claude-opus-5-6', { ...tokens, cacheReadTokens: 0 }).cacheSavingsUsd).toBe(-.0001);
});

it('flags family matching and leaves unrelated names unpriced', () => {
    expect(modelPricing('codex-next')).toMatchObject({ input: 1.25, estimated: true });
    expect(priceUsage('gpt-50', tokens)).toMatchObject({ apiEquivalentUsd: 0, estimated: true, unpriced: true });
});
