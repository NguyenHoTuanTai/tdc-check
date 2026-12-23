import { useEffect, useMemo, useRef, useState } from "react";
import { api, fetchBlobUrl, Page } from "../api";
import {
  HonorCanvasStudent,
  getHonorCanvasSize,
  loadHonorImage,
  renderHonorCanvas,
} from "../honor/canvas-renderer";
import { CanvasPreview } from "../honor/CanvasPreview";
import { ExportPanel } from "../honor/ExportPanel";
import { PublicationHistory } from "../honor/PublicationHistory";
import { StudentPicker } from "../honor/StudentPicker";
import { useExport } from "../honor/useExport";
import { useHonorTemplates } from "../honor/useHonorTemplates";
import { usePublicationHistory } from "../honor/usePublicationHistory";
import { useStudentPhotos } from "../honor/useStudentPhotos";
import {
  academicYearLabel,
  HonorApprovedApplication,
  HONOR_TYPE_LABEL as TYPE_LABEL,
  HonorOverride as Override,
  HonorStudioTitle,
} from "../honor/types";

const PAGE_SIZE = 100;
const sampleStudent: HonorCanvasStudent = {
  mssv: "23211TT3834",
  fullName: "Nguyễn Văn A",
  className: "Lớp 23TT1",
  faculty: "Khoa Công nghệ thông tin",
  awardTitle: "Sinh viên tiêu biểu",
  academicYear: "2026–2027",
  achievementContent: "Thành tích nổi bật trong học tập và hoạt động",
};
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Có lỗi xảy ra.";
const approvedAppsQuery = (titleId: string, page: number, q = "") =>
  `/admin/honors/applications?status=APPROVED&titleId=${encodeURIComponent(titleId)}&page=${page}&limit=${PAGE_SIZE}${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ""}`;

export function HonorStudio() {
  const [tab, setTab] = useState<"studio" | "history">("studio");
  const [titles, setTitles] = useState<HonorStudioTitle[]>([]);
  const [selectedTitleId, setSelectedTitleId] = useState("");
  const [applications, setApplications] = useState<HonorApprovedApplication[]>(
    [],
  );
  const [appTotal, setAppTotal] = useState(0);
  const [appPage, setAppPage] = useState(1);
  const [appCache, setAppCache] = useState<
    Record<string, HonorApprovedApplication>
  >({});
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [format, setFormat] = useState<"PDF" | "PNG" | "JPG">("PDF");
  const [backgroundImage, setBackgroundImage] = useState<
    CanvasImageSource | undefined
  >();
  const [brandLogo, setBrandLogo] = useState<CanvasImageSource | undefined>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const {
    templates,
    selectedTemplateId,
    setSelectedTemplateId,
    selectedTemplate,
  } = useHonorTemplates(setError);
  const history = usePublicationHistory(setError);
  const selectedTitle = useMemo(
    () => titles.find((t) => t.id === selectedTitleId) ?? null,
    [titles, selectedTitleId],
  );
  const selectedApps = useMemo(
    () =>
      selectedIds
        .map((id) => appCache[id])
        .filter((a): a is HonorApprovedApplication => !!a),
    [selectedIds, appCache],
  );
  const {
    profiles,
    photoFiles,
    photoImages,
    sessionPhotoData,
    uploadPhoto,
    clearSessionPhoto,
  } = useStudentPhotos(selectedApps, setError, setMessage);
  const {
    items: publications,
    query: historyQuery,
    format: historyFormat,
    from: historyFrom,
    to: historyTo,
    page: historyPage,
    total: historyTotal,
    loading: historyLoading,
    setPage: setHistoryPage,
    setQuery: setHistoryQuery,
    setFormat: setHistoryFormat,
    setFrom: setHistoryFrom,
    setTo: setHistoryTo,
  } = history;
  const activeCanvasTemplate = selectedTemplate;
  const awardTitle = selectedTitle?.name ?? sampleStudent.awardTitle;
  const academicYear =
    selectedTitle?.academicYearName ?? sampleStudent.academicYear ?? "";
  const canvasStudents = useMemo(() => {
    const rows = selectedApps.map((app): HonorCanvasStudent => {
      const o = overrides[app.id] ?? {};
      return {
        mssv: app.mssv,
        fullName: app.fullName,
        className: app.className,
        faculty: app.facultyName,
        awardTitle: app.titleName,
        academicYear: academicYearLabel(app.academicYearName ?? academicYear),
        achievementContent:
          o.achievementContent !== undefined
            ? o.achievementContent.trim()
            : (app.honorHighlight ?? "").trim(),
      };
    });
    return rows.length
      ? rows
      : [
          {
            ...sampleStudent,
            awardTitle,
            academicYear: academicYearLabel(academicYear),
          },
        ];
  }, [selectedApps, overrides, awardTitle, academicYear]);

  useEffect(() => {
    let cancelled = false;
    loadHonorImage("/brand/cum3logo.png")
      .then((image) => {
        if (!cancelled) setBrandLogo(image);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    let cancelled = false;
    api<HonorStudioTitle[]>("GET", "/admin/honors")
      .then((rows) => {
        if (!cancelled) setTitles(Array.isArray(rows) ? rows : []);
      })
      .catch((e) => !cancelled && setError(errorText(e)));
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!selectedTitleId) {
      setApplications([]);
      setAppTotal(0);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(
      () =>
        api<Page<HonorApprovedApplication>>(
          "GET",
          approvedAppsQuery(selectedTitleId, appPage, query),
        )
          .then((r) => {
            if (!cancelled) {
              setApplications(r.items);
              setAppTotal(r.total);
              setAppCache((c) => ({
                ...c,
                ...Object.fromEntries(r.items.map((x) => [x.id, x])),
              }));
            }
          })
          .catch((e) => !cancelled && setError(errorText(e))),
      180,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selectedTitleId, appPage, query]);
  useEffect(() => {
    let cancelled = false;
    let url = "";
    setBackgroundImage(undefined);
    const template = selectedTemplate;
    if (template?.hasBackground)
      fetchBlobUrl(`/admin/honor-templates/${template.id}/background`)
        .then(async (u) => {
          url = u;
          const img = await loadHonorImage(u);
          if (!cancelled) setBackgroundImage(img);
          else URL.revokeObjectURL(u);
        })
        .catch(() => {});
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [selectedTemplate?.id, selectedTemplate?.hasBackground]);
  useEffect(() => {
    if (!canvasRef.current || !activeCanvasTemplate) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;
    renderHonorCanvas(ctx, activeCanvasTemplate, canvasStudents, {
      background: backgroundImage,
      photos: photoImages,
      logo: brandLogo,
    }).catch((e) => setError(errorText(e)));
  }, [
    activeCanvasTemplate,
    canvasStudents,
    backgroundImage,
    photoImages,
    brandLogo,
  ]);
  function handleTitleChange(nextTitleId: string) {
    setSelectedTitleId(nextTitleId);
    setSelectedIds([]);
    setOverrides({});
    setQuery("");
    setAppPage(1);
    setError("");
  }
  function toggleApplication(app: HonorApprovedApplication) {
    setAppCache((old) => ({ ...old, [app.id]: app }));
    setSelectedIds((old) => {
      if (old.includes(app.id)) return old.filter((x) => x !== app.id);
      if (old.length >= 200) {
        setError("Tối đa 200 sinh viên cho mỗi lần phát hành.");
        return old;
      }
      setError("");
      return [...old, app.id];
    });
  }
  function setOverride(appId: string, key: keyof Override, value: string) {
    setOverrides((old) => ({ ...old, [appId]: { ...old[appId], [key]: value } }));
  }
  const { busy, previewPdf, exportProduct, downloadPublication } = useExport({
    template: selectedTemplate,
    selectedApps,
    students: canvasStudents,
    overrides,
    sessionPhotoData,
    format,
    background: backgroundImage,
    photos: photoImages,
    logo: brandLogo,
    onError: setError,
    onMessage: setMessage,
    onPublished: history.reload,
  });

  const canvasSize = activeCanvasTemplate
    ? getHonorCanvasSize(activeCanvasTemplate.layout)
    : getHonorCanvasSize("PORTRAIT_4_5");
  return (
    <div className="honor-page">
      <div className="honor-heading">
        <div>
          <h1>Studio vinh danh</h1>
          <p className="sub">
            Thiết kế, xem trước và phát hành sản phẩm vinh danh.
          </p>
        </div>
        <nav className="tabs" aria-label="Studio vinh danh">
          <button
            className={tab === "studio" ? "active" : ""}
            onClick={() => setTab("studio")}
          >
            Studio
          </button>
          <button
            className={tab === "history" ? "active" : ""}
            onClick={() => setTab("history")}
          >
            Lịch sử
          </button>
        </nav>
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {message && (
        <div className="notice" role="status">
          {message}
        </div>
      )}

      {tab === "studio" && (
        <>
          <section className="card">
            <div className="honor-studio-controls">
              <label className="field">
                Mẫu đang sử dụng
                <select
                  value={selectedTemplateId}
                  onChange={(e) => setSelectedTemplateId(e.target.value)}
                >
                  <option value="">Chọn mẫu đang hoạt động</option>
                  {templates.map((t) => (
                    <option
                      key={t.id}
                      value={t.id}
                      disabled={t.status !== "ACTIVE"}
                    >
                      {t.name} &#183; {TYPE_LABEL[t.type]}
                      {t.status === "DRAFT" ? " · Nháp" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Danh hiệu
                <select
                  value={selectedTitleId}
                  onChange={(e) => handleTitleChange(e.target.value)}
                >
                  <option value="">Chọn danh hiệu</option>
                  {titles.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                      {t.academicYearName ? ` · ${t.academicYearName}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Năm học
                <input value={selectedTitle?.academicYearName ?? ""} readOnly placeholder="Tự lấy theo danh hiệu" />
              </label>
              <label className="field">
                Định dạng
                <select
                  value={format}
                  onChange={(e) =>
                    setFormat(e.target.value as "PDF" | "PNG" | "JPG")
                  }
                >
                  <option>PDF</option>
                  <option>PNG</option>
                  <option>JPG</option>
                </select>
              </label>
            </div>
          </section>
          <div className="honor-studio-grid">
            <StudentPicker
              hasTitle={!!selectedTitleId}
              applications={applications}
              selectedApps={selectedApps}
              selectedIds={selectedIds}
              profiles={profiles}
              overrides={overrides}
              photoFiles={photoFiles}
              query={query}
              page={appPage}
              total={appTotal}
              pageSize={PAGE_SIZE}
              setQuery={setQuery}
              setPage={setAppPage}
              toggleApplication={toggleApplication}
              setOverride={setOverride}
              onUploadPhoto={uploadPhoto}
              onClearSessionPhoto={clearSessionPhoto}
            />
            <div>
              <CanvasPreview
                canvasRef={canvasRef}
                width={canvasSize.width}
                height={canvasSize.height}
                title="Live preview"
              />
              <ExportPanel
                busy={busy}
                hasSelection={selectedIds.length > 0}
                hasTemplate={!!selectedTemplate}
                format={format}
                onPreview={previewPdf}
                onExport={exportProduct}
              />
            </div>
          </div>
        </>
      )}

      {tab === "history" && (
        <PublicationHistory
          publications={publications}
          loading={historyLoading}
          query={historyQuery}
          format={historyFormat}
          from={historyFrom}
          to={historyTo}
          page={historyPage}
          total={historyTotal}
          onQuery={setHistoryQuery}
          onFormat={setHistoryFormat}
          onFrom={setHistoryFrom}
          onTo={setHistoryTo}
          onPage={setHistoryPage}
          onDownload={downloadPublication}
        />
      )}
    </div>
  );
}
