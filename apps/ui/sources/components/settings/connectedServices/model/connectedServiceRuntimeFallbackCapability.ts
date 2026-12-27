import {
    isConnectedServiceAccountGroupConfigurationSupported,
    isConnectedServiceRuntimeFallbackSupported,
    resolveConnectedServiceRuntimeFallbackCapability,
} from '@halohive/agents';
import type { ConnectedServiceId } from '@halohive/protocol';

export function resolveConnectedServiceRuntimeGroupCapability(serviceId: ConnectedServiceId) {
    return resolveConnectedServiceRuntimeFallbackCapability(serviceId);
}

export function isConnectedServiceAccountGroupConfigurationRuntimeSupported(serviceId: ConnectedServiceId): boolean {
    return isConnectedServiceAccountGroupConfigurationSupported(serviceId);
}

export function isConnectedServiceRuntimeGroupFallbackSupported(serviceId: ConnectedServiceId): boolean {
    return isConnectedServiceRuntimeFallbackSupported(serviceId);
}
