import type {
  HonorApprovedApplication,
  HonorOverride,
  HonorStudentProfile,
} from "./types";

type StudentPickerProps = {
  hasTitle: boolean;
  applications: HonorApprovedApplication[];
  selectedApps: HonorApprovedApplication[];
  selectedIds: string[];
  profiles: Record<string, HonorStudentProfile>;
  overrides: Record<string, HonorOverride>;
  photoFiles: Record<string, File>;
  query: string;
  page: number;
  total: number;
  pageSize: number;
  setQuery: (query: string) => void;
  setPage: (page: number) => void;
  toggleApplication: (app: HonorApprovedApplication) => void;
  setOverride: (appId: string, key: keyof HonorOverride, value: string) => void;
  onUploadPhoto: (mssv: string, file?: File) => Promise<void>;
  onClearSessionPhoto: (mssv: string) => void;
};

export function StudentPicker({
  hasTitle,
  applications,
  selectedApps,
  selectedIds,
  profiles,
  overrides,
  photoFiles,
  query,
  page,
  total,
  pageSize,
  setQuery,
  setPage,
  toggleApplication,
  setOverride,
  onUploadPhoto,
  onClearSessionPhoto,
}: StudentPickerProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <section className="card">
      <h2>Chọn sinh viên đã đạt</h2>
      {!hasTitle ? (
        <p className="sub">Vui lòng chọn danh hiệu trước để xem danh sách hồ sơ ĐẠT.</p>
      ) : (
        <>
          <input
            className="honor-search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo MSSV, họ tên hoặc lớp"
          />
          <p className="sub">
            Tìm thấy {total} hồ sơ đã đạt{totalPages > 1 ? ` · Trang ${page}/${totalPages}` : ""}
          </p>
          <div className="honor-student-results">
            {applications.map((app) => (
              <label className="honor-student-option" key={app.id}>
                <input
                  type="checkbox"
                  checked={selectedIds.includes(app.id)}
                  onChange={() => toggleApplication(app)}
                />
                <span>
                  <b>{app.fullName}</b>
                  <small>
                    {app.mssv} · {app.className} · {app.facultyName}
                  </small>
                </span>
              </label>
            ))}
            {applications.length === 0 && (
              <p className="sub">Không tìm thấy hồ sơ đã đạt phù hợp.</p>
            )}
          </div>
          {totalPages > 1 && (
            <div className="row" style={{ marginTop: 8, justifyContent: "space-between" }}>
              <button
                type="button"
                className="btn"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Trang trước
              </button>
              <span className="sub">
                Trang {page} / {totalPages}
              </span>
              <button
                type="button"
                className="btn"
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
              >
                Trang sau
              </button>
            </div>
          )}
        </>
      )}
      <div className="honor-selected-list">
        <h3>Thông tin trước khi xuất ({selectedIds.length})</h3>
        {selectedApps.map((app) => {
          const o = overrides[app.id] ?? {};
          const achievementValue =
            o.achievementContent !== undefined
              ? o.achievementContent
              : (app.honorHighlight ?? "");
          const hasStoredPhoto = Boolean(
            app.hasPortrait || profiles[app.mssv]?.hasPhoto,
          );
          return (
            <details key={app.id} className="honor-student-edit">
              <summary>
                {app.fullName} · {app.mssv}
              </summary>
              <p className="sub" style={{ marginTop: 4 }}>
                <b>Lớp:</b> {app.className} · <b>Khoa:</b> {app.facultyName}
                <br />
                <b>Danh hiệu:</b> {app.titleName}
                {app.academicYearName ? ` · Năm học ${app.academicYearName}` : ""}
              </p>
              <label className="field">
                Nội dung vinh danh (có thể chỉnh trước khi xuất)
                <textarea
                  value={achievementValue}
                  placeholder="Nội dung vinh danh nổi bật"
                  onChange={(e) =>
                    setOverride(app.id, "achievementContent", e.target.value)
                  }
                />
              </label>
              <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
                <label className="btn honor-upload-photo">
                  {photoFiles[app.mssv]
                    ? "Đổi ảnh cho lần xuất này"
                    : "Tải ảnh cho lần xuất này"}
                  <input
                    hidden
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={(event) => {
                      void onUploadPhoto(app.mssv, event.target.files?.[0]);
                      event.target.value = "";
                    }}
                  />
                </label>
                {photoFiles[app.mssv] && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => onClearSessionPhoto(app.mssv)}
                  >
                    Bỏ ảnh mới
                  </button>
                )}
              </div>
              {photoFiles[app.mssv] ? (
                <span className="badge">Dùng ảnh tải lên lần này</span>
              ) : hasStoredPhoto ? (
                <span className="badge">Có ảnh trong hồ sơ</span>
              ) : null}
            </details>
          );
        })}
      </div>
    </section>
  );
}
