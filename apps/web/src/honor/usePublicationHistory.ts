import { useCallback, useEffect, useState } from "react";
import { api, Page } from "../api";
import { HonorPublication } from "./types";

export function usePublicationHistory(onError: (message: string) => void) {
  const [items, setItems] = useState<HonorPublication[]>([]);
  const [query, setQueryValue] = useState("");
  const [format, setFormatValue] = useState("");
  const [from, setFromValue] = useState("");
  const [to, setToValue] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page), limit: "20" });
    if (query.trim()) params.set("q", query.trim());
    if (format) params.set("format", format);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    setLoading(true);
    try {
      const result = await api<Page<HonorPublication>>(
        "GET",
        `/honor-publications?${params}`,
      );
      setItems(result.items);
      setTotal(result.total);
    } finally {
      setLoading(false);
    }
  }, [format, from, page, query, to]);

  useEffect(() => {
    reload().catch((error: unknown) =>
      onError(
        error instanceof Error
          ? error.message
          : "Could not load publication history.",
      ),
    );
  }, [onError, reload]);
  useEffect(() => {
    const refresh = () => {
      reload().catch((error: unknown) =>
        onError(
          error instanceof Error
            ? error.message
            : "Could not load publication history.",
        ),
      );
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [onError, reload]);

  const updateFilter =
    <T>(setValue: (value: T) => void) =>
    (value: T) => {
      setPage(1);
      setValue(value);
    };

  return {
    items,
    query,
    format,
    from,
    to,
    page,
    total,
    loading,
    reload,
    setPage,
    setQuery: updateFilter(setQueryValue),
    setFormat: updateFilter(setFormatValue),
    setFrom: updateFilter(setFromValue),
    setTo: updateFilter(setToValue),
  };
}
