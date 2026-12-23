import type { HonorCanvasTemplate } from "./canvas-renderer";

export type HonorType = HonorCanvasTemplate["type"];
export type HonorLayout = HonorCanvasTemplate["layout"];
export type HonorTemplate = {
  id: string;
  name: string;
  type: HonorType;
  layout: HonorLayout;
  status: "ACTIVE" | "DRAFT";
  hasBackground: boolean;
  config: HonorCanvasTemplate["config"];
};
export type HonorPublication = {
  id: string;
  templateId: string;
  templateName: string;
  templateType: HonorType;
  outputFormat: "PDF" | "PNG" | "JPG";
  academicYear: string;
  awardTitle: string;
  studentCount: number;
  createdAt: string;
  students: Array<{ mssv: string; fullName: string }>;
};
export type HonorStudentProfile = {
  mssv: string;
  className: string;
  hasPhoto: boolean;
};
export type HonorOverride = {
  fullName?: string;
  className?: string;
  faculty?: string;
  awardTitle?: string;
  achievementContent?: string;
};

export const HONOR_TYPE_LABEL: Record<HonorType, string> = {
  CERTIFICATE: "Giấy chứng nhận",
  AVATAR_FRAME: "Khung ảnh tuyên dương",
  BANNER: "Banner vinh danh cá nhân",
  ROSTER_POSTER: "Poster danh sách",
};

export function academicYearLabel(value: string): string {
  return value && !value.toLowerCase().startsWith("năm học ")
    ? `Năm học ${value}`
    : value;
}
