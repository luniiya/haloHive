import * as React from 'react';
import { useRouter } from 'expo-router';

import { ItemList } from '@/components/ui/lists/ItemList';
import { Item } from '@/components/ui/lists/Item';
import { ItemGroup } from '@/components/ui/lists/ItemGroup';
import { t } from '@/text';

import { openAddMachineModal } from '@/components/sessions/guidance/SessionGettingStartedGuidance';
import { MachinesListSection } from './MachinesListSection';
import { useMachinesSettingsViewModel } from './machinesSettingsViewModel';

export const MachinesSettingsView = React.memo(function MachinesSettingsView() {
    const router = useRouter();
    const viewModel = useMachinesSettingsViewModel();

    return (
        <ItemList>
            {viewModel.relayDriftBanner ? (
                <ItemGroup title={viewModel.relayDriftBanner.title}>
                    <Item
                        testID="settings.machines.relayDrift.webNotice"
                        title={viewModel.relayDriftBanner.title}
                        subtitle={viewModel.relayDriftBanner.description}
                        showChevron={false}
                        mode="info"
                    />
                </ItemGroup>
            ) : null}
            <MachinesListSection
                viewModel={viewModel}
                onOpenMachine={(machineId, serverId) => {
                    const query = serverId ? `?serverId=${encodeURIComponent(serverId)}` : '';
                    router.push(`/(app)/machine/${machineId}${query}`);
                }}
            />
            <ItemGroup>
                <Item
                    testID="settings.machines.addMachine"
                    title={t('settings.addMachine')}
                    onPress={openAddMachineModal}
                />
            </ItemGroup>
        </ItemList>
    );
});
