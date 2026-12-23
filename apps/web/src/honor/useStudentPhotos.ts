import { useCallback, useEffect, useState } from "react";
import { api, ApiError, fetchBlobUrl } from "../api";
import { loadHonorImage } from "./canvas-renderer";
import { HonorOverride, HonorStudentProfile } from "./types";

export function useStudentPhotos(
  selectedIds: string[],
  overrides: Record<string, HonorOverride>,
  onError: (message: string) => void,
  onMessage: (message: string) => void,
) {
  const [profiles, setProfiles] = useState<Record<string, HonorStudentProfile>>(
    {},
  );
  const [photoFiles, setPhotoFiles] = useState<Record<string, File>>({});
  const [photoImages, setPhotoImages] = useState<
    Map<string, CanvasImageSource>
  >(new Map());

  useEffect(() => {
    let cancelled = false;
    for (const mssv of selectedIds) {
      if (!profiles[mssv]) {
        api<HonorStudentProfile>("GET", `/honor-student-profiles/${mssv}`)
          .then((profile) => {
            if (!cancelled)
              setProfiles((current) => ({ ...current, [mssv]: profile }));
          })
          .catch(() => {});
      }
    }
    return () => {
      cancelled = true;
    };
  }, [profiles, selectedIds]);

  useEffect(() => {
    let cancelled = false;
    const objectUrls: string[] = [];
    Promise.all(
      selectedIds.map(async (mssv) => {
        try {
          const url = await fetchBlobUrl(
            `/honor-student-profiles/${mssv}/photo`,
          );
          objectUrls.push(url);
          const image = await loadHonorImage(url);
          if (!cancelled)
            setPhotoImages((current) => new Map(current).set(mssv, image));
        } catch {
          // A student may not have a portrait yet.
        }
      }),
    ).finally(() => {
      if (cancelled) objectUrls.forEach(URL.revokeObjectURL);
    });
    return () => {
      cancelled = true;
      objectUrls.forEach(URL.revokeObjectURL);
    };
  }, [selectedIds]);

  const uploadPhoto = useCallback(
    async (mssv: string, file?: File) => {
      if (!file) return;
      if (file.size > 500 * 1024) {
        onError("Ảnh chân dung tối đa 500 KB.");
        return;
      }
      const className =
        overrides[mssv]?.className?.trim() ||
        profiles[mssv]?.className?.trim() ||
        "";
      if (!className) {
        onError("Hãy nhập lớp trước khi lưu ảnh chân dung.");
        return;
      }
      try {
        const preview = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            typeof reader.result === "string"
              ? resolve(reader.result)
              : reject(new Error("Could not read the selected image."));
          reader.onerror = () =>
            reject(new Error("Could not read the selected image."));
          reader.readAsDataURL(file);
        });
        const image = await loadHonorImage(preview);
        const body = new FormData();
        body.append("className", className);
        body.append("photo", file);
        await api("PATCH", `/honor-student-profiles/${mssv}`, body);
        setPhotoImages((current) => new Map(current).set(mssv, image));
        setPhotoFiles((current) => ({ ...current, [mssv]: file }));
        setProfiles((current) => ({
          ...current,
          [mssv]: { mssv, className, hasPhoto: true },
        }));
        onMessage(`Đã lưu ảnh chân dung cho ${mssv}.`);
        onError("");
      } catch (error) {
        onError(
          error instanceof ApiError && error.status === 404
            ? "Không tìm thấy API lưu ảnh. Hãy build và khởi động lại backend rồi tải ảnh lại."
            : error instanceof Error
              ? error.message
              : "Could not save student portrait.",
        );
      }
    },
    [onError, onMessage, overrides, profiles],
  );

  return { profiles, photoFiles, photoImages, uploadPhoto };
}
