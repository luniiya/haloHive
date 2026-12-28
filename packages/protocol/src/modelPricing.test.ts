import { expect, it } from 'vitest';
import { modelPricing, priceUsage } from './modelPricing';

it.each([
    ['gpt-6.1-sol', 2, 10, .1, 2.5],
    ['gpt-6-sol', 2, 10, .1, 2.5],
    ['gpt-6.2-astra', 8, 40, .4, 10],
    ['gpt-6-astra', 8, 40, .4, 10],
    ['gemini-4-carbon', 3, 15, .15, 3],
    ['gemini-4-hydrogen-preview', 3, 15, .15, 3],
    ['gemini-4-argon', 1, 5, .05, 1],
    ['gpt-oss-120b', .15, .6, .075, .15],
    ['gpt-oss-20b', .05, .2, .025, .05],
    ['provider/gpt-oss:20b', .05, .2, .025, .05],
] as const)('prices %s at its family rate', (model, input, output, cacheRead, cacheWrite) => {
    expect(modelPricing(model)).toMatchObject({ input, output, cacheRead, cacheWrite });
});

it.each(['muse-spark-1.3-contributor-free', 'x-preview-f-free', 'deepseek-v4.1-flash-free'])(
    'prices %s at zero before matching paid prefixes', model => {
        expect(priceUsage(model, { inputTokens: 10, outputTokens: 5, cacheReadTokens: 8, cacheWriteTokens: 2 }))
            .toEqual({ apiEquivalentUsd: 0, cacheSavingsUsd: 0, estimated: false, unpriced: false });
    },
);
