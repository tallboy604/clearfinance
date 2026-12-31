import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { getAssetUrl } from "./utils/urlRouting";

const faviconUrl = getAssetUrl("assets/clear-fire-logo.png");
for (const rel of ["icon", "shortcut icon", "apple-touch-icon"]) {
  const existing = document.querySelector<HTMLLinkElement>(
    `link[rel="${rel}"]`,
  );
  if (existing) {
    existing.href = faviconUrl;
  } else {
    const link = document.createElement("link");
    link.rel = rel;
    link.type = "image/png";
    link.href = faviconUrl;
    document.head.appendChild(link);
  }
}

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(<App />);
}
