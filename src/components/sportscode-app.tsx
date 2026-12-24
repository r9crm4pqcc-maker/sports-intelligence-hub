import { useEffect } from "react";

declare global {
  interface Window {
    __SC_BOOT?: () => void;
    __SC_MODULE_LOADING?: boolean;
  }
}

export function SportsCodeApp() {
  useEffect(() => {
    const cssHref = "/code/sport.css";
    let link = document.querySelector<HTMLLinkElement>(`link[href="${cssHref}"]`);
    if (!link) {
      link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = cssHref;
      document.head.appendChild(link);
    }

    if (typeof window.__SC_BOOT === "function") {
      window.__SC_BOOT();
      return;
    }

    if (!window.__SC_MODULE_LOADING) {
      window.__SC_MODULE_LOADING = true;
      const script = document.createElement("script");
      script.type = "module";
      script.src = "/code/main.mjs";
      script.onerror = () => {
        window.__SC_MODULE_LOADING = false;
      };
      document.body.appendChild(script);
    }
  }, []);

  return (
    <main id="app">
      <div className="intro">
        <h1>
          Sports<span>Code</span>
        </h1>
        <p>Loading games…</p>
      </div>
    </main>
  );
}