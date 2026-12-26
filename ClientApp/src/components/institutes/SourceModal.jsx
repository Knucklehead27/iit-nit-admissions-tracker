import React from "react";
import { alphabetical, dateFormat, safeUrl } from "../../utils/admissions";

export default function SourceModal({ institute, sources, onClose }) {
  if (!institute) return null;
  const links = [...sources].sort(alphabetical);
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="source-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="source-modal-title"
      >
        <header>
          <div>
            <span className="modal-kicker">OFFICIAL ADMISSION LINKS</span>
            <h3 id="source-modal-title">{institute.name}</h3>
            <p>
              {institute.state} · {links.length} source
              {links.length === 1 ? "" : "s"}
            </p>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className="modal-links">
          {links.length ? (
            links.map((source) => (
              <div className="modal-link-row" key={source.id}>
                <div>
                  <a
                    href={safeUrl(source.url) || undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {source.name.startsWith(institute.name + " — ")
                      ? source.name.slice(institute.name.length + 3)
                      : source.name}{" "}
                    ↗
                  </a>
                  <small>
                    {source.type}
                    {source.changed ? " · Page changed" : ""}
                    {source.error ? " · " + source.error : ""}
                  </small>
                </div>
                <span className={"source-state " + (source.status || "")}>
                  {source.status || "pending"}
                  <br />
                  <em>
                    {source.lastChecked
                      ? dateFormat(source.lastChecked, {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "Not checked"}
                  </em>
                </span>
              </div>
            ))
          ) : (
            <div className="empty">No official source is configured yet.</div>
          )}
        </div>
      </section>
    </div>
  );
}
