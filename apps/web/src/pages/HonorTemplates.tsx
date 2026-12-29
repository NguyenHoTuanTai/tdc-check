// Quan ly mau thiet ke vinh danh dung chung (CN 4.1). Trang nay goi API /admin/honor-templates; chi QTV truong.
import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { api, ApiError, fetchBlobUrl, Page, qs, uploadFile } from "../api";
import { Pagination } from "../components/Pagination";
import { ReasonDialog } from "../components/ReasonDialog";
import {
  HonorConfig,
  HonorData,
  HonorLayout,
  HonorPhotoField,
  HonorTextField,
  blankConfig,
  SAMPLE,
} from "../honorArt";
import {
  getHonorCanvasSize,
  HonorCanvasStudent,
  HonorCanvasTemplate,
  loadHonorImage,
  renderHonorCanvas,
} from "../honor/canvas-renderer";

type TType = "CERTIFICATE" | "AVATAR_FRAME" | "BANNER" | "ROSTER_POSTER";
type TStatus = "DRAFT" | "ACTIVE";
type TextKey =
  | "awardTitle"
  | "fullName"
  | "className"
  | "faculty"
  | "achievementContent"
  | "academicYear";

interface Template {
  id: string;
  name: string;
  type: TType;
  layout: HonorLayout;
  status: TStatus;
  hasBackground: boolean;
  config: HonorConfig;
}

function normalizeBox<T extends { x: number; y: number; w: number; h: number }>(
  box: T,
): T {
  const bound = (value: number, min: number, max: number, fallback: number) => {
    const valid = Number.isFinite(value) ? value : fallback;
    return Math.round(Math.min(Math.max(valid, min), max) * 10_000) / 10_000;
  };
  const x = bound(box.x, 0, 0.99, 0.1);
  const y = bound(box.y, 0, 0.99, 0.1);
  const w = bound(box.w, 0.01, 1 - x, 0.8);
  const h = bound(box.h, 0.01, 1 - y, 0.08);
  const normalized = { ...box, x, y, w, h };
  if ("fontSize" in normalized)
    normalized.fontSize = bound(normalized.fontSize as number, 1, 20, 4);
  return normalized;
}

function normalizeConfig(config: HonorConfig): HonorConfig {
  const next = structuredClone(config);
  next.fields = Object.fromEntries(
    Object.entries(next.fields).map(([key, field]) => [
      key,
      field ? normalizeBox(field) : field,
    ]),
  ) as HonorConfig["fields"];
  next.signature.box = normalizeBox(
    next.signature.box ?? { x: 0.25, y: 0.89, w: 0.5, h: 0.07 },
  );
  return next;
}

const TYPES: Record<TType, string> = {
  CERTIFICATE: "Giấy chứng nhận",
  AVATAR_FRAME: "Khung ảnh tuyên dương",
  BANNER: "Banner vinh danh",
  ROSTER_POSTER: "Danh sách vinh danh",
};
const LAYOUTS: Record<HonorLayout, string> = {
  PORTRAIT_4_5: "Chân dung 4:5",
  SQUARE_1_1: "Vuông 1:1",
  LANDSCAPE_16_9: "Ngang 16:9",
  A4_PRINT: "A4 in ấn",
  PORTRAIT_3_4: "Chân dung 3:4",
  LANDSCAPE_BANNER: "Banner ngang ~1.9:1",
};
const TEXT_ROWS: Array<{ key: TextKey; label: string }> = [
  { key: "awardTitle", label: "Danh hiệu" },
  { key: "fullName", label: "Họ và tên" },
  { key: "className", label: "MSSV · Lớp" },
  { key: "faculty", label: "Khoa / Đoàn - Hội" },
  { key: "achievementContent", label: "Nội dung vinh danh" },
  { key: "academicYear", label: "Năm học" },
];

export function HonorTemplates() {
  const [data, setData] = useState<Page<Template> | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Template | "new" | null>(null);
  const [removing, setRemoving] = useState<Template | null>(null);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    try {
      const result = await api<Page<Template>>(
        "GET",
        `/admin/honor-templates${qs({ page, limit: 10 })}`,
      );
      if (id === requestId.current) {
        setData(result);
        setError("");
      }
    } catch (e) {
      if (id === requestId.current)
        setError(
          e instanceof ApiError ? e.message : "Không tải được danh sách.",
        );
    }
  }, [page]);
  useEffect(() => {
    void load();
    return () => {
      requestId.current += 1;
    };
  }, [load]);
  useEffect(() => {
    const lastPage = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
    if (data && page > lastPage) setPage(lastPage);
  }, [data, page]);

  const baseOptions = (data?.items ?? []).filter((t) => t.hasBackground);

  if (editing) {
    return (
      <TemplateEditor
        initial={editing === "new" ? null : editing}
        baseOptions={baseOptions}
        onClose={() => {
          setEditing(null);
          load();
        }}
      />
    );
  }
  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <h1>Mẫu vinh danh</h1>
          <p className="sub">
            Mẫu thiết kế dùng chung toàn trường: giấy chứng nhận, khung ảnh,
            banner, danh sách. Quản lý khoa chỉ thấy mẫu đang dùng.
          </p>
        </div>
        <button className="btn primary" onClick={() => setEditing("new")}>
          + Tạo mẫu
        </button>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="card tablewrap">
        {!data && !error && <p>Đang tải…</p>}
        {data && data.items.length === 0 && <p>Chưa có mẫu nào.</p>}
        {data && data.items.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Tên mẫu</th>
                <th>Loại</th>
                <th>Bố cục</th>
                <th>Trạng thái</th>
                <th>Ảnh nền</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((t) => (
                <tr key={t.id}>
                  <td>
                    <b>{t.name}</b>
                  </td>
                  <td>{TYPES[t.type]}</td>
                  <td>{LAYOUTS[t.layout]}</td>
                  <td>
                    {t.status === "ACTIVE" ? (
                      <span className="badge ok">Đang dùng</span>
                    ) : (
                      <span className="badge draft">Nháp</span>
                    )}
                  </td>
                  <td>{t.hasBackground ? "Có" : "Chưa có"}</td>
                  <td className="row" style={{ gap: 12 }}>
                    <button className="link" onClick={() => setEditing(t)}>
                      Sửa
                    </button>
                    <button
                      className="link danger"
                      onClick={() => setRemoving(t)}
                    >
                      Xóa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {data && (
          <Pagination
            page={data.page}
            total={data.total}
            limit={data.limit}
            onPage={setPage}
          />
        )}
      </div>
      {removing && (
        <ReasonDialog
          title={`Xóa mẫu “${removing.name}”`}
          confirmText="Xóa"
          danger
          onClose={() => setRemoving(null)}
          onSubmit={async (reason) => {
            await api("DELETE", `/admin/honor-templates/${removing.id}`, {
              reason,
            });
            await load();
          }}
        />
      )}
    </>
  );
}

// Chọn mẫu dựng sẵn làm điểm bắt đầu cho (loại, khổ giấy). Danh sách nhiều sinh viên chỉ lấy mẫu cùng loại.
function findBase(
  options: Template[],
  type: TType,
  layout: HonorLayout,
): Template | null {
  if (type === "ROSTER_POSTER")
    return options.find((t) => t.type === type && t.layout === layout) ?? null;
  const singles = options.filter((t) => t.type !== "ROSTER_POSTER");
  return (
    singles.find((t) => t.type === type && t.layout === layout) ??
    singles.find((t) => t.layout === layout) ??
    null
  );
}

function TemplateEditor({
  initial,
  baseOptions = [],
  onClose,
}: {
  initial: Template | null;
  // Tạo mẫu mới: chọn Loại + Bố cục, hệ thống lấy mẫu dựng sẵn khớp làm điểm bắt đầu (ảnh nền + vị trí chữ).
  baseOptions?: Template[];
  onClose: () => void;
}) {
  const first = initial ? null : (baseOptions[0] ?? null);
  const startType: TType = initial?.type ?? first?.type ?? "CERTIFICATE";
  const startLayout: HonorLayout =
    initial?.layout ?? first?.layout ?? "A4_PRINT";
  const startBase = initial
    ? null
    : findBase(baseOptions, startType, startLayout);
  const startName = initial
    ? initial.name
    : startBase
      ? `${startBase.name} (bản sao)`
      : "";
  const startConfig: HonorConfig = initial
    ? initial.config
    : startBase
      ? startBase.config
      : blankConfig(startLayout);
  const [base, setBase] = useState<Template | null>(startBase);
  const autoName = useRef(startName);
  const [saved, setSaved] = useState<Template | null>(initial);
  const [name, setName] = useState(startName);
  const [type, setType] = useState<TType>(startType);
  const [layout, setLayout] = useState<HonorLayout>(startLayout);
  const [status, setStatus] = useState<TStatus>(
    initial ? initial.status : "DRAFT",
  );
  const [config, setConfig] = useState<HonorConfig>(
    structuredClone(startConfig),
  );
  const initialDraft = useRef(
    JSON.stringify({
      name: startName,
      type: startType,
      layout: startLayout,
      status: initial ? initial.status : "DRAFT",
      config: startConfig,
    }),
  );
  const [leavePrompt, setLeavePrompt] = useState(false);
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
  const [removeBackground, setRemoveBackground] = useState(false);
  const [localBgUrl, setLocalBgUrl] = useState<string | null>(null);
  const [bgUrl, setBgUrl] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [backgroundVersion, setBackgroundVersion] = useState(0);
  const [sample, setSample] = useState({
    fullName: SAMPLE.fullName,
    className: SAMPLE.className,
    awardTitle: SAMPLE.awardTitle,
  });
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const draft = { name, type, layout, status, config };
  // Mẫu dựng sẵn: tỉ lệ khổ giấy phải khớp ảnh nền, chỉ mở khoá khi chọn ảnh nền khác.
  const layoutLocked =
    saved !== null && config.artwork === true && backgroundFile === null;
  const dirty =
    JSON.stringify(draft) !== initialDraft.current ||
    backgroundFile !== null ||
    removeBackground;
  const previewBgUrl = removeBackground ? null : (localBgUrl ?? bgUrl);

  function requestClose() {
    if (dirty) setLeavePrompt(true);
    else onClose();
  }

  useEffect(() => {
    let current = true;
    let objectUrl: string | null = null;
    setBgUrl(null);
    const bgOwner = saved ?? base;
    if (bgOwner?.hasBackground) {
      fetchBlobUrl(`/admin/honor-templates/${bgOwner.id}/background`)
        .then((url) => {
          if (!current) {
            URL.revokeObjectURL(url);
            return;
          }
          objectUrl = url;
          setBgUrl(url);
        })
        .catch(() => {
          /* khong co anh thi bo qua */
        });
    }
    return () => {
      current = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [saved?.id, saved?.hasBackground, base?.id, backgroundVersion]);
  useEffect(
    () => () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    },
    [photoUrl],
  );
  useEffect(
    () => () => {
      if (localBgUrl) URL.revokeObjectURL(localBgUrl);
    },
    [localBgUrl],
  );
  const fail = (e: unknown) => {
    setError(e instanceof ApiError ? e.message : "Thao tác không thành công.");
    setOk("");
  };
  const edit = (fn: (c: HonorConfig) => HonorConfig) => {
    setConfig(fn);
  };
  const setText = (k: TextKey, patch: Partial<HonorTextField>) =>
    edit((c) =>
      c.fields[k]
        ? {
            ...c,
            fields: {
              ...c.fields,
              [k]: normalizeBox({ ...c.fields[k]!, ...patch }),
            },
          }
        : c,
    );
  const setPhoto = (patch: Partial<HonorPhotoField>) =>
    edit((c) =>
      c.fields.studentPhoto
        ? {
            ...c,
            fields: {
              ...c.fields,
              studentPhoto: normalizeBox({
                ...c.fields.studentPhoto,
                ...patch,
              }),
            },
          }
        : c,
    );

  // Chọn khổ giấy hoặc giao diện luôn áp dụng lại bộ preset tương ứng để preview đồng bộ.
  // Đổi khổ giấy không đặt lại vị trí: người dùng tự chỉnh bảng vị trí bên dưới.
  // Tạo mới: đổi Loại/Bố cục thì lấy lại mẫu dựng sẵn khớp (hoặc giấy trơn nếu chưa có). Mẫu đã lưu: chỉ đổi nhãn.
  function restart(nextType: TType, nextLayout: HonorLayout) {
    setType(nextType);
    setLayout(nextLayout);
    if (saved) return;
    const b = findBase(baseOptions, nextType, nextLayout);
    setBase(b);
    setConfig(structuredClone(b ? b.config : blankConfig(nextLayout)));
    const nextName = b ? `${b.name} (bản sao)` : "";
    if (name === autoName.current) setName(nextName);
    autoName.current = nextName;
  }
  function pick(nextLayout: HonorLayout) {
    restart(type, nextLayout);
  }

  async function save(e: FormEvent): Promise<boolean> {
    e.preventDefault();
    setBusy(true);
    setError("");
    setOk("");
    try {
      const normalizedConfig = normalizeConfig(config);
      const body = {
        name: name.trim(),
        type,
        layout,
        status,
        config: normalizedConfig,
      };
      const t = saved
        ? await api<Template>(
            "PATCH",
            `/admin/honor-templates/${saved.id}`,
            body,
          )
        : await api<Template>("POST", "/admin/honor-templates", body);
      let updated = t;
      if (
        !saved &&
        base?.hasBackground &&
        !backgroundFile &&
        !removeBackground
      ) {
        if (!bgUrl)
          throw new ApiError(
            0,
            "BACKGROUND_NOT_READY",
            "Ảnh nền của mẫu gốc chưa tải xong, thử lại sau giây lát.",
          );
        const blob = await (await fetch(bgUrl)).blob();
        updated = await uploadFile<Template>(
          `/admin/honor-templates/${t.id}/background`,
          new File(
            [blob],
            `${t.id}.${blob.type === "image/png" ? "png" : "jpg"}`,
            {
              type: blob.type,
            },
          ),
        );
      }
      if (removeBackground && !backgroundFile && t.hasBackground) {
        await api("DELETE", `/admin/honor-templates/${t.id}/background`);
        updated = { ...t, hasBackground: false };
      }
      if (backgroundFile) {
        updated = await uploadFile<Template>(
          `/admin/honor-templates/${t.id}/background`,
          backgroundFile,
        );
      }
      setConfig(normalizedConfig);
      setName(body.name);
      setSaved(updated);
      setBackgroundFile(null);
      setRemoveBackground(false);
      setLocalBgUrl(null);
      if (backgroundFile || removeBackground)
        setBackgroundVersion((version) => version + 1);
      initialDraft.current = JSON.stringify({
        name: body.name,
        type: body.type,
        layout: body.layout,
        status: body.status,
        config: normalizedConfig,
      });
      setOk(
        saved
          ? "Đã lưu thay đổi."
          : "Đã tạo mẫu từ mẫu gốc. Bạn có thể đổi ảnh nền hoặc chỉnh vị trí chữ.",
      );
      return true;
    } catch (err) {
      fail(err);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveAndLeave() {
    const savedSuccessfully = await save({
      preventDefault: () => undefined,
    } as FormEvent);
    if (savedSuccessfully) onClose();
  }

  function onFile(file: File | undefined) {
    if (!file) return;
    setError("");
    setOk("");
    if (file.size > 500 * 1024) {
      setError("Ảnh nền tối đa 500KB.");
      return;
    }
    setBackgroundFile(file);
    setLocalBgUrl(URL.createObjectURL(file));
    setRemoveBackground(false);
    setOk("Ảnh nền sẽ được lưu cùng mẫu khi bạn nhấn Lưu thay đổi.");
  }

  function removeBg() {
    setBackgroundFile(null);
    setLocalBgUrl(null);
    setRemoveBackground(true);
    setOk("Ảnh nền sẽ được gỡ khi bạn nhấn Lưu thay đổi.");
  }

  function onTryPhoto(file: File | undefined) {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(file ? URL.createObjectURL(file) : null);
  }

  const previewData = useMemo(
    () => ({ ...SAMPLE, ...sample, photoUrl }),
    [sample, photoUrl],
  );
  const rows = TEXT_ROWS.filter((r) => config.fields[r.key]);
  const photo = config.fields.studentPhoto;
  const numInput = (
    value: number,
    min: string,
    max: string,
    onChange: (v: number) => void,
  ) => (
    <input
      type="number"
      style={{ width: 70 }}
      step="any"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <h1>{saved ? "Sửa mẫu vinh danh" : "Tạo mẫu vinh danh"}</h1>
          <p className="sub">
            Tọa độ tính theo tỉ lệ từ 0 đến 1 so với trang. Cỡ chữ tính theo %
            chiều cao trang.
          </p>
        </div>
        <button type="button" className="btn" onClick={requestClose}>
          ← Danh sách
        </button>
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {ok && (
        <div className="badge ok" style={{ marginBottom: 12 }}>
          {ok}
        </div>
      )}
      <div className="row" style={{ alignItems: "flex-start", gap: 24 }}>
        <form className="card" style={{ flex: "1 1 460px" }} onSubmit={save}>
          <label className="field">
            <span>Tên mẫu *</span>
            <input
              required
              minLength={3}
              maxLength={150}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          {layoutLocked && (
            <p className="sub" style={{ marginTop: 0 }}>
              Khổ giấy của mẫu dựng sẵn gắn với ảnh nền nên không đổi được. Muốn
              khổ khác: chọn ảnh nền mới ở phần Ảnh nền, hoặc dùng “+ Tạo mẫu”
              và chọn Bố cục mong muốn.
            </p>
          )}
          {!saved && (
            <p className="sub" style={{ marginTop: 0 }}>
              {base
                ? `Bắt đầu từ mẫu dựng sẵn “${base.name}” (ảnh nền + vị trí chữ). Đổi Loại hoặc Bố cục để chọn mẫu khác.`
                : `Chưa có mẫu dựng sẵn cho ${TYPES[type].toLowerCase()} khổ ${LAYOUTS[layout]}. Tạo mẫu xong, hãy tải ảnh nền đúng tỉ lệ khổ này.`}
            </p>
          )}
          <div className="grid2">
            <label className="field">
              <span>Loại</span>
              <select
                value={type}
                onChange={(e) => restart(e.target.value as TType, layout)}
              >
                {Object.entries(TYPES)
                  .filter(
                    ([k]) =>
                      !(saved && config.artwork) || k !== "ROSTER_POSTER",
                  )
                  .map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              <span>Bố cục</span>
              <select
                value={layout}
                disabled={layoutLocked}
                title={
                  layoutLocked
                    ? "Khổ giấy gắn với ảnh nền. Đổi ảnh nền để chọn khổ khác."
                    : undefined
                }
                onChange={(e) => pick(e.target.value as HonorLayout)}
              >
                {Object.entries(LAYOUTS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Trạng thái</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TStatus)}
              >
                <option value="DRAFT">Nháp</option>
                <option value="ACTIVE">Đang dùng</option>
              </select>
            </label>
          </div>
          <div className="grid2">
            <label className="field">
              <span>Font</span>
              <select
                value={config.font.family}
                onChange={(e) =>
                  edit((c) => ({ ...c, font: { family: e.target.value } }))
                }
              >
                <option value="OpenSans">Open Sans</option>
              </select>
            </label>
          </div>
          <h3>Vị trí các khung chữ</h3>
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Khung</th>
                  <th>x</th>
                  <th>y</th>
                  <th>rộng</th>
                  <th>cao</th>
                  <th>cỡ chữ</th>
                  <th>căn</th>
                  <th>màu</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const v = config.fields[r.key]!;
                  return (
                    <tr key={r.key}>
                      <td>{r.label}</td>
                      <td>
                        {numInput(v.x, "0", "1", (n) =>
                          setText(r.key, { x: n }),
                        )}
                      </td>
                      <td>
                        {numInput(v.y, "0", "1", (n) =>
                          setText(r.key, { y: n }),
                        )}
                      </td>
                      <td>
                        {numInput(v.w, "0.01", "1", (n) =>
                          setText(r.key, { w: n }),
                        )}
                      </td>
                      <td>
                        {numInput(v.h, "0.01", "1", (n) =>
                          setText(r.key, { h: n }),
                        )}
                      </td>
                      <td>
                        {numInput(v.fontSize, "1", "20", (n) =>
                          setText(r.key, { fontSize: n }),
                        )}
                      </td>
                      <td>
                        <select
                          value={v.align}
                          onChange={(e) =>
                            setText(r.key, {
                              align: e.target.value as HonorTextField["align"],
                            })
                          }
                        >
                          <option value="left">Trái</option>
                          <option value="center">Giữa</option>
                          <option value="right">Phải</option>
                        </select>
                      </td>
                      <td>
                        <input
                          type="color"
                          value={v.color}
                          onChange={(e) =>
                            setText(r.key, { color: e.target.value })
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
                {photo && (
                  <tr>
                    <td>Ảnh chân dung</td>
                    <td>
                      {numInput(photo.x, "0", "1", (n) => setPhoto({ x: n }))}
                    </td>
                    <td>
                      {numInput(photo.y, "0", "1", (n) => setPhoto({ y: n }))}
                    </td>
                    <td>
                      {numInput(photo.w, "0.01", "1", (n) =>
                        setPhoto({ w: n }),
                      )}
                    </td>
                    <td>
                      {numInput(photo.h, "0.01", "1", (n) =>
                        setPhoto({ h: n }),
                      )}
                    </td>
                    <td colSpan={3}>
                      <select
                        value={photo.shape}
                        onChange={(e) =>
                          setPhoto({
                            shape: e.target.value as HonorPhotoField["shape"],
                          })
                        }
                      >
                        <option value="CIRCLE">Hình tròn</option>
                        <option value="RECT">Hình chữ nhật</option>
                      </select>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="honor-background-editor">
            <b>Ảnh nền</b>
            <span className="sub">
              PNG ho&#7863;c JPEG; t&#7889;i &#273;a 500KB.
            </span>
            {!saved && (
              <span className="sub">Lưu mẫu trước để tải ảnh nền.</span>
            )}
            {saved && (
              <div className="row">
                <label className="btn honor-file-button">
                  {saved.hasBackground ? "Đổi ảnh nền" : "Tải ảnh nền"}
                  <input
                    hidden
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={(e) => {
                      onFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                {saved.hasBackground &&
                  !removeBackground &&
                  !backgroundFile && (
                    <button
                      type="button"
                      className="btn danger"
                      onClick={removeBg}
                    >
                      Gỡ ảnh nền
                    </button>
                  )}
                {removeBackground && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setRemoveBackground(false)}
                  >
                    Hoàn tác gỡ ảnh nền
                  </button>
                )}
              </div>
            )}
          </div>
          <div
            className="row"
            style={{ justifyContent: "flex-end", marginTop: 14 }}
          >
            <button className="btn primary" disabled={busy}>
              {busy ? "Đang lưu…" : saved ? "Lưu thay đổi" : "Tạo mẫu"}
            </button>
          </div>
        </form>
        <div style={{ flex: "0 0 440px", maxWidth: "100%" }}>
          <h3 style={{ marginTop: 0 }}>Xem trước</h3>
          <HonorTemplateCanvasPreview
            layout={layout}
            type={type}
            config={config}
            data={previewData}
            bgUrl={previewBgUrl}
          />
          <div className="card" style={{ marginTop: 14 }}>
            <b>Thử với dữ liệu khác</b>
            <label className="field" style={{ marginTop: 10 }}>
              <span>Họ và tên</span>
              <input
                maxLength={60}
                value={sample.fullName}
                onChange={(e) =>
                  setSample({ ...sample, fullName: e.target.value })
                }
              />
            </label>
            <label className="field">
              <span>Lớp</span>
              <input
                maxLength={30}
                value={sample.className}
                onChange={(e) =>
                  setSample({ ...sample, className: e.target.value })
                }
              />
            </label>
            <label className="field">
              <span>Danh hiệu</span>
              <input
                maxLength={60}
                value={sample.awardTitle}
                onChange={(e) =>
                  setSample({ ...sample, awardTitle: e.target.value })
                }
              />
            </label>
            <label className="field">
              <span>Ảnh chân dung thử (chỉ xem, không lưu)</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  onTryPhoto(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </div>
      </div>
      {leavePrompt && (
        <div className="dialog-backdrop">
          <section
            className="card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="honor-unsaved-title"
          >
            <h2 id="honor-unsaved-title">Mẫu có thay đổi chưa lưu</h2>
            <p>Bạn muốn lưu thay đổi trước khi quay lại danh sách không?</p>
            <div className="row">
              <button
                type="button"
                className="btn primary"
                disabled={busy}
                onClick={() => void saveAndLeave()}
              >
                Lưu và quay lại
              </button>
              <button
                type="button"
                className="btn danger"
                disabled={busy}
                onClick={onClose}
              >
                Bỏ thay đổi
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => setLeavePrompt(false)}
              >
                Ở lại
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function HonorTemplateCanvasPreview({
  layout,
  type,
  config,
  data,
  bgUrl,
}: {
  layout: HonorLayout;
  type: TType;
  config: HonorConfig;
  data: HonorData;
  bgUrl: string | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const size = getHonorCanvasSize(layout);
  useEffect(() => {
    let cancelled = false;
    const student: HonorCanvasStudent = {
      mssv: data.mssv ?? "SAMPLE",
      fullName: data.fullName,
      className: data.className,
      faculty: data.faculty,
      awardTitle: data.awardTitle,
      academicYear: data.academicYear,
      achievementContent: data.achievementContent,
    };
    Promise.all([
      bgUrl ? loadHonorImage(bgUrl) : Promise.resolve(undefined),
      data.photoUrl
        ? loadHonorImage(data.photoUrl)
        : Promise.resolve(undefined),
      loadHonorImage("/brand/cum3logo.png").catch(() => undefined),
    ])
      .then(async ([background, photo, logo]) => {
        if (cancelled || !canvasRef.current) return;
        const ctx = canvasRef.current.getContext("2d");
        if (!ctx) return;
        const template: HonorCanvasTemplate = {
          type,
          layout,
          config: config as unknown as HonorCanvasTemplate["config"],
        };
        await renderHonorCanvas(ctx, template, [student], {
          background,
          photos: photo ? new Map([[student.mssv, photo]]) : undefined,
          logo,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [layout, type, config, data, bgUrl]);
  return (
    <div
      className="honor-canvas-wrap"
      style={{
        boxShadow: "0 6px 24px rgba(15,30,60,0.18)",
        borderRadius: 4,
        overflow: "hidden",
        background: "#fff",
      }}
    >
      <canvas
        ref={canvasRef}
        width={size.width}
        height={size.height}
        aria-label="Xem trước mẫu vinh danh"
        style={{ display: "block", width: "100%", height: "auto" }}
      />
    </div>
  );
}
