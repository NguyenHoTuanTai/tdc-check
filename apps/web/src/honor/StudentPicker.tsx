import type { StudentItem } from "../api";
import type { HonorOverride, HonorStudentProfile } from "./types";

type StudentPickerProps = {
  students: StudentItem[];
  selectedStudents: StudentItem[];
  selectedIds: string[];
  profiles: Record<string, HonorStudentProfile>;
  overrides: Record<string, HonorOverride>;
  photoFiles: Record<string, File>;
  query: string;
  setQuery: (query: string) => void;
  toggleStudent: (student: StudentItem) => void;
  setOverride: (mssv: string, key: keyof HonorOverride, value: string) => void;
  onUploadPhoto: (mssv: string, file?: File) => Promise<void>;
};

export function StudentPicker({
  students,
  selectedStudents,
  selectedIds,
  profiles,
  overrides,
  photoFiles,
  query,
  setQuery,
  toggleStudent,
  setOverride,
  onUploadPhoto,
}: StudentPickerProps) {
  return (
    <section className="card">
      <h2>Chọn sinh viên</h2>
      <input
        className="honor-search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Tìm theo MSSV hoặc họ tên"
      />
      <div className="honor-student-results">
        {students.map((s) => (
          <label className="honor-student-option" key={s.mssv}>
            <input
              type="checkbox"
              checked={selectedIds.includes(s.mssv)}
              onChange={() => toggleStudent(s)}
            />
            <span>
              <b>{s.fullName}</b>
              <small>
                {s.mssv} · {s.faculty?.name ?? "Chưa rõ khoa"}
              </small>
            </span>
          </label>
        ))}
        {students.length === 0 && (
          <p className="sub">Không tìm thấy sinh viên.</p>
        )}
      </div>
      <div className="honor-selected-list">
        <h3>Thông tin trước khi xuất ({selectedIds.length})</h3>
        {selectedStudents.map((s) => {
          const o = overrides[s.mssv] ?? {};
          return (
            <details key={s.mssv} className="honor-student-edit">
              <summary>
                {s.fullName} · {s.mssv}
              </summary>
              <label className="field">
                Họ tên
                <input
                  value={o.fullName ?? ""}
                  placeholder={s.fullName}
                  onChange={(e) =>
                    setOverride(s.mssv, "fullName", e.target.value)
                  }
                />
              </label>
              <label className="field">
                Lớp
                <input
                  value={o.className ?? profiles[s.mssv]?.className ?? ""}
                  placeholder="Lớp"
                  onChange={(e) =>
                    setOverride(s.mssv, "className", e.target.value)
                  }
                />
              </label>
              <label className="field">
                Khoa/đơn vị
                <input
                  value={o.faculty ?? ""}
                  placeholder={s.faculty?.name ?? "Khoa"}
                  onChange={(e) =>
                    setOverride(s.mssv, "faculty", e.target.value)
                  }
                />
              </label>
              <label className="field">
                Thành tích
                <textarea
                  value={o.achievementContent ?? ""}
                  onChange={(e) =>
                    setOverride(s.mssv, "achievementContent", e.target.value)
                  }
                />
              </label>
              <label className="btn honor-upload-photo">
                {photoFiles[s.mssv] ? "Đổi ảnh chân dung" : "Tải ảnh chân dung"}
                <input
                  hidden
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={(event) => {
                    void onUploadPhoto(s.mssv, event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
              </label>
              {profiles[s.mssv]?.hasPhoto && (
                <span className="badge">Có ảnh trong hồ sơ</span>
              )}
            </details>
          );
        })}
      </div>
    </section>
  );
}
