import chalk from 'chalk';

export function showAuthHelp(): void {
  console.log(`
${chalk.bold('hh auth')} - Sign this computer in to a haloHive relay

${chalk.bold('Usage:')}
  hh auth login [--no-open] [--force] [--wait-timeout <seconds>]          Sign in by approving a code in the web UI (default)
  hh auth login --password [--username <name>] [--password-stdin]        Sign in with your username and password
  hh auth request --json                                                 Start a sign-in request (headless); prints the code and device code
  hh auth wait --device-code <code> --json [--wait-timeout <seconds>] [--replace-existing]
                                                                               Wait for that request to be approved and save this computer's sign-in
  hh auth approve --code <code> --json [--deny]                          Approve (or deny) another computer's sign-in code from this signed-in computer
  hh auth logout [--all]                                                 Sign out (ends the session on the relay; active relay by default)
  hh auth status [--json]                                                Show who is signed in, on which relay
  hh auth help                                                           Show this help message

${chalk.bold('Relay selection')} (any command above):
  --server <name-or-id> | --server-url <url> [--webapp-url <url>] [--persist|--no-persist]

${chalk.bold('Options:')}
  --no-open         Do not open a browser (the link and QR code are always printed)
  --force           Clear credentials and machine id and stop the daemon before signing in again
  --method          device (default) or password
  --password        Sign in with a password; you are asked for it without echo
  --username        Username for --password (asked for when omitted)
  --password-stdin  Read the password from stdin (e.g. from a secret manager). Never pass it in argv.
  --wait-timeout    Stop waiting for approval after N seconds (default: until the code expires)
  --device-code     Used with wait; the deviceCode from "auth request --json"
  --code            Used with approve; the code shown on the computer that is signing in
  --deny            Used with approve; deny the request instead
  --replace-existing  Used with wait; claim the request even when this computer is already signed in
  --all             Used with logout; remove local data for all relays
  --json            Print machine-readable JSON
`);
}
