import { useCallback, useEffect, useState } from "react";
import { api, fetchBlobUrl } from "../api";
import { loadHonorImage } from "./canvas-renderer";
import { HonorApprovedApplication, HonorStudentProfile } from "./types";

export function useStudentPhotos(
  selectedApps: HonorApprovedApplication[],
  onError: (message: string) => void,
  onMessage: (message: string) => void,
) {
  const [profiles, setProfiles] = useState<Record<string, HonorStudentProfile>>(
    {},
  );
  const [photoFiles, setPhotoFiles] = useState<Record<string, File>>({});
  const [sessionPhotoData, setSessionPhotoData] = useState<
    Record<string, string>
  >({});
  const [sessionPhotoImages, setSessionPhotoImages] = useState<
    Map<string, CanvasImageSource>
  >(new Map());
  const [storedPhotoImages, setStoredPhotoImages] = useState<
    Map<string, CanvasImageSource>
  >(new Map());

  const mssvKey = selectedApps.map((a) => a.mssv).join(",");

  useEffect(() => {
    let cancelled = false;
    for (const app of selectedApps) {
      if (!profiles[app.mssv]) {
        api<HonorStudentProfile>("GET", `/honor-student-profiles/${app.mssv}`)
          .then((profile) => {
            if (!cancelled)
              setProfiles((current) => ({ ...current, [app.mssv]: profile }));
          })
          .catch(() => {});
      }
    }
    return () => {
      cancelled = true;
    };
  }, [profiles, mssvKey]);

  useEffect(() => {
    let cancelled = false;
    const objectUrls: string[] = [];
    const mssvs = Array.from(new Set(selectedApps.map((a) => a.mssv)));
    Promise.all(
      mssvs.map(async (mssv) => {
        try {
          const url = await fetchBlobUrl(
            `/honor-student-profiles/${mssv}/photo`,
          );
          objectUrls.push(url);
          const image = await loadHonorImage(url);
          if (!cancelled)
            setStoredPhotoImages((current) => new Map(current).set(mssv, image));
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
  }, [mssvKey]);

  // Anh uu tien: anh tai len trong lan xuat nay -> honor_profiles -> honor_student_profiles
  const photoImages = new Map<string, CanvasImageSource>(storedPhotoImages);
  for (const [mssv, img] of sessionPhotoImages.entries()) {
    photoImages.set(mssv, img);
  }

  const uploadPhoto = useCallback(
    async (mssv: string, file?: File) => {
      if (!file) return;
      if (!["image/png", "image/jpeg"].includes(file.type)) {
        onError("Ảnh chân dung phải là PNG hoặc JPEG.");
        return;
      }
      if (file.size > 500 * 1024) {
        onError("Ảnh chân dung tối đa 500 KB.");
        return;
      }
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            typeof reader.result === "string"
              ? resolve(reader.result)
              : reject(new Error("Không đọc được tệp ảnh."));
          reader.onerror = () => reject(new Error("Không đọc được tệp ảnh."));
          reader.readAsDataURL(file);
        });
        const image = await loadHonorImage(dataUrl);
        setSessionPhotoData((current) => ({ ...current, [mssv]: dataUrl }));
        setSessionPhotoImages((current) => new Map(current).set(mssv, image));
        setPhotoFiles((current) => ({ ...current, [mssv]: file }));
        onMessage(`Đã chọn ảnh chân dung mới cho ${mssv} (dùng cho lần xuất này).`);
        onError("");
      } catch (error) {
        onError(
          error instanceof Error
            ? error.message
            : "Không thể nạp ảnh chân dung.",
        );
      }
    },
    [onError, onMessage],
  );

  const clearSessionPhoto = useCallback((mssv: string) => {
    setSessionPhotoData((current) => {
      const next = { ...current };
      delete next[mssv];
      return next;
    });
    setSessionPhotoImages((current) => {
      const next = new Map(current);
      next.delete(mssv);
      return next;
    });
    setPhotoFiles((current) => {
      const next = { ...current };
      delete next[mssv];
      return next;
    });
  }, []);

  return {
    profiles,
    photoFiles,
    photoImages,
    sessionPhotoData,
    uploadPhoto,
    clearSessionPhoto,
  };
}
