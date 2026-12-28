import { createContext, useContext, isValidElement, memo, useRef, useState, type ComponentProps } from "react";
import Markdown, { defaultUrlTransform, type Options as MarkdownOptions } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";

import { t, tMaybe } from "@/i18n";
import { fileLink, isFileLink } from "@/sessions/fileLinkModel";
import { prepareMath } from "@/transcript/mathModel";
import type { TranscriptItem } from "@/transcript/transcriptModel";
import { splitReplyOptions } from "@/transcript/replyOptions";
import { turnPatches, formatToolInput, toolSummary, visibleToolInput } from "@/transcript/toolSummary";
import { CopyIconButton } from "./CopyIconButton";
import { DiffView } from "./DiffView";
import { FileChips } from "./FileChips";
import { IconChevron } from "./icons";
import { ToolImages } from "./ToolImages";

const remarkPlugins = [remarkGfm, remarkMath];
// a broken formula shows its source in red instead of throwing; code is colored only when the
// fence names a language (no guessing), unknown languages stay plain
const rehypePlugins: MarkdownOptions["rehypePlugins"] = [
    [rehypeKatex, { throwOnError: false, strict: false }],
    [rehypeHighlight, { detect: false }],
];

/** A fenced code block: a slim header with its language and a copy button, then the code. */
function CodeBlock({ node: _n, ...props }: ComponentProps<"pre"> & { node?: unknown }) {
    const ref = useRef<HTMLPreElement>(null);
    const child = props.children;
    const lang = isValidElement<{ className?: string }>(child) ? /language-(\S+)/.exec(child.props.className ?? "")?.[1] : undefined;
    return (
        <div className="md-code">
            <div className="md-code-head">
                <span>{lang ?? ""}</span>
                <CopyIconButton className="link-copy md-code-copy" getText={() => (ref.current?.textContent ?? "").replace(/\n$/, "")} />
            </div>
            <pre ref={ref} {...props} />
        </div>
    );
}

export const FileLinkContext = createContext<{ root: string; open: (relative: string) => void } | null>(null);

function MarkdownLink({ node: _n, ...props }: ComponentProps<"a"> & { node?: unknown }) {
    const workspace = useContext(FileLinkContext);
    const [feedback, setFeedback] = useState("");
    const target = fileLink(props.href ?? "", workspace?.root ?? "");
    if (!target) return <a {...props} target="_blank" rel="noreferrer noopener" />;

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(target.path);
            setFeedback(t("copied"));
        } catch {
            setFeedback(target.path);
        }
        setTimeout(() => setFeedback(""), 2500);
    };
    return (
        <>
            <a {...props} href="#" title={target.path} onClick={(event) => {
                event.preventDefault();
                if (workspace && target.relative) workspace.open(target.relative);
                else void copy();
            }} />
            {feedback && <small role="status"> {feedback}</small>}
        </>
    );
}

const markdownComponents = {
    a: MarkdownLink,
    pre: CodeBlock,
};

export const MarkdownText = memo(function MarkdownText({ text }: { text: string }) {
    return (
        <div className="md">
            <Markdown urlTransform={(url, key) => key === "href" && isFileLink(url) ? url : defaultUrlTransform(url)} remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins} components={markdownComponents}>
                {prepareMath(text)}
            </Markdown>
        </div>
    );
});

type RowProps = { item: TranscriptItem; home?: string; /** Set on the latest agent message: its suggested replies become buttons. */ onReply?: (text: string) => void };

export const TranscriptRow = memo(function TranscriptRow({ item, home, onReply }: RowProps) {
    switch (item.kind) {
        case "user":
            return (
                <div className="msg-user" data-pending={item.pending ?? false} data-turn={item.key}>
                    {item.files && <FileChips files={item.files} />}
                    {item.text}
                    {item.sending && <div role="status"><small>{t("sending")}</small></div>}
                </div>
            );
        case "text": {
            const { text, options } = splitReplyOptions(item.text);
            return (
                <div className="msg-text">
                    <MarkdownText text={text} />
                    {onReply && options.length > 0 && (
                        <div className="reply-options">
                            {options.map((o) => (
                                <button key={o} className="reply-option" onClick={() => onReply(o)}>
                                    {o}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            );
        }
        case "thinking":
            return (
                <Fold title={<span className="tool-arg">{t("thinking")}</span>}>
                    <div className="thinking-body">{item.text}</div>
                </Fold>
            );
        case "tool": {
            const summary = toolSummary(item.input, home);
            const state = item.result === null ? t("toolRunning") : item.result.isError ? t("toolFailed") : null;
            return (
                <Fold
                    title={
                        <>
                            <span className="tool-name">{item.name}</span>
                            <span className="tool-arg">{summary}</span>
                            {state && (
                                <span className="tool-state" data-error={item.result?.isError ?? false}>
                                    {state}
                                </span>
                            )}
                        </>
                    }
                >
                    <ToolBody item={item} />
                </Fold>
            );
        }
        case "notice":
            return (
                <div className="msg-notice" data-tone={item.tone}>
                    {tMaybe(item.text)}
                    {item.detail && <span className="msg-notice-detail">{item.detail}</span>}
                </div>
            );
    }
});

/** Collapsible row. The body renders only once opened, so long transcripts stay cheap. */
function Fold({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
    const [open, setOpen] = useState(false);
    return (
        <details className="fold" onToggle={(e) => setOpen(e.currentTarget.open)}>
            <summary>
                <IconChevron className="chev" />
                {title}
            </summary>
            {open && <div className="fold-body">{children}</div>}
        </details>
    );
}

const RESULT_PREVIEW = 4000;

/** `images: false` when the caller already shows the tool's pictures (the activity strip does). */
export function ToolBody({ item, images = true }: { item: Extract<TranscriptItem, { kind: "tool" }>; images?: boolean }) {
    const [full, setFull] = useState(false);
    const patches = item.name === "Diff" ? turnPatches(item.input) : null;
    const input = patches ? "" : formatToolInput(visibleToolInput(item.input));
    const result = item.result?.text ?? "";
    const long = result.length > RESULT_PREVIEW;
    return (
        <>
            {patches?.map(({ path, text }, i) => (
                <div key={i}>
                    <code>{path}</code>
                    <DiffView text={text} error={null} />
                </div>
            ))}
            {input && input !== "{}" && <pre>{input}</pre>}
            {images && item.images && <ToolImages images={item.images} />}
            {item.result && result && (
                <>
                    <pre data-error={item.result.isError}>{full || !long ? result : result.slice(0, RESULT_PREVIEW) + "…"}</pre>
                    {long && (
                        <button className="link-btn" style={{ justifySelf: "start", fontSize: 12.5 }} onClick={() => setFull(!full)}>
                            {full ? t("showLess") : t("showMore")}
                        </button>
                    )}
                </>
            )}
        </>
    );
}
