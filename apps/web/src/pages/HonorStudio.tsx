import { useEffect, useMemo, useRef, useState } from "react";
import { api, fetchBlobUrl, Page, StudentItem } from "../api";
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
  HONOR_TYPE_LABEL as TYPE_LABEL,
  HonorOverride as Override,
} from "../honor/types";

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
const pageQuery = (q = "") =>
  `/admin/students?page=1&limit=100${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ""}`;

export function HonorStudio() {
  const [tab, setTab] = useState<"studio" | "history">("studio");
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [studentCache, setStudentCache] = useState<Record<string, StudentItem>>(
    {},
  );
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [academicYear, setAcademicYear] = useState("2026-2027");
  const [awardTitle, setAwardTitle] = useState("Sinh viên tiêu biểu");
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
  const { profiles, photoFiles, photoImages, uploadPhoto } = useStudentPhotos(
    selectedIds,
    overrides,
    setError,
    setMessage,
  );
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
  const selectedStudents = useMemo(
    () =>
      selectedIds
        .map((id) => studentCache[id])
        .filter((s): s is StudentItem => !!s),
    [selectedIds, studentCache],
  );
  const canvasStudents = useMemo(() => {
    const rows = selectedStudents.map((s): HonorCanvasStudent => {
      const o = overrides[s.mssv] ?? {};
      const p = profiles[s.mssv];
      return {
        mssv: s.mssv,
        fullName: o.fullName?.trim() || s.fullName,
        className: o.className?.trim() || p?.className || "",
        faculty: o.faculty?.trim() || s.faculty?.name || "",
        awardTitle: o.awardTitle?.trim() || awardTitle,
        academicYear: academicYearLabel(academicYear),
        achievementContent:
          o.achievementContent?.trim() || "Thành tích tiêu biểu",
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
  }, [selectedStudents, overrides, profiles, awardTitle, academicYear]);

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
    const timer = setTimeout(
      () =>
        api<Page<StudentItem>>("GET", pageQuery(query))
          .then((r) => {
            if (!cancelled) {
              setStudents(r.items);
              setStudentCache((s) => ({
                ...s,
                ...Object.fromEntries(r.items.map((x) => [x.mssv, x])),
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
  }, [query]);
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
  function toggleStudent(student: StudentItem) {
    setStudentCache((old) => ({ ...old, [student.mssv]: student }));
    setSelectedIds((old) => {
      if (old.includes(student.mssv))
        return old.filter((x) => x !== student.mssv);
      if (old.length >= 200) {
        setError("Tối đa 200 sinh viên cho mỗi lần phát hành.");
        return old;
      }
      setError("");
      return [...old, student.mssv];
    });
  }
  function setOverride(mssv: string, key: keyof Override, value: string) {
    setOverrides((old) => ({ ...old, [mssv]: { ...old[mssv], [key]: value } }));
  }
  const { busy, previewPdf, exportProduct, downloadPublication } = useExport({
    template: selectedTemplate,
    selectedIds,
    students: canvasStudents,
    overrides,
    academicYear,
    awardTitle,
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
                Năm học
                <input
                  value={academicYear}
                  maxLength={20}
                  onChange={(e) => setAcademicYear(e.target.value)}
                />
              </label>
              <label className="field">
                Danh hiệu
                <input
                  value={awardTitle}
                  maxLength={150}
                  onChange={(e) => setAwardTitle(e.target.value)}
                />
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
              students={students}
              selectedStudents={selectedStudents}
              selectedIds={selectedIds}
              profiles={profiles}
              overrides={overrides}
              photoFiles={photoFiles}
              query={query}
              setQuery={setQuery}
              toggleStudent={toggleStudent}
              setOverride={setOverride}
              onUploadPhoto={uploadPhoto}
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
