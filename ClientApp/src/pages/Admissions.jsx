import React, { useMemo, useState } from "react";
import AdmissionCard from "../components/admissions/AdmissionCard";

export default function Admissions({ records }) {
  const [period, setPeriod] = useState("current"),
    [search, setSearch] = useState(""),
    [type, setType] = useState("all"),
    [programme, setProgramme] = useState("all"),
    [mode, setMode] = useState("all"),
    [verification, setVerification] = useState("all"),
    [gate, setGate] = useState("all"),
    [limit, setLimit] = useState(24);
  const counts = useMemo(
    () =>
      Object.fromEntries(
        ["current", "review", "past", "all"].map((value) => [
          value,
          records.filter((record) => value === "all" || record.period === value).length,
        ]),
      ),
    [records],
  );
  const change = (setter) => (event) => {
    setter(event.target.value);
    setLimit(24);
  };
  const list = records
    .filter(
      (record) =>
        (period === "all" || record.period === period) &&
        record.search.toLowerCase().includes(search.trim().toLowerCase()) &&
        (type === "all" || type === record.type) &&
        (programme === "all" || record.programmes.includes(programme)) &&
        (mode === "all" || record.modes.includes(mode)) &&
        (verification === "all" || (verification === "official") === record.official) &&
        (gate === "all" || (gate === "mentioned") === record.gate),
    )
    .sort((a, b) => {
      const periodOrder = { current: 0, review: 1, past: 2 };
      return (
        periodOrder[a.period] - periodOrder[b.period] ||
        (a.period === "past"
          ? b.sortDate.localeCompare(a.sortDate)
          : a.sortDate.localeCompare(b.sortDate)) ||
        Number(b.official) - Number(a.official)
      );
    });
  return (
    <section className="dashboard-panel">
      <div className="section-head">
        <div>
          <h2>Admission applications</h2>
          <p>
            Applications, deadlines, brochures and eligibility. Verify detected dates
            before applying.
          </p>
        </div>
      </div>
      <div className="notice-period">
        {[
          ["current", "Current & upcoming"],
          ["review", "Needs date review"],
          ["past", "Past applications"],
          ["all", "All applications"],
        ].map(([value, label]) => (
          <button
            key={value}
            aria-pressed={period === value}
            onClick={() => {
              setPeriod(value);
              setLimit(24);
            }}
          >
            {label} <span>{counts[value]}</span>
          </button>
        ))}
      </div>
      <div className="filters">
        <label className="search">
          <span>⌕</span>
          <input
            value={search}
            onChange={change(setSearch)}
            placeholder="Search institute, programme or eligibility…"
          />
        </label>
        <select aria-label="Institute type" value={type} onChange={change(setType)}>
          <option value="all">All institutes</option>
          <option value="IIT">IITs</option>
          <option value="NIT">NITs</option>
        </select>
        <select
          aria-label="Programme"
          value={programme}
          onChange={change(setProgramme)}
        >
          <option value="all">All programmes</option>
          {["PhD", "M.Tech", "MS Research"].map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
        <select aria-label="Mode" value={mode} onChange={change(setMode)}>
          <option value="all">All modes</option>
          {["Full-time", "Part-time", "Sponsored", "External"].map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
        <select
          aria-label="Verification"
          value={verification}
          onChange={change(setVerification)}
        >
          <option value="all">All verification states</option>
          <option value="official">Official feed</option>
          <option value="detected">Auto-detected</option>
        </select>
        <select aria-label="GATE" value={gate} onChange={change(setGate)}>
          <option value="all">GATE: any</option>
          <option value="mentioned">GATE mentioned</option>
          <option value="unclear">GATE status unclear</option>
        </select>
      </div>
      <div className="board-meta">
        {list.length} applications · {list.filter((record) => record.official).length}{" "}
        official feed · {list.filter((record) => !record.official).length} auto-detected
      </div>
      <div className="opportunity-list">
        {list.length ? (
          list
            .slice(0, limit)
            .map((record) => (
              <AdmissionCard
                key={(record.official ? "v" : "c") + record.item.id}
                record={record}
              />
            ))
        ) : (
          <div className="empty">
            No matching applications. Change filters or check Needs date review.
          </div>
        )}
      </div>
      {list.length > limit && (
        <button
          className="btn btn-more"
          onClick={() => setLimit((value) => value + 24)}
        >
          Show more applications
        </button>
      )}
    </section>
  );
}
