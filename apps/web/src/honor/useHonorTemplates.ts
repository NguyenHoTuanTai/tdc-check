import { useCallback, useEffect, useMemo, useState } from "react";
import { api, Page } from "../api";
import { HonorTemplate } from "./types";

const TEMPLATE_PATH = "/admin/honor-templates?page=1&limit=100";

export function useHonorTemplates(onError: (message: string) => void) {
  const [templates, setTemplates] = useState<HonorTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const activeTemplates = useMemo(
    () => templates.filter((template) => template.status === "ACTIVE"),
    [templates],
  );
  const selectedTemplate = useMemo(
    () =>
      activeTemplates.find((template) => template.id === selectedTemplateId) ??
      null,
    [activeTemplates, selectedTemplateId],
  );

  const reload = useCallback(async () => {
    const page = await api<Page<HonorTemplate>>("GET", TEMPLATE_PATH);
    setTemplates(page.items);
    setSelectedTemplateId((current) =>
      page.items.some(
        (template) => template.id === current && template.status === "ACTIVE",
      )
        ? current
        : (page.items.find((template) => template.status === "ACTIVE")?.id ??
          ""),
    );
  }, []);

  useEffect(() => {
    reload().catch((error: unknown) =>
      onError(
        error instanceof Error ? error.message : "Could not load templates.",
      ),
    );
  }, [onError, reload]);
  useEffect(() => {
    const refresh = () => {
      reload().catch((error: unknown) =>
        onError(
          error instanceof Error ? error.message : "Could not load templates.",
        ),
      );
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [onError, reload]);

  return {
    templates,
    activeTemplates,
    selectedTemplate,
    selectedTemplateId,
    setSelectedTemplateId,
    reload,
  };
}
