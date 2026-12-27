import { parseBooleanEnv } from '@halohive/protocol';

export type DaemonDiagnosticSubsystemGates = Readonly<{
    disableMachineSync: boolean;
    disableAutomationWorker: boolean;
}>;

export function resolveDaemonDiagnosticSubsystemGates(
    env: NodeJS.ProcessEnv,
): DaemonDiagnosticSubsystemGates {
    return {
        disableMachineSync: parseBooleanEnv(env.HALOHIVE_DAEMON_DIAGNOSTIC_DISABLE_MACHINE_SYNC, false),
        disableAutomationWorker: parseBooleanEnv(env.HALOHIVE_DAEMON_DIAGNOSTIC_DISABLE_AUTOMATION_WORKER, false),
    };
}
