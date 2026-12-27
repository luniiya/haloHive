export function buildMissingJavaScriptRuntimeMessage(targetLabel: string): string {
  return (
    `No JavaScript runtime available to execute ${targetLabel}. ` +
    'On Bun-hosted/binary installs, managed JavaScript runtime bootstrap is required. ' +
    'Set HALOHIVE_JS_RUNTIME_PATH, HALOHIVE_MANAGED_NODE_BIN, or HALOHIVE_NODE_PATH, ' +
    'or ensure the managed JavaScript runtime is available.'
  );
}
