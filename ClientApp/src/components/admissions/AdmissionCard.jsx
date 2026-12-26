import React from "react";
import Links from "../common/Links";
import { dateFormat, noticeTitle } from "../../utils/admissions";

export default function AdmissionCard({ record }) {
  const candidate = record.item;
  const title =
    candidate.institution +
    " — " +
    (record.programmes.filter(Boolean).join(" / ") || "Admission application") +
    (record.modes.filter(Boolean).length
      ? " (" + record.modes.filter(Boolean).join(" / ") + ")"
      : "");
  return (
    <article className="op-card admission-card">
      <div className="admission-main">
        <div className="op-top">
          <span className="inst-type">{record.type}</span>
          <span
            className={
              "status " +
              (record.period === "past"
                ? "closed"
                : record.period === "current"
                  ? "open"
                  : "upcoming")
            }
          >
            {record.label}
          </span>
          <span className={"period-tag " + (record.official ? "current" : "review")}>
            {record.official ? "Official feed" : "Auto-detected"}
          </span>
        </div>
        <h3>{title}</h3>
        <div className="op-sub notice-title">{noticeTitle(candidate)}</div>
        <div className="chips">
          <span className="chip">
            {record.modes.filter(Boolean).join(" / ") || "Mode not stated"}
          </span>
          <span className="chip">
            {record.gate
              ? "GATE mentioned · verify notice"
              : "GATE requirement not established"}
          </span>
        </div>
      </div>
      <aside className="op-side">
        <div className="deadline-label">APPLICATION DEADLINE</div>
        <div className="deadline">
          {candidate.applicationDeadline
            ? dateFormat(candidate.applicationDeadline)
            : "Check notice"}
        </div>
        <div className="deadline-time">
          {candidate.closed && !candidate.applicationDeadline
            ? "Application period ended"
            : candidate.deadlineStatus === "ambiguous"
              ? "Conflicting deadlines"
              : candidate.usedOcr
                ? "OCR · Verify in notice"
                : candidate.applicationDeadline
                  ? record.official
                    ? "As published by institute"
                    : "Verify in official notice"
                  : "No clear deadline found"}
        </div>
        <Links
          apply={candidate.applyUrl}
          notice={candidate.noticeUrl}
          source={candidate.sourceUrl}
        />
      </aside>
    </article>
  );
}
