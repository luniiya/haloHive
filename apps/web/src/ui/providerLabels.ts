import { t, type MessageKey } from "@/i18n";

/** Copy for each provider field: label, then an optional hint. */
export const FIELD_COPY: Readonly<Record<string, readonly [MessageKey, MessageKey?]>> = {
    claudeRemoteAgentSdkEnabled: ["pfAgentSdk", "pfAgentSdkHint"],
    claudeRemoteSettingSourcesV2: ["pfSettingSources", "pfSettingSourcesHint"],
    claudeCodeIncludeInNativeHistory: ["pfNativeHistory", "pfNativeHistoryHint"],
    claudeRemoteDisableTodos: ["pfDisableTodos"],
    claudeRemoteEnableFileCheckpointing: ["pfCheckpoints", "pfCheckpointsHint"],
    claudeRemoteMaxThinkingTokens: ["pfThinkingTokens", "pfThinkingTokensHint"],
    claudeCodeExperimentalAgentTeamsEnabled: ["pfAgentTeams"],
    claudeRemoteIdleReclaimEnabled: ["pfIdleReclaim", "pfIdleReclaimHint"],
    claudeRemoteIdleReclaimTimeoutMinutes: ["pfIdleMinutes"],
    claudeLocalPermissionBridgeEnabled: ["pfBridge", "pfBridgeHint"],
    claudeLocalPermissionBridgeWaitIndefinitely: ["pfBridgeWait", "pfBridgeWaitHint"],
    claudeLocalPermissionBridgeTimeoutSeconds: ["pfBridgeSeconds"],
    claudeUnifiedTerminalEnabled: ["pfUnified", "pfUnifiedHint"],
    claudeUnifiedTerminalHost: ["pfTerminalHost"],
    claudeUnifiedTerminalResumeChoice: ["pfResumeChoice"],
    claudeUnifiedTerminalQuestionResponseLocation: ["pfQuestionWhere"],
    claudeUnifiedTerminalPermissionResponseLocation: ["pfPermissionWhere"],
    claudeUnifiedTerminalWorkspaceTrust: ["pfWorkspaceTrust"],
    claudeRemoteStrictMcpServerConfig: ["pfStrictMcp", "pfStrictMcpHint"],
    claudeRemoteDebugEnabled: ["pfDebug"],
    claudeRemoteVerboseEnabled: ["pfVerbose"],
    claudeRemoteDebugCategories: ["pfDebugCategories", "pfDebugCategoriesHint"],
    claudeRemoteAdvancedOptionsJson: ["pfAdvancedJson", "pfAdvancedJsonHint"],
    codexBackendMode: ["pfCodexMode", "pfCodexModeHint"],
    codexReasoningSummaries: ["pfReasoningSummaries"],
    opencodeCliGeneration: ["pfOpencodeGeneration"],
    opencodeBackendMode: ["pfOpencodeMode"],
    opencodeServerBaseUrl: ["pfOpencodeUrl", "pfOpencodeUrlHint"],
};

export const SECTION_TITLE: Readonly<Record<string, MessageKey>> = {
    runtime: "provRuntime",
    idle: "provIdle",
    permissions: "provPermissions",
    terminal: "provTerminal",
    debug: "provDebug",
    codex: "provOptions",
    opencode: "provOptions",
};

/** Translated choices. Anything not here is a product or protocol name and shows as is. */
const OPTION_COPY: Readonly<Record<string, MessageKey>> = {
    auto: "cliSourceAuto",
    user: "poUser",
    project: "poProject",
    local: "poLocal",
    ask_every_time: "poAskEveryTime",
    resume_from_summary: "poResumeSummary",
    resume_full_session: "poResumeFull",
    app_and_terminal: "poAppAndTerminal",
    app_only: "poAppOnly",
    terminal_only: "poTerminalOnly",
    always_trust_halohive_workspaces: "poAlwaysTrust",
    always_reject_halohive_workspaces: "poAlwaysRefuse",
    default: "poAgentDefault",
    enabled: "optOn",
    disabled: "optOff",
    stable: "poStable",
};

const NAMES: Readonly<Record<string, string>> = { appServer: "app-server", acp: "ACP", mcp: "MCP", server: "opencode serve", tmux: "tmux", zellij: "Zellij", herdr: "Herdr", "1p": "1P" };

export const optionLabel = (value: string): string => (OPTION_COPY[value] ? t(OPTION_COPY[value]!) : (NAMES[value] ?? value));
