import { INestApplication } from "@nestjs/common";
import { createHash, randomUUID } from "crypto";
import request from "supertest";
import { DataSource } from "typeorm";
import {
  as,
  createTestApp,
  login,
  makeUser,
  resetDb,
  Session,
  unitId,
} from "./helpers";

const url = "/api/honor-publications";
const templateUrl = "/api/admin/honor-templates";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const JPG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==",
  "base64",
);
const sha256 = (buf: Buffer) => createHash("sha256").update(buf).digest("hex");
const box = (y: number) => ({
  x: 0.1,
  y,
  w: 0.8,
  h: 0.08,
  fontSize: 5,
  align: "center",
  color: "#111111",
});
const template = {
  name: "Mẫu tuyên dương",
  type: "CERTIFICATE",
  layout: "A4_PRINT",
  status: "ACTIVE",
  config: {
    font: { family: "OpenSans" },
    colors: { primary: "#123456", text: "#111111", accent: "#ffaa00" },
    fields: {
      fullName: box(0.3),
      className: box(0.4),
      faculty: box(0.5),
      awardTitle: box(0.2),
      achievementContent: box(0.6),
      studentPhoto: { x: 0.35, y: 0.05, w: 0.3, h: 0.2, shape: "CIRCLE" },
    },
    signature: { enabled: false },
  },
};

describe("Honor publications", () => {
  let app: INestApplication;
  let ds: DataSource;
  let admin: Session;
  let facultyId: string;
  let otherFacultyId: string;
  let yearId: string;
  let titleId: string;
  let profileId: string;
  let approvedAppId: string;
  let submittedAppId: string;
  let otherApprovedAppId: string;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    if (app) await app.close();
  });
  beforeEach(async () => {
    ds = await resetDb(app);
    await makeUser(ds, { email: "admin@tdc.edu.vn", role: "SCHOOL_ADMIN" });
    admin = await login(app, "admin@tdc.edu.vn");
    facultyId = await unitId(ds, "CNTT");
    otherFacultyId = await unitId(ds, "KT");

    yearId = randomUUID();
    titleId = randomUUID();
    profileId = randomUUID();
    approvedAppId = randomUUID();
    submittedAppId = randomUUID();
    otherApprovedAppId = randomUUID();

    await ds.query(
      "INSERT INTO academic_years (id, name, start_date, end_date) VALUES (?, '2025-2026', '2025-09-01', '2026-08-31')",
      [yearId],
    );
    await ds.query(
      "INSERT INTO honor_titles (id, academic_year_id, code, name) VALUES (?, ?, 'SV5T', 'Sinh viên 5 tốt')",
      [titleId, yearId],
    );
    await ds.query(
      "INSERT INTO students (mssv, full_name_latest, faculty_unit_id, first_seen_at) VALUES ('2212345678', 'Nguyen Van A', ?, NOW())",
      [facultyId],
    );
    await ds.query(
      "INSERT INTO honor_profiles (id, mssv, full_name, class_name, faculty_unit_id) VALUES (?, '2212345678', 'Nguyen Van A', 'CNTT22A', ?)",
      [profileId, facultyId],
    );
    await ds.query(
      "INSERT INTO honor_applications (id, profile_id, title_id, faculty_unit_id, class_name, status, honor_highlight) VALUES (?, ?, ?, ?, 'CNTT22A', 'APPROVED', 'Thành tích xuất sắc từ DB')",
      [approvedAppId, profileId, titleId, facultyId],
    );

    const submittedProfileId = randomUUID();
    await ds.query(
      "INSERT INTO honor_profiles (id, mssv, full_name, class_name, faculty_unit_id) VALUES (?, '2299999999', 'Tran Thi B', 'CNTT22B', ?)",
      [submittedProfileId, facultyId],
    );
    await ds.query(
      "INSERT INTO honor_applications (id, profile_id, title_id, faculty_unit_id, class_name, status) VALUES (?, ?, ?, ?, 'CNTT22B', 'SUBMITTED')",
      [submittedAppId, submittedProfileId, titleId, facultyId],
    );

    const otherProfileId = randomUUID();
    await ds.query(
      "INSERT INTO honor_profiles (id, mssv, full_name, class_name, faculty_unit_id) VALUES (?, '2288888888', 'Le Van C', 'QTKD22A', ?)",
      [otherProfileId, otherFacultyId],
    );
    await ds.query(
      "INSERT INTO honor_applications (id, profile_id, title_id, faculty_unit_id, class_name, status) VALUES (?, ?, ?, ?, 'QTKD22A', 'APPROVED')",
      [otherApprovedAppId, otherProfileId, titleId, otherFacultyId],
    );
  });

  it("creates an audited publication, returns a valid PDF, and stores the accurate DB snapshot", async () => {
    const made = await as(app, admin)
      .post(templateUrl)
      .send(template)
      .expect(201);
    expect(made.body.config.signature.box).toMatchObject({
      x: 0.25,
      y: 0.89,
      w: 0.5,
      h: 0.07,
    });
    await request(app.getHttpServer())
      .patch("/api/honor-student-profiles/2212345678")
      .set("Authorization", `Bearer ${admin.token}`)
      .field("className", "CNTT22A")
      .attach("photo", PNG, {
        filename: "portrait.png",
        contentType: "image/png",
      })
      .expect(200);
    const input = {
      templateId: made.body.id,
      academicYear: "1999-2000", // bi ghi de boi DB
      awardTitle: "Fake Title", // bi ghi de boi DB
      students: [{ applicationId: approvedAppId }],
    };
    const created = await as(app, admin).post(url).send(input).expect(201);
    expect(created.body.studentCount).toBe(1);
    const pdf = await request(app.getHttpServer())
      .get(`${url}/${created.body.id}/pdf`)
      .set("Authorization", `Bearer ${admin.token}`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => callback(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe("%PDF-");
    const stored = await ds.query(
      "SELECT template_name, academic_year, award_title, student_count, student_data FROM honor_publications WHERE id = ?",
      [created.body.id],
    );
    expect(stored[0].template_name).toBe(template.name);
    expect(stored[0].academic_year).toBe("2025-2026");
    expect(stored[0].award_title).toBe("Sinh viên 5 tốt");
    expect(Number(stored[0].student_count)).toBe(1);
    const students =
      typeof stored[0].student_data === "string"
        ? JSON.parse(stored[0].student_data)
        : stored[0].student_data;
    expect(students[0]).toMatchObject({
      mssv: "2212345678",
      fullName: "Nguyen Van A",
      className: "CNTT22A",
      faculty: expect.any(String),
      achievementContent: "Thành tích xuất sắc từ DB",
    });
    const photos = await ds.query(
      "SELECT mssv, mime_type FROM honor_publication_photos WHERE publication_id = ?",
      [created.body.id],
    );
    expect(photos).toEqual([{ mssv: "2212345678", mime_type: "image/png" }]);
    const log = await ds.query(
      "SELECT action FROM audit_logs WHERE entity = 'honor_publication' AND entity_id = ?",
      [created.body.id],
    );
    expect(log.map((x: { action: string }) => x.action)).toEqual([
      "HONOR_PUBLICATION_CREATE",
      "HONOR_PUBLICATION_DOWNLOAD",
    ]);
    const filtered = await as(app, admin)
      .get(`${url}?q=2212345678&format=PDF&from=2020-01-01&to=2099-12-31`)
      .expect(200);
    expect(filtered.body.total).toBe(1);
    expect(filtered.body.items[0].id).toBe(created.body.id);
    const lowercaseName = await as(app, admin)
      .get(`${url}?q=nguyen%20van%20a`)
      .expect(200);
    expect(lowercaseName.body.total).toBe(1);
    expect(lowercaseName.body.items[0].id).toBe(created.body.id);
    await as(app, admin)
      .get(`${url}?from=2026-12-31&to=2026-01-01`)
      .expect(400);
  });

  it("rejects non-APPROVED applications for both PDF and rendered PNG/JPG exports", async () => {
    const made = await as(app, admin)
      .post(templateUrl)
      .send(template)
      .expect(201);
    const pdfRes = await as(app, admin)
      .post(url)
      .send({
        templateId: made.body.id,
        students: [{ applicationId: submittedAppId }],
      })
      .expect(409);
    expect(pdfRes.body.error?.code ?? pdfRes.body.code).toBe(
      "APPLICATION_NOT_APPROVED",
    );

    const pngRes = await as(app, admin)
      .post(`${url}/rendered`)
      .field(
        "payload",
        JSON.stringify({
          templateId: made.body.id,
          format: "PNG",
          students: [{ applicationId: submittedAppId }],
        }),
      )
      .attach("file", PNG, { filename: "honor.png", contentType: "image/png" })
      .expect(409);
    expect(pngRes.body.error?.code ?? pngRes.body.code).toBe(
      "APPLICATION_NOT_APPROVED",
    );
  });

  it("follows photo precedence: session upload > honor_profiles > honor_student_profiles", async () => {
    const made = await as(app, admin)
      .post(templateUrl)
      .send(template)
      .expect(201);

    // 1. Seed honor_student_profiles (JPG)
    await ds.query(
      "INSERT INTO honor_student_profiles (mssv, unit_id, class_name, photo_mime_type, photo_data, updated_by) VALUES ('2212345678', ?, 'CNTT22A', 'image/jpeg', ?, ?)",
      [facultyId, JPG, admin.id],
    );
    const fromFallback = await as(app, admin)
      .post(url)
      .send({ templateId: made.body.id, students: [{ applicationId: approvedAppId }] })
      .expect(201);
    const p1 = await ds.query(
      "SELECT mime_type FROM honor_publication_photos WHERE publication_id = ?",
      [fromFallback.body.id],
    );
    expect(p1).toEqual([{ mime_type: "image/jpeg" }]);

    // 2. Seed honor_profiles.portrait_file_id (PNG) -> beats honor_student_profiles
    const portraitFileId = randomUUID();
    await ds.query(
      "INSERT INTO honor_files (id, original_name, mime_type, size_bytes, sha256, data) VALUES (?, 'portrait.png', 'image/png', ?, ?, ?)",
      [portraitFileId, PNG.length, sha256(PNG), PNG],
    );
    await ds.query("UPDATE honor_profiles SET portrait_file_id = ? WHERE id = ?", [
      portraitFileId,
      profileId,
    ]);
    const fromProfile = await as(app, admin)
      .post(url)
      .send({ templateId: made.body.id, students: [{ applicationId: approvedAppId }] })
      .expect(201);
    const p2 = await ds.query(
      "SELECT mime_type FROM honor_publication_photos WHERE publication_id = ?",
      [fromProfile.body.id],
    );
    expect(p2).toEqual([{ mime_type: "image/png" }]);

    // 3. Session upload photoData (JPG) -> beats honor_profiles
    const fromSession = await as(app, admin)
      .post(url)
      .send({
        templateId: made.body.id,
        students: [
          {
            applicationId: approvedAppId,
            photoData: `data:image/jpeg;base64,${JPG.toString("base64")}`,
          },
        ],
      })
      .expect(201);
    const p3 = await ds.query(
      "SELECT mime_type FROM honor_publication_photos WHERE publication_id = ?",
      [fromSession.body.id],
    );
    expect(p3).toEqual([{ mime_type: "image/jpeg" }]);
  });

  it("lists APPROVED applications with unit scope and hasPortrait flag", async () => {
    await makeUser(ds, {
      email: "cntt@tdc.edu.vn",
      role: "FACULTY_MANAGER",
      unit: "CNTT",
    });
    const manager = await login(app, "cntt@tdc.edu.vn");
    const portraitFileId = randomUUID();
    await ds.query(
      "INSERT INTO honor_files (id, original_name, mime_type, size_bytes, sha256, data) VALUES (?, 'p.png', 'image/png', ?, ?, ?)",
      [portraitFileId, PNG.length, sha256(PNG), PNG],
    );
    await ds.query("UPDATE honor_profiles SET portrait_file_id = ? WHERE id = ?", [
      portraitFileId,
      profileId,
    ]);

    const res = await as(app, manager)
      .get(`/api/admin/honors/applications?status=APPROVED&titleId=${titleId}`)
      .expect(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0]).toMatchObject({
      id: approvedAppId,
      mssv: "2212345678",
      hasPortrait: true,
    });
  });

  it("stores and serves the exact PNG rendered by the browser Canvas", async () => {
    const made = await as(app, admin)
      .post(templateUrl)
      .send(template)
      .expect(201);
    const payload = {
      templateId: made.body.id,
      format: "PNG",
      students: [{ applicationId: approvedAppId }],
    };
    const created = await as(app, admin)
      .post(`${url}/rendered`)
      .field("payload", JSON.stringify(payload))
      .attach("file", PNG, { filename: "honor.png", contentType: "image/png" })
      .expect(201);
    const downloaded = await request(app.getHttpServer())
      .get(`${url}/${created.body.id}/file`)
      .set("Authorization", `Bearer ${admin.token}`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => callback(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect((downloaded.body as Buffer).equals(PNG)).toBe(true);
    const stored = await ds.query(
      "SELECT output_format FROM honor_publications WHERE id = ?",
      [created.body.id],
    );
    expect(stored[0].output_format).toBe("PNG");
  });

  it("rejects an image whose file signature differs from its declared format", async () => {
    const made = await as(app, admin)
      .post(templateUrl)
      .send(template)
      .expect(201);
    const payload = {
      templateId: made.body.id,
      format: "JPG",
      students: [{ applicationId: approvedAppId }],
    };
    await as(app, admin)
      .post(`${url}/rendered`)
      .field("payload", JSON.stringify(payload))
      .attach("file", PNG, { filename: "image.jpg", contentType: "image/jpeg" })
      .expect(400);
  });

  it("restricts Studio and student-photo APIs to SCHOOL_ADMIN", async () => {
    await makeUser(ds, {
      email: "manager@tdc.edu.vn",
      role: "FACULTY_MANAGER",
      unit: "CNTT",
    });
    const manager = await login(app, "manager@tdc.edu.vn");
    await as(app, manager).get(url).expect(403);
    await as(app, manager)
      .get("/api/honor-student-profiles/2212345678")
      .expect(403);
  });
});
