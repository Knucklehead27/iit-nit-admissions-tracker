import React from "react";
import { safeUrl } from "../../utils/admissions";

export default function Links({ apply, notice, source }) {
  const links = [
    { label: "Apply", url: apply },
    { label: "Notice", url: notice },
    { label: "Source", url: source },
  ];
  return (
    <div className="op-actions">
      {links.map((link, index) =>
        safeUrl(link.url) ? (
          <a
            key={link.label}
            className={"linkbtn" + (!index ? " primary" : "")}
            href={safeUrl(link.url)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {link.label} ↗
          </a>
        ) : (
          <span
            key={link.label}
            className="linkbtn unavailable"
            aria-disabled="true"
            title={link.label + " link not available"}
          >
            {link.label}
          </span>
        ),
      )}
    </div>
  );
}
