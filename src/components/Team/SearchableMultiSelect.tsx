"use client";

import { useMemo, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { normalizeSearch } from "../../../shared/team-options.js";

export interface SelectOptionItem {
  id: string;
  label: string;
  subtitle?: string;
  group?: string;
}

export default function SearchableMultiSelect({
  label,
  hint,
  options,
  selected,
  onChange,
  placeholder = "ابحث للاختيار…",
  emptyText = "لا توجد خيارات مطابقة.",
  quickGroups,
}: {
  label: string;
  hint?: string;
  options: SelectOptionItem[];
  selected: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  emptyText?: string;
  quickGroups?: { title: string; ids: string[] }[];
}) {
  const [query, setQuery] = useState("");
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const optionById = useMemo(() => new Map(options.map((o) => [o.id, o])), [options]);

  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return options;
    return options.filter((o) => normalizeSearch([o.label, o.subtitle || "", o.group || ""].join(" ")).includes(q));
  }, [options, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, SelectOptionItem[]>();
    for (const o of filtered) {
      const g = o.group || "";
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(o);
    }
    return [...map.entries()];
  }, [filtered]);

  function toggle(id: string) {
    if (selectedSet.has(id)) onChange(selected.filter((x) => x !== id));
    else onChange([...selected, id]);
  }

  return (
    <div className="border border-[var(--line)] rounded-2xl p-4 bg-[#fff6]" dir="rtl">
      <div className="platform-row mb-2">
        <div>
          <strong className="text-sm text-[#350E15] block">{label}</strong>
          {hint && <small className="platform-muted block">{hint}</small>}
        </div>
        {selected.length > 0 && (
          <button type="button" className="team-text-button" onClick={() => onChange([])}>
            إلغاء التحديد ({selected.length.toLocaleString("ar-EG")})
          </button>
        )}
      </div>

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {selected.map((id) => {
            const opt = optionById.get(id);
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#75202612] border border-[#75202630] text-[#752026] text-xs font-medium max-w-full"
              >
                <span className="truncate">{opt?.label || id}</span>
                <button
                  type="button"
                  aria-label={`إزالة ${opt?.label || id}`}
                  onClick={() => toggle(id)}
                  className="hover:text-[#350E15] shrink-0"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {quickGroups && quickGroups.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {quickGroups.map((g) => (
            <button
              key={g.title}
              type="button"
              className="px-2.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--bg-base)] text-xs text-[#350E15] hover:border-[#752026] transition-colors"
              onClick={() => onChange([...new Set([...selected, ...g.ids])])}
            >
              + {g.title}
            </button>
          ))}
        </div>
      )}

      <label className="team-search mb-2" style={{ minHeight: 40 }}>
        <span className="sr-only">{placeholder}</span>
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          style={{ height: 38 }}
        />
      </label>

      <div className="max-h-56 overflow-y-auto overscroll-contain border border-[var(--line)] rounded-xl bg-[var(--bg-base)] p-2 space-y-2">
        {grouped.length === 0 ? (
          <p className="platform-muted text-center py-3 m-0">{emptyText}</p>
        ) : (
          grouped.map(([groupName, items]) => (
            <div key={groupName || "__default"}>
              {groupName && (
                <div className="px-2.5 py-1 rounded-lg bg-[#f2e9e2] text-[#752026] text-xs font-bold mb-1">
                  {groupName}
                </div>
              )}
              <div className="grid gap-1 sm:grid-cols-2">
                {items.map((item) => {
                  const isSelected = selectedSet.has(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggle(item.id)}
                      className={`flex items-center justify-between gap-2 text-right px-3 py-2 rounded-lg text-xs transition-colors min-w-0 ${
                        isSelected
                          ? "bg-[#75202612] text-[#752026] font-semibold border border-[#75202635]"
                          : "hover:bg-[#75202608] text-[#350E15] border border-transparent"
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate">{item.label}</span>
                        {item.subtitle && (
                          <span className="block text-[11px] text-[var(--text-muted)] truncate font-normal">
                            {item.subtitle}
                          </span>
                        )}
                      </span>
                      {isSelected && <Check size={14} className="shrink-0 text-[#752026]" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
