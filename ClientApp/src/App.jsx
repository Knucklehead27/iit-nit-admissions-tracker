import React, { useEffect, useMemo, useState } from "react";
import Admissions from "./pages/Admissions";
import Institutes from "./pages/Institutes";
import { applicationRecords } from "./utils/admissions";

const tabs = ["admissions", "institutes"];
const initialTab = () =>
  tabs.includes(location.hash.slice(1)) ? location.hash.slice(1) : "admissions";

export default function App() {
  const [data, setData] = useState({
      admissions: [],
      institutes: [],
      sources: [],
    }),
    [tab, setTab] = useState(initialTab),
    [status, setStatus] = useState("Connecting"),
    [refresh, setRefresh] = useState("↻ Check official pages"),
    [busy, setBusy] = useState(false),
    [dark, setDark] = useState(
      () => localStorage.getItem("admissions-theme") === "dark",
    );
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("admissions-theme", dark ? "dark" : "light");
  }, [dark]);
  const load = async () => {
    try {
      const keys = ["admissions", "institutes", "sources"];
      const values = await Promise.all(
        keys.map(async (key) => {
          const response = await fetch("/api/" + key, { cache: "no-store" });
          if (!response.ok) throw Error(key);
          return response.json();
        }),
      );
      setData(Object.fromEntries(keys.map((key, index) => [key, values[index]])));
      setStatus("Connected");
    } catch {
      setStatus("API offline");
    }
  };
  useEffect(() => {
    load();
    const interval = setInterval(load, 60000);
    const change = () => setTab(initialTab());
    window.addEventListener("hashchange", change);
    return () => {
      clearInterval(interval);
      window.removeEventListener("hashchange", change);
    };
  }, []);
  const records = useMemo(
    () => applicationRecords(data.admissions, data.institutes),
    [data],
  );
  async function scan() {
    setBusy(true);
    try {
      const response = await fetch("/api/refresh", { method: "POST" });
      const result = await response.json();
      setRefresh(result.message || "Scan requested");
      setTimeout(load, 4000);
    } catch {
      setRefresh("Could not start scan");
    } finally {
      setTimeout(() => {
        setBusy(false);
        setRefresh("↻ Check official pages");
      }, 6000);
    }
  }
  return (
    <>
      <header className="topbar">
        <a className="brand" href="/">
          <span className="brandmark">A</span>
          <span>
            ADMISSIONS<span className="brandlight"> / TRACKER</span>
          </span>
        </a>
        <div className="top-actions">
          <span className="live-dot">● {status}</span>
          <button
            className={"theme-toggle " + (dark ? "theme-toggle-dark" : "")}
            type="button"
            onClick={() => setDark((value) => !value)}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {dark ? "☀ Light" : "☾ Dark"}
          </button>
          <button className="btn btn-outline" disabled={busy} onClick={scan}>
            {refresh}
          </button>
        </div>
      </header>
      <main className="wrap">
        <section className="dashboard-heading">
          <div>
            <h1>IIT & NIT Admissions Tracker</h1>
            <p>M.Tech, PhD and MS Research applications</p>
          </div>
        </section>
        <nav className="dashboard-nav" aria-label="Dashboard sections">
          {tabs.map((item) => (
            <a
              key={item}
              href={"#" + item}
              aria-current={tab === item ? "page" : undefined}
            >
              {item[0].toUpperCase() + item.slice(1)}
              {item === "admissions" && (
                <span className="nav-count">
                  {records.filter((record) => record.period === "current").length}
                </span>
              )}
            </a>
          ))}
        </nav>
        {status === "API offline" && (
          <div className="empty">Could not load latest data. Refresh the page.</div>
        )}
        {tab === "admissions" ? (
          <Admissions records={records} />
        ) : (
          <Institutes sources={data.sources} institutes={data.institutes} />
        )}
        <footer>
          <span>Admissions Tracker · Independent information dashboard</span>
          <span>Not affiliated with IITs, NITs or the Ministry of Education.</span>
        </footer>
      </main>
    </>
  );
}
