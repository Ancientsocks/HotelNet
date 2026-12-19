import { useCallback, useEffect, useState } from "react";
import { Layout, type PageId } from "./components/Layout";
import { NetworkProvider } from "./state/NetworkContext";
import { ToastProvider } from "./state/ToastContext";
import { DashboardPage } from "./pages/DashboardPage";
import { TopologyPage } from "./pages/TopologyPage";
import { DevicesPage } from "./pages/DevicesPage";
import { WifiPage } from "./pages/WifiPage";
import { CastingPage } from "./pages/CastingPage";
import { TroubleshootingPage } from "./pages/TroubleshootingPage";
import { ScenariosPage } from "./pages/ScenariosPage";
import { LearningPage } from "./pages/LearningPage";
import { NetworkControlsPage } from "./pages/NetworkControlsPage";
import { LogsPage } from "./pages/LogsPage";

const PAGE_STORAGE_KEY = "hotelnet.page";
const THEME_STORAGE_KEY = "hotelnet.theme";

const VALID_PAGES: PageId[] = [
  "dashboard",
  "topology",
  "devices",
  "wifi",
  "casting",
  "troubleshooting",
  "scenarios",
  "learning",
  "controls",
  "logs",
];

function initialPage(): PageId {
  try {
    const stored = window.localStorage.getItem(PAGE_STORAGE_KEY);
    if (stored && (VALID_PAGES as string[]).includes(stored)) return stored as PageId;
  } catch {
    // localStorage can be blocked (for example private browsing). Fall back to the dashboard.
  }
  return "dashboard";
}

function initialDark(): boolean {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "dark") return true;
    if (stored === "light") return false;
  } catch {
    // ignore storage errors
  }
  try {
    return typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

export default function App() {
  const [page, setPage] = useState<PageId>(initialPage);
  const [dark, setDark] = useState<boolean>(initialDark);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  }, [dark]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PAGE_STORAGE_KEY, page);
    } catch {
      // ignore storage errors
    }
  }, [page]);

  const navigate = useCallback((next: PageId) => {
    setPage(next);
  }, []);

  let content;
  switch (page) {
    case "topology":
      content = <TopologyPage />;
      break;
    case "devices":
      content = <DevicesPage />;
      break;
    case "wifi":
      content = <WifiPage onNavigate={navigate} />;
      break;
    case "casting":
      content = <CastingPage onNavigate={navigate} />;
      break;
    case "troubleshooting":
      content = <TroubleshootingPage />;
      break;
    case "scenarios":
      content = <ScenariosPage />;
      break;
    case "learning":
      content = <LearningPage />;
      break;
    case "controls":
      content = <NetworkControlsPage onNavigate={navigate} />;
      break;
    case "logs":
      content = <LogsPage onNavigate={navigate} />;
      break;
    case "dashboard":
    default:
      content = <DashboardPage onNavigate={navigate} />;
      break;
  }

  return (
    <NetworkProvider>
      <ToastProvider>
        <Layout page={page} onNavigate={navigate} dark={dark} onToggleDark={() => setDark((value) => !value)}>
          {content}
        </Layout>
      </ToastProvider>
    </NetworkProvider>
  );
}
