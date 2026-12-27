import type { DeviceInfo } from "@/api/admin";
import { locale, t } from "@/i18n";
import { deviceName } from "@/sessions/adminModel";
import { relativeTime } from "@/sessions/sessionModel";

/** Signed-in browsers and CLIs: online dot, name, IP and last seen; every other device can be signed out. */
export function DeviceList({ devices, onRevoke }: { devices: DeviceInfo[] | null; onRevoke: (d: DeviceInfo) => void }) {
    if (devices === null) return <p className="field-note">{t("loading")}</p>;
    if (devices.length === 0) return <p className="field-note">{t("noDevices")}</p>;
    const now = Date.now();
    return (
        <ul className="device-list" data-testid="device-list">
            {devices.map((d) => (
                <li key={d.id}>
                    <span className="dot" data-status={d.online ? "online" : "offline"} />
                    <span className="name">
                        {deviceName(d)}
                        {d.current && <span className="tag">{t("thisDevice")}</span>}
                        <span className="meta">{[d.ip, `${t("lastSeen")} ${relativeTime(d.lastSeenAt, now, locale)}`].filter(Boolean).join(" · ")}</span>
                    </span>
                    {!d.current && (
                        <button className="btn btn-small" onClick={() => onRevoke(d)} data-testid={`revoke-${d.id}`}>
                            {t("signOutDevice")}
                        </button>
                    )}
                </li>
            ))}
        </ul>
    );
}
