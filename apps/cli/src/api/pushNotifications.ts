// Phone push (Expo) was removed with the phone app. The web UI raises its own browser
// notifications from session state, so this client is a no-op kept for its call sites.
// TODO(cleanup): remove the pushSender plumbing from the Claude backend and drop this file.
export class PushNotificationClient {
    constructor(_token: string, _baseUrl?: string) {}

    async sendToAllDevicesAsync(
        _title: string,
        _body: string,
        _data?: Record<string, unknown>,
        _options?: Readonly<{ suppressIfComputerFocused?: boolean }>,
    ): Promise<void> {}

    sendToAllDevices(
        _title: string,
        _body: string,
        _data?: Record<string, unknown>,
        _options?: Readonly<{ suppressIfComputerFocused?: boolean }>,
    ): void {}
}
