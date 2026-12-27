// Dev only (never built into the app): the Hive test room. `?style=pastel|pixel-agents&event=xmas`.
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";

import { OfficeView } from "../src/office/OfficeView";
import { showroomScene } from "../src/office/showroomModel";
import "../src/styles.css";
import { watchTheme } from "../src/theme";

// without this the room renders in day colours whatever the browser says
watchTheme();
const { layout, agents, sessions } = showroomScene();

createRoot(document.getElementById("root")!).render(
    <BrowserRouter>
        <OfficeView styleId={new URLSearchParams(location.search).get("style")} layout={layout} sessions={sessions} agents={agents} publicView fill />
    </BrowserRouter>,
);
