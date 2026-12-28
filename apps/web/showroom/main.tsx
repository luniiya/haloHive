// Dev only (never built into the app): the Hive test room. `?style=pastel|pixel-agents&event=xmas`; `&live=0` stops the made-up messages, `&quota=exhausted|underused` shows a quota state, `&accessory=all` hands everyone an accessory (or name one).
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";

import { OfficeView } from "../src/office/OfficeView";
import { DEMO_FLIGHT_MS, showroomLive, showroomScene } from "../src/office/showroomModel";
import "../src/styles.css";
import { watchTheme } from "../src/theme";

// without this the room renders in day colours whatever the browser says
watchTheme();
const { layout, agents, sessions } = showroomScene();
const query = new URLSearchParams(location.search);

function Showroom() {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const id = window.setTimeout(() => setNow(Date.now()), DEMO_FLIGHT_MS - (Date.now() % DEMO_FLIGHT_MS) + 5);
        return () => window.clearTimeout(id);
    }, [now]);
    return <OfficeView styleId={query.get("style")} layout={layout} sessions={sessions} agents={agents} live={query.get("live") === "0" ? undefined : showroomLive(sessions, now)} publicView fill />;
}

createRoot(document.getElementById("root")!).render(
    <BrowserRouter>
        <Showroom />
    </BrowserRouter>,
);
