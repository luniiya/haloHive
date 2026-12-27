import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";

import { App } from "./App";
import { locale } from "./i18n";
import { boot } from "./store/store";
import "./styles.css";
import { registerServiceWorker } from "./pwa";
import { watchTheme } from "./theme";
import { watchViewport } from "./viewport";

document.documentElement.lang = locale;
watchTheme();
watchViewport();
void boot();
registerServiceWorker();

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <BrowserRouter>
            <App />
        </BrowserRouter>
    </StrictMode>,
);
