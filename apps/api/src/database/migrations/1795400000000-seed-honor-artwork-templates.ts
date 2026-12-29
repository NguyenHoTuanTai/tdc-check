import { createHash } from "crypto";
import { readFileSync } from "fs";
import { join } from "path";
import { MigrationInterface, QueryRunner } from "typeorm";

// CN 4.1: mo rong bo cuc (PORTRAIT_3_4, LANDSCAPE_BANNER) va nap san 4 mau thiet ke (anh nen la thiet ke hoan chinh).
// Cac mau nam chung bang honor_templates, khac nhau o cot `type`. Chi them du lieu + noi long CHECK cua layout, khong doi bang cu.
const SYSTEM = "system";
const ASSETS = join(__dirname, "..", "..", "..", "assets", "honor-templates");

type Box = {
  x: number;
  y: number;
  w: number;
  h: number;
  fontSize: number;
  align: "left" | "center" | "right";
  color: string;
  bold?: boolean;
  maxLines?: number;
};
const NAVY = "#14357a";
const RED = "#9b1c1c";
const box = (
  x: number,
  y: number,
  w: number,
  h: number,
  fontSize: number,
  color = NAVY,
  align: Box["align"] = "center",
  maxLines?: number,
): Box => ({ x, y, w, h, fontSize, align, color, ...(maxLines ? { maxLines } : {}) });

const config = (
  photo: { x: number; y: number; w: number; h: number },
  fields: Record<string, Box>,
) => ({
  font: { family: "OpenSans" },
  colors: { primary: NAVY, text: NAVY, accent: "#c99a32" },
  artwork: true,
  fields: { ...fields, studentPhoto: { ...photo, shape: "CIRCLE" } },
  signature: { enabled: false, box: { x: 0.25, y: 0.89, w: 0.5, h: 0.07 } },
});

export const ARTWORK_TEMPLATES = [
  {
    id: "7c1a0001-0000-4000-8000-000000000001",
    fileId: "7c1a0001-0000-4000-8000-0000000000f1",
    file: "khung-vuong.jpg",
    name: "Khung vuông – Chúc mừng",
    type: "AVATAR_FRAME",
    layout: "SQUARE_1_1",
    config: config(
      { x: 0.1099, y: 0.312, w: 0.3594, h: 0.3594 },
      {
        fullName: { ...box(0.465, 0.455, 0.5, 0.075, 4.2), bold: true },
        awardTitle: { ...box(0.575, 0.585, 0.24, 0.058, 3.0, RED, "center", 1), bold: true },
        className: box(0.5, 0.7, 0.38, 0.036, 2.2),
        faculty: box(0.5, 0.738, 0.38, 0.032, 1.9),
        achievementContent: box(0.5, 0.775, 0.3, 0.075, 1.7, NAVY, "center", 3),
      },
    ),
  },
  {
    id: "7c1a0001-0000-4000-8000-000000000002",
    fileId: "7c1a0001-0000-4000-8000-0000000000f2",
    file: "giay-khen-doc.jpg",
    name: "Giấy khen dọc – Chân dung giữa",
    type: "CERTIFICATE",
    layout: "PORTRAIT_3_4",
    config: config(
      { x: 0.3073, y: 0.1918, w: 0.3843, h: 0.2882 },
      {
        fullName: { ...box(0.12, 0.627, 0.76, 0.059, 4.2), bold: true },
        awardTitle: { ...box(0.335, 0.745, 0.33, 0.047, 2.6, RED, "center", 1), bold: true },
        className: box(0.24, 0.828, 0.52, 0.021, 1.55),
        faculty: box(0.24, 0.849, 0.52, 0.021, 1.45),
        achievementContent: box(0.24, 0.87, 0.52, 0.02, 1.2, NAVY, "center", 1),
      },
    ),
  },
  {
    id: "7c1a0001-0000-4000-8000-000000000003",
    fileId: "7c1a0001-0000-4000-8000-0000000000f3",
    file: "khung-chan-dung.jpg",
    name: "Khung chân dung 4:5 – Danh hiệu",
    type: "AVATAR_FRAME",
    layout: "PORTRAIT_4_5",
    config: config(
      { x: 0.1011, y: 0.2451, w: 0.3866, h: 0.3089 },
      {
        fullName: { ...box(0.48, 0.42, 0.5, 0.065, 3.8), bold: true },
        className: box(0.48, 0.49, 0.5, 0.032, 2.2),
        faculty: box(0.48, 0.52, 0.5, 0.03, 1.9),
        achievementContent: box(0.5, 0.553, 0.44, 0.06, 1.8, NAVY, "center", 3),
        awardTitle: { ...box(0.32, 0.665, 0.345, 0.052, 2.7, RED, "center", 1), bold: true },
      },
    ),
  },
  {
    id: "7c1a0001-0000-4000-8000-000000000004",
    fileId: "7c1a0001-0000-4000-8000-0000000000f4",
    file: "banner-ngang.jpg",
    name: "Banner ngang – Vinh danh",
    type: "BANNER",
    layout: "LANDSCAPE_BANNER",
    config: config(
      { x: 0.1214, y: 0.2476, w: 0.267, h: 0.5116 },
      {
        fullName: { ...box(0.5, 0.445, 0.38, 0.095, 6.1), bold: true },
        awardTitle: { ...box(0.585, 0.605, 0.175, 0.07, 3.3, RED, "center", 1), bold: true },
        className: box(0.5, 0.695, 0.36, 0.034, 2.4),
        faculty: box(0.5, 0.73, 0.36, 0.03, 2.1),
        achievementContent: box(0.5, 0.765, 0.32, 0.045, 1.6, NAVY, "center", 2),
      },
    ),
  },
];

const LAYOUTS_OLD = "'PORTRAIT_4_5', 'SQUARE_1_1', 'LANDSCAPE_16_9', 'A4_PRINT'";
const LAYOUTS_NEW = `${LAYOUTS_OLD}, 'PORTRAIT_3_4', 'LANDSCAPE_BANNER'`;

export class SeedHonorArtworkTemplates1795400000000 implements MigrationInterface {
  name = "SeedHonorArtworkTemplates1795400000000";

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      "ALTER TABLE `honor_templates` DROP CHECK `CHK_honor_templates_layout`",
    );
    await q.query(
      `ALTER TABLE \`honor_templates\` ADD CONSTRAINT \`CHK_honor_templates_layout\` CHECK (\`layout\` IN (${LAYOUTS_NEW}))`,
    );
    for (const t of ARTWORK_TEMPLATES) {
      const data = readFileSync(join(ASSETS, t.file));
      const sha = createHash("sha256").update(data).digest("hex");
      await q.query(
        "INSERT IGNORE INTO `honor_files` (`id`, `original_name`, `mime_type`, `size_bytes`, `sha256`, `data`, `uploaded_by`) VALUES (?, ?, 'image/jpeg', ?, ?, ?, ?)",
        [t.fileId, t.file, data.length, sha, data, SYSTEM],
      );
      await q.query(
        "INSERT IGNORE INTO `honor_templates` (`id`, `name`, `type`, `layout`, `status`, `background_file_id`, `config`, `created_by`) VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?, ?)",
        [t.id, t.name, t.type, t.layout, t.fileId, JSON.stringify(t.config), SYSTEM],
      );
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    for (const t of ARTWORK_TEMPLATES) {
      await q.query("DELETE FROM `honor_templates` WHERE `id` = ?", [t.id]);
      await q.query("DELETE FROM `honor_files` WHERE `id` = ?", [t.fileId]);
    }
    await q.query(
      "ALTER TABLE `honor_templates` DROP CHECK `CHK_honor_templates_layout`",
    );
    await q.query(
      `ALTER TABLE \`honor_templates\` ADD CONSTRAINT \`CHK_honor_templates_layout\` CHECK (\`layout\` IN (${LAYOUTS_OLD}))`,
    );
  }
}
