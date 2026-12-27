import * as React from 'react';

import { SessionGettingStartedGuidance } from '@/components/sessions/guidance/SessionGettingStartedGuidance';

/** "Add a machine": the full install / sign in / create a session guide. */
export default function AddMachineRoute() {
    return <SessionGettingStartedGuidance variant="setup" />;
}
