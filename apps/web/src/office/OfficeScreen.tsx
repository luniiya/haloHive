import { useAccountSettings } from "@/store/accountSettings";
import { OfficeView } from "./OfficeView";
import { officeStyleId } from "./officeSettingsModel";

/** The office as a page of the app (the phone's Hive tab), with the app's nav around it. */
export function HiveScreen() {
    const { settings } = useAccountSettings();
    if (!settings) return null;
    return <OfficeView styleId={officeStyleId(settings)} editable />;
}
