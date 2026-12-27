import * as React from 'react';

import { ItemList } from '@/components/ui/lists/ItemList';
import { DesktopOnlySetupNotice } from '@/components/settings/machines/DesktopOnlySetupNotice';
import { t } from '@/text';

export default function ThisComputerSetupRoute() {
    return (
        <ItemList>
            <DesktopOnlySetupNotice
                testID="settings.machineSetup.desktopOnlyRouteNotice"
                groupTitle={t('settings.machineSetupCurrentMachineTitle')}
                title={t('setupOnboarding.webDesktopOnlyTitle')}
                subtitle={t('setupOnboarding.webDesktopOnlyBody')}
            />
        </ItemList>
    );
}
