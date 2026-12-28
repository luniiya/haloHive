import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ModelPicker, ModelPickerPanel } from "./ModelPicker";

const models = [
    { id: "default", name: "Default (recommended)", description: "Opus 5.5" },
    { id: "claude-sonnet-5-5", name: "Sonnet 5.5" },
];
const noop = () => undefined;

describe("ModelPicker", () => {
    it("is a closed chip showing the chosen model's name", () => {
        const html = renderToStaticMarkup(<ModelPicker models={models} modelId="claude-sonnet-5-5" onPick={noop} />);
        expect(html).toContain('data-testid="model-chip"');
        expect(html).toContain('aria-expanded="false"');
        expect(html).toContain("Sonnet 5.5");
        expect(html).not.toContain('data-testid="model-picker"');
    });

    it("falls back to the raw id for an unlisted model", () => {
        expect(renderToStaticMarkup(<ModelPicker models={models} modelId="my-model" onPick={noop} />)).toContain("my-model");
    });
});

describe("ModelPickerPanel", () => {
    it("shows a card per model with its description, the chosen one pressed, no search for a short list", () => {
        const html = renderToStaticMarkup(<ModelPickerPanel models={models} modelId="default" onPick={noop} />);
        expect(html).toMatch(/aria-pressed="true"[^>]*data-testid="model-option-default"/);
        expect(html).toMatch(/aria-pressed="false"[^>]*data-testid="model-option-claude-sonnet-5-5"/);
        expect(html).toContain("Opus 5.5");
        expect(html).not.toContain('data-testid="model-search"');
        expect(html).not.toContain('data-testid="model-custom-input"');
    });

    it("opens the custom field, filled in, when the chosen model is unlisted", () => {
        const html = renderToStaticMarkup(<ModelPickerPanel models={models} modelId="my-model" onPick={noop} />);
        expect(html).toMatch(/aria-pressed="true"[^>]*data-testid="model-custom"/);
        expect(html).toMatch(/data-testid="model-custom-input" value="my-model"/);
        expect(html).not.toMatch(/aria-pressed="true"[^>]*data-testid="model-option-/);
    });

    it("has a search field for a long list", () => {
        const many = Array.from({ length: 12 }, (_, i) => ({ id: `m${i}`, name: `Model ${i}` }));
        expect(renderToStaticMarkup(<ModelPickerPanel models={many} modelId="m1" onPick={noop} />)).toContain('data-testid="model-search"');
    });
});

it("labels providers and free rows without offering unsupported custom models", () => {
    const models = Array.from({ length: 405 }, (_, i) => ({ id: `opencode/model-${i}-free`, name: `Flash ${i}` }));
    const html = renderToStaticMarkup(<ModelPickerPanel models={models} modelId={null} supportsFreeform={false} onPick={noop} />);
    expect(html).toContain('role="combobox"');
    expect(html).toContain(">opencode</span>");
    expect(html).toContain('class="model-free"');
    expect(html).not.toContain('data-testid="model-custom"');
});
