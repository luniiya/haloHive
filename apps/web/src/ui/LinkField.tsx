import { CopyIconButton } from "./CopyIconButton";

/** A link to hand out: the address with its copy button inside the same box. */
export function LinkField({ url, label, testId }: { url: string; label: string; testId?: string }) {
    return (
        <div className="link-field">
            <input readOnly value={url} aria-label={label} onFocus={(e) => e.currentTarget.select()} data-testid={testId} />
            <CopyIconButton className="link-copy" getText={() => url} />
        </div>
    );
}
