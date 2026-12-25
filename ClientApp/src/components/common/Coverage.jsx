import React from "react";

export default function Coverage({ institution, sources }) {
  const linked = sources.filter(
    (source) => source.enabled && source.institution === institution,
  );
  const configured = linked.some(
    (source) =>
      source.scope === "programme-admissions" ||
      source.scope === "structured-admissions" ||
      /official admissions page|department page/i.test(source.type || ""),
  );
  return (
    <span
      className={
        "coverage-label " +
        (configured ? "configured" : linked.length ? "discovery" : "pending")
      }
    >
      {configured
        ? "Programme page linked"
        : linked.length
          ? "Homepage linked"
          : "Setup pending"}
    </span>
  );
}
