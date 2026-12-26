import React, { useState } from "react";
import Coverage from "../components/common/Coverage";
import TypeTabs from "../components/common/TypeTabs";
import SourceModal from "../components/institutes/SourceModal";
import { alphabetical } from "../utils/admissions";

export default function Institutes({ institutes, sources }) {
  const [type, setType] = useState("IIT"),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState(null),
    enabled = sources.filter((source) => source.enabled);
  const list = institutes
    .filter(
      (institute) =>
        institute.type === type &&
        (institute.name + " " + institute.state)
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort(alphabetical);
  return (
    <section className="dashboard-panel">
      <div className="section-head">
        <div>
          <h2>Institute sources</h2>
          <p>Click any institute to view all of its official admission links.</p>
        </div>
        <input
          className="directory-search"
          aria-label="Find an institute"
          placeholder="Find an institute…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <TypeTabs type={type} setType={setType} />
      <aside className="coverage-guide">
        <strong>How to read coverage</strong>
        <div>
          <span className="coverage-label configured">Programme page linked</span>
          <span>A dedicated official admission page is configured.</span>
        </div>
        <div>
          <span className="coverage-label discovery">Homepage linked</span>
          <span>
            Only the official homepage is monitored; admission-page coverage still needs
            confirmation.
          </span>
        </div>
        <div>
          <span className="coverage-label pending">Setup pending</span>
          <span>No enabled official source is configured yet.</span>
        </div>
      </aside>
      <div className={"directory institute-cards " + type.toLowerCase() + "-theme"}>
        {list.map((institute) => {
          const linked = enabled.filter(
            (source) => source.institution === institute.name,
          );
          return (
            <button
              className="directory-item institute-card"
              key={institute.name}
              onClick={() => setSelected({ institute, sources: linked })}
            >
              <span className="inst-type">{institute.type}</span>
              <div className="directory-main">
                <span className="directory-name">{institute.name}</span>
                <span className="directory-state">{institute.state}</span>
              </div>
              <div className="directory-pending">
                <Coverage institution={institute.name} sources={sources} />
                <span className="source-count">
                  {linked.length} official link{linked.length === 1 ? "" : "s"} · View
                  details →
                </span>
              </div>
            </button>
          );
        })}
      </div>
      <SourceModal
        institute={selected?.institute}
        sources={selected?.sources || []}
        onClose={() => setSelected(null)}
      />
    </section>
  );
}
