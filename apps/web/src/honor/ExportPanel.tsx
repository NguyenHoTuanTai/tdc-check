type ExportPanelProps = {
  busy: boolean;
  hasSelection: boolean;
  hasTemplate: boolean;
  format: "PDF" | "PNG" | "JPG";
  onPreview: () => void;
  onExport: () => void;
};

export function ExportPanel({
  busy,
  hasSelection,
  hasTemplate,
  format,
  onPreview,
  onExport,
}: ExportPanelProps) {
  return (
    <section className="card honor-export-actions">
      <div className="row">
        <button
          className="btn"
          disabled={busy || !hasSelection || !hasTemplate}
          onClick={onPreview}
        >
          Xem PDF
        </button>
        <button
          className="btn primary"
          disabled={busy || !hasSelection || !hasTemplate}
          onClick={onExport}
        >
          {busy ? "Đang xuất…" : `Xuất ${format}`}
        </button>
      </div>
      <p className="sub">
        Canvas xuất ảnh 2K–4K. PDF dùng dữ liệu và mẫu đã chọn, hỗ trợ nhiều
        trang.
      </p>
    </section>
  );
}
