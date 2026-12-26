export const dateFormat = (
  value,
  options = { day: "2-digit", month: "short", year: "numeric" },
) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        ...options,
      }).format(new Date(value))
    : "Not announced";
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const safeUrl = (url) => {
  try {
    const value = new URL(url);
    return ["http:", "https:"].includes(value.protocol) &&
      !value.username &&
      !value.password
      ? value.href
      : null;
  } catch {
    return null;
  }
};
export const alphabetical = (a, b) =>
  a.name.localeCompare(b.name, "en-IN", {
    sensitivity: "base",
    ignorePunctuation: true,
  });
const instituteType = (candidate, institutes) =>
  institutes.find((i) => i.name === candidate.institution)?.type ||
  (/\bIIT\b/i.test(candidate.institution) ? "IIT" : "NIT");
export function applicationTiming(candidate) {
  const deadline = candidate.applicationDeadline || "";
  if (candidate.closed || (deadline && deadline < today()))
    return { period: "past", label: "Closed", sortDate: deadline };
  if (candidate.stale) return { period: "review", label: "Stale notice", sortDate: "" };
  if (!deadline)
    return {
      period: "review",
      label:
        candidate.deadlineStatus === "ambiguous"
          ? "Conflicting dates"
          : "Deadline unclear",
      sortDate: "",
    };
  return {
    period: "current",
    label: candidate.officialFeed ? "Open" : "Deadline detected",
    sortDate: deadline,
  };
}
export function applicationRecords(admissions, institutes) {
  return admissions.map((item) => ({
    item,
    official: !!item.officialFeed,
    ...applicationTiming(item),
    period: item.period || applicationTiming(item).period,
    programmes: item.programmes || [],
    modes: item.modes || [],
    type: instituteType(item, institutes),
    search: [
      item.institution,
      item.title,
      ...(item.programmes || []),
      ...(item.modes || []),
      item.searchText || "",
    ].join(" "),
    gate: !!item.gateMentioned,
  }));
}
export function noticeTitle(candidate) {
  const title = candidate.title
    .replace(
      /\s*[(\[]?(?:last date(?: for (?:online )?applications?)?|application deadline|apply by)\s*[:–-]?\s*(?:\d{1,2}(?:st|nd|rd|th)?[\s./-]+(?:[a-z]+|\d{1,2})[,\s./-]+20\d{2}|20\d{2}-\d{2}-\d{2})[.)\]\s]*$/i,
      "",
    )
    .trim();
  return title || "Admission application";
}
