import React from "react";

export default function TypeTabs({ type, setType }) {
  return (
    <div className="institute-subtabs" role="group" aria-label="Institute type">
      {["IIT", "NIT"].map((item) => (
        <button
          key={item}
          className={item.toLowerCase() + "-tab"}
          aria-pressed={type === item}
          onClick={() => setType(item)}
        >
          {item}s <span>{item === "IIT" ? 23 : 31}</span>
        </button>
      ))}
    </div>
  );
}
