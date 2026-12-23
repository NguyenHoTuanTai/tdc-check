import { useCallback, useEffect, useRef, useState } from "react";
import { api, apiBlobUrl, download } from "../api";
import {
  canvasToBlob,
  HonorCanvasStudent,
  renderHonorCanvas,
} from "./canvas-renderer";
import { HonorOverride, HonorPublication, HonorTemplate } from "./types";

type ExportFormat = "PDF" | "PNG" | "JPG";
type PublicationStudentOverride = {
  mssv: string;
  fullName?: string;
  className?: string;
  faculty?: string;
  awardTitle?: string;
  achievementContent: string;
};

type UseExportOptions = {
  template: HonorTemplate | null;
  selectedIds: string[];
  students: HonorCanvasStudent[];
  overrides: Record<string, HonorOverride>;
  academicYear: string;
  awardTitle: string;
  format: ExportFormat;
  background?: CanvasImageSource;
  photos: Map<string, CanvasImageSource>;
  logo?: CanvasImageSource;
  onError: (message: string) => void;
  onMessage: (message: string) => void;
  onPublished: () => Promise<void>;
};

export function useExport(options: UseExportOptions) {
  const [busy, setBusy] = useState(false);
  const previewUrls = useRef(new Set<string>());
  const publicationRows = useCallback(
    (ids = options.selectedIds): PublicationStudentOverride[] =>
      ids.map((mssv) => {
        const override = options.overrides[mssv] ?? {};
        return {
          mssv,
          ...(override.fullName?.trim()
            ? { fullName: override.fullName.trim() }
            : {}),
          ...(override.className?.trim()
            ? { className: override.className.trim() }
            : {}),
          ...(override.faculty?.trim()
            ? { faculty: override.faculty.trim() }
            : {}),
          ...(override.awardTitle?.trim()
            ? { awardTitle: override.awardTitle.trim() }
            : {}),
          achievementContent:
            override.achievementContent?.trim() || "Thành tích tiêu biểu",
        };
      }),
    [options.overrides, options.selectedIds],
  );

  const body = useCallback(
    (format: ExportFormat) => ({
      templateId: options.template!.id,
      academicYear: options.academicYear,
      awardTitle: options.awardTitle,
      format,
      students: publicationRows(),
    }),
    [
      options.academicYear,
      options.awardTitle,
      options.template,
      publicationRows,
    ],
  );

  const previewPdf = useCallback(async () => {
    if (!options.template || !options.selectedIds.length) {
      options.onError("Chọn mẫu và ít nhất một sinh viên trước.");
      return;
    }
    const viewer = window.open("about:blank", "_blank");
    if (!viewer) {
      options.onError(
        "Trình duyệt đang chặn tab mới. Hãy cho phép mở tab để xem PDF.",
      );
      return;
    }
    viewer.opener = null;
    viewer.document.title = "Đang tạo bản xem trước";
    viewer.document.body.textContent = "Đang tạo PDF vinh danh...";
    setBusy(true);
    options.onError("");
    try {
      const url = await apiBlobUrl(
        "POST",
        "/honor-publications/preview",
        body("PDF"),
      );
      previewUrls.current.add(url);
      viewer.location.replace(url);
      options.onMessage("Bản xem trước PDF đã mở trong tab mới.");
    } catch (error) {
      viewer.close();
      options.onError(
        error instanceof Error ? error.message : "Could not preview PDF.",
      );
    } finally {
      setBusy(false);
    }
  }, [body, options]);

  const downloadPublication = useCallback(
    async (row: HonorPublication) => {
      try {
        await download(
          `/honor-publications/${row.id}/file`,
          `vinh-danh-${row.id}.${row.outputFormat.toLowerCase()}`,
        );
      } catch (error) {
        options.onError(
          error instanceof Error
            ? error.message
            : "Could not download publication.",
        );
      }
    },
    [options],
  );

  const exportProduct = useCallback(async () => {
    const {
      template,
      selectedIds,
      academicYear,
      awardTitle,
      format,
      students,
    } = options;
    if (!template || !selectedIds.length) {
      options.onError("Chọn mẫu và ít nhất một sinh viên trước.");
      return;
    }
    if (!academicYear.trim() || !awardTitle.trim()) {
      options.onError("Nhập năm học và danh hiệu.");
      return;
    }
    if (
      template.type === "ROSTER_POSTER" &&
      format !== "PDF" &&
      selectedIds.length > 36
    ) {
      options.onError(
        "Poster ảnh hỗ trợ tối đa 36 sinh viên để nội dung còn rõ.",
      );
      return;
    }
    setBusy(true);
    options.onError("");
    try {
      if (format === "PDF") {
        const saved = await api<{ id: string }>(
          "POST",
          "/honor-publications",
          body("PDF"),
        );
        await download(
          `/honor-publications/${saved.id}/file`,
          `vinh-danh-${saved.id}.pdf`,
        );
      } else {
        const groups =
          template.type === "ROSTER_POSTER"
            ? [selectedIds]
            : selectedIds.map((mssv) => [mssv]);
        for (const ids of groups) {
          const exportCanvas = document.createElement("canvas");
          const context = exportCanvas.getContext("2d");
          if (!context) throw new Error("Trình duyệt không hỗ trợ Canvas.");
          await renderHonorCanvas(
            context,
            template,
            students.filter((student) => ids.includes(student.mssv)),
            {
              background: options.background,
              photos: options.photos,
              logo: options.logo,
            },
          );
          const file = await canvasToBlob(exportCanvas, format);
          const formData = new FormData();
          formData.append(
            "payload",
            JSON.stringify({ ...body(format), students: publicationRows(ids) }),
          );
          formData.append("file", file, `honor.${format.toLowerCase()}`);
          const saved = await api<{ id: string }>(
            "POST",
            "/honor-publications/rendered",
            formData,
          );
          await download(
            `/honor-publications/${saved.id}/file`,
            `vinh-danh-${saved.id}.${format.toLowerCase()}`,
          );
          await new Promise((resolve) => setTimeout(resolve, 180));
        }
      }
      options.onMessage("Đã xuất sản phẩm và lưu lịch sử.");
      await options.onPublished();
    } catch (error) {
      options.onError(
        error instanceof Error
          ? error.message
          : "Could not export honor product.",
      );
    } finally {
      setBusy(false);
    }
  }, [body, options, publicationRows]);

  useEffect(() => {
    const revoke = () => {
      for (const url of previewUrls.current) URL.revokeObjectURL(url);
      previewUrls.current.clear();
    };
    window.addEventListener("pagehide", revoke);
    return () => window.removeEventListener("pagehide", revoke);
  }, []);

  return { busy, previewPdf, exportProduct, downloadPublication };
}
