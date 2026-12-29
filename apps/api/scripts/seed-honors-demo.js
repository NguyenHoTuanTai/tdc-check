const crypto = require('node:crypto');
const mysql = require('mysql2/promise');

const students = [
  ['24001IT0001', 'Nguyễn Minh Khôi', 'CD24TT1', 'CNTT'],
  ['24001IT0002', 'Trần Ngọc Hân', 'CD24TT1', 'CNTT'],
  ['24001IT0003', 'Lê Hoàng Phúc', 'CD24TT2', 'CNTT'],
  ['24001IT0004', 'Phạm Gia Huy', 'CD24TT2', 'CNTT'],
  ['24001KT0001', 'Võ Thị Thanh Trúc', 'CD24KT1', 'KT'],
  ['24001KT0002', 'Đặng Quốc Bảo', 'CD24KT1', 'KT'],
  ['24001KT0003', 'Huỳnh Thảo Vy', 'CD24KT2', 'KT'],
  ['24001DD0001', 'Bùi Tuấn Kiệt', 'CD24DT1', 'DDT'],
  ['24001DD0002', 'Nguyễn Khánh Linh', 'CD24DT1', 'DDT'],
  ['24001DL0001', 'Phan Mỹ Duyên', 'CD24DL1', 'DLKS'],
  ['24001DL0002', 'Đỗ Thành Nhân', 'CD24DL2', 'DLKS'],
  ['24001CK0001', 'Ngô Văn Dũng', 'CD24CK1', 'CK'],
  ['24001TA0001', 'Lâm Bảo Ngọc', 'CD24TA1', 'TA'],
];

const criteria = [
  ['Đạo đức tốt', true],
  ['Học tập tốt', true],
  ['Thể lực tốt', false],
  ['Tình nguyện tốt', false],
  ['Hội nhập tốt', false],
];

function textField(y, height = 0.06, options = {}) {
  return {
    x: 0.1,
    y,
    w: 0.8,
    h: height,
    fontSize: 5,
    align: 'center',
    color: '#1A1A1A',
    ...options,
  };
}

function templateConfig(primary, accent, compact = false) {
  const y = compact ? 0.3 : 0.4;
  return {
    font: { family: 'OpenSans' },
    colors: { primary, text: '#1A1A1A', accent },
    fields: {
      fullName: textField(y, 0.1, { fontSize: compact ? 6 : 8, bold: true }),
      className: textField(y + 0.12),
      faculty: textField(y + 0.2),
      awardTitle: textField(y - 0.14, 0.08, { fontSize: 6, color: primary, bold: true }),
      achievementContent: textField(y + 0.29, 0.12),
      mssv: textField(y + 0.43, 0.04, { fontSize: 3 }),
      academicYear: textField(y + 0.48, 0.04, { fontSize: 3 }),
      studentPhoto: {
        x: 0.4,
        y: compact ? 0.03 : 0.08,
        w: 0.2,
        h: 0.2,
        shape: 'CIRCLE',
      },
    },
    signature: {
      enabled: true,
      label: 'ĐẠI DIỆN NHÀ TRƯỜNG',
      signerName: 'Nguyễn Văn An',
      signerTitle: 'Hiệu trưởng',
      box: { x: 0.6, y: 0.88, w: 0.3, h: 0.08 },
    },
  };
}

const templates = [
  {
    name: 'DEMO - Giấy chứng nhận Sinh viên 5 tốt',
    type: 'CERTIFICATE',
    layout: 'A4_PRINT',
    status: 'ACTIVE',
    config: templateConfig('#0B3D91', '#C9A227'),
  },
  {
    name: 'DEMO - Khung ảnh Thành tích nổi bật',
    type: 'AVATAR_FRAME',
    layout: 'SQUARE_1_1',
    status: 'ACTIVE',
    config: templateConfig('#087E70', '#F2B544', true),
  },
  {
    name: 'DEMO - Banner Tuyên dương 2025-2026',
    type: 'BANNER',
    layout: 'LANDSCAPE_16_9',
    status: 'DRAFT',
    config: templateConfig('#7A1F3D', '#E9B949', true),
  },
];

const applications = [
  {
    mssv: '24001IT0001',
    status: 'APPROVED',
    highlight: 'Giải Nhất Olympic Tin học TDC 2026, GPA 3.88',
    reviews: ['PASSED', 'PASSED', 'PASSED', 'PASSED', 'PASSED'],
  },
  {
    mssv: '24001IT0002',
    status: 'NEEDS_INFO',
    decisionNote: 'Cần bổ sung giấy chứng nhận Thanh niên khỏe',
    reviews: ['PASSED', 'PASSED', 'NEEDS_INFO', 'PASSED', 'PASSED'],
  },
  {
    mssv: '24001KT0001',
    status: 'FACULTY_REVIEWED',
    highlight: 'Giải Nhì Ý tưởng Khởi nghiệp sinh viên cấp Thành',
    reviews: ['PASSED', 'PASSED', 'PASSED', 'PASSED', 'PENDING'],
  },
  {
    mssv: '24001KT0002',
    status: 'REJECTED',
    decisionNote: 'Tiêu chí Học tập tốt chưa đạt GPA tối thiểu',
    reviews: ['PASSED', 'FAILED', 'PASSED', 'PASSED', 'PENDING'],
  },
  {
    mssv: '24001DD0001',
    status: 'SUBMITTED',
    reviews: ['PENDING', 'PENDING', 'PENDING', 'PENDING', 'PENDING'],
  },
  {
    mssv: '24001DL0001',
    status: 'DRAFT',
    reviews: ['PENDING', 'PENDING', 'PENDING', 'PENDING', 'PENDING'],
  },
];

async function ensureTitle(conn, yearId) {
  const [rows] = await conn.query(
    'SELECT id FROM honor_titles WHERE academic_year_id = ? AND code = ?',
    [yearId, 'SV5T'],
  );
  if (rows.length > 0) return rows[0].id;

  const id = crypto.randomUUID();
  await conn.query(
    'INSERT INTO honor_titles (id, academic_year_id, code, name, description) VALUES (?, ?, ?, ?, ?)',
    [id, yearId, 'SV5T', 'Sinh viên 5 tốt', 'Đợt xét demo Sinh viên 5 tốt năm học 2025-2026'],
  );
  return id;
}

async function ensureCriteria(conn, titleId) {
  const ids = [];
  for (let i = 0; i < criteria.length; i++) {
    const [existing] = await conn.query(
      'SELECT id FROM honor_criteria WHERE title_id = ? AND sort_order = ? ORDER BY id LIMIT 1',
      [titleId, i + 1],
    );
    if (existing.length > 0) {
      ids.push(existing[0].id);
      continue;
    }
    const id = crypto.randomUUID();
    await conn.query(
      'INSERT INTO honor_criteria (id, title_id, sort_order, name, is_required, is_hard, max_files) VALUES (?, ?, ?, ?, 1, ?, 3)',
      [id, titleId, i + 1, criteria[i][0], criteria[i][1] ? 1 : 0],
    );
    ids.push(id);
  }
  return ids;
}

async function ensureTemplates(conn, adminId) {
  let inserted = 0;
  for (const template of templates) {
    const [existing] = await conn.query(
      'SELECT id FROM honor_templates WHERE name = ? AND deleted_at IS NULL LIMIT 1',
      [template.name],
    );
    if (existing.length > 0) continue;

    await conn.query(
      `INSERT INTO honor_templates
       (id, name, type, layout, status, background_file_id, config, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        template.name,
        template.type,
        template.layout,
        template.status,
        JSON.stringify(template.config),
        adminId,
        adminId,
      ],
    );
    inserted++;
  }
  return inserted;
}

async function main() {
  const { DB_HOST = '127.0.0.1', DB_PORT = '3306', DB_USER, DB_PASSWORD, DB_NAME } = process.env;
  if (!DB_USER || !DB_PASSWORD || !DB_NAME) {
    throw new Error('Thiếu DB_USER / DB_PASSWORD / DB_NAME; kiểm tra apps/api/.env trước khi chạy.');
  }

  const conn = await mysql.createConnection({
    host: DB_HOST,
    port: Number(DB_PORT),
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    timezone: 'Z',
  });

  try {
    await conn.beginTransaction();
    const [unitRows] = await conn.query('SELECT id, code FROM units');
    const unitByCode = Object.fromEntries(unitRows.map((unit) => [unit.code, unit.id]));
    if (!unitByCode.CNTT || !unitByCode.KT) {
      throw new Error('Thiếu khoa CNTT hoặc KT trong units. Hãy chạy migration:run trước.');
    }

    const [adminRows] = await conn.query(
      "SELECT id FROM admin_users WHERE role = 'SCHOOL_ADMIN' ORDER BY id LIMIT 1",
    );
    if (adminRows.length === 0) {
      throw new Error('Cần tạo tài khoản SCHOOL_ADMIN trước khi nạp dữ liệu demo.');
    }
    const adminId = adminRows[0].id;

    const profileByMssv = {};
    for (const [mssv, fullName, className, unitCode] of students) {
      const unitId = unitByCode[unitCode] || unitByCode.CNTT;
      await conn.query(
        'INSERT IGNORE INTO students (mssv, full_name_latest, faculty_unit_id, first_seen_at) VALUES (?, ?, ?, NOW(3))',
        [mssv, fullName, unitId],
      );

      const [profiles] = await conn.query('SELECT id FROM honor_profiles WHERE mssv = ?', [mssv]);
      let profileId;
      if (profiles.length > 0) {
        profileId = profiles[0].id;
      } else {
        profileId = crypto.randomUUID();
        await conn.query(
          `INSERT INTO honor_profiles
           (id, mssv, full_name, class_name, faculty_unit_id, created_by)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [profileId, mssv, fullName, className, unitId, adminId],
        );
      }
      profileByMssv[mssv] = { id: profileId, className, unitId };

      await conn.query(
        `INSERT IGNORE INTO honor_student_profiles
         (mssv, unit_id, class_name, updated_by)
         VALUES (?, ?, ?, ?)`,
        [mssv, unitId, className, adminId],
      );
    }

    const [yearRows] = await conn.query('SELECT id FROM academic_years WHERE name = ?', ['2025-2026']);
    let yearId;
    if (yearRows.length > 0) {
      yearId = yearRows[0].id;
    } else {
      yearId = crypto.randomUUID();
      await conn.query(
        'INSERT INTO academic_years (id, name, start_date, end_date) VALUES (?, ?, ?, ?)',
        [yearId, '2025-2026', '2025-09-01', '2026-08-31'],
      );
    }

    const titleId = await ensureTitle(conn, yearId);
    const criterionIds = await ensureCriteria(conn, titleId);
    let insertedApplications = 0;
    for (const application of applications) {
      const profile = profileByMssv[application.mssv];
      const [existing] = await conn.query(
        'SELECT id FROM honor_applications WHERE profile_id = ? AND title_id = ?',
        [profile.id, titleId],
      );
      let applicationId;
      if (existing.length > 0) {
        applicationId = existing[0].id;
      } else {
        applicationId = crypto.randomUUID();
        const submittedAt = application.status === 'DRAFT' ? null : new Date('2026-05-05T03:00:00.000Z');
        const reviewed = ['APPROVED', 'REJECTED', 'FACULTY_REVIEWED'].includes(application.status);
        await conn.query(
          `INSERT INTO honor_applications
           (id, profile_id, title_id, faculty_unit_id, class_name, status, honor_highlight,
            decision_note, submitted_at, reviewed_by, reviewed_at, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            applicationId,
            profile.id,
            titleId,
            profile.unitId,
            profile.className,
            application.status,
            application.highlight || null,
            application.decisionNote || null,
            submittedAt,
            reviewed ? adminId : null,
            reviewed ? new Date('2026-05-12T08:00:00.000Z') : null,
            adminId,
          ],
        );
        insertedApplications++;
      }

      for (let i = 0; i < criterionIds.length; i++) {
        const [entryRows] = await conn.query(
          'SELECT id FROM honor_criterion_entries WHERE application_id = ? AND criterion_id = ?',
          [applicationId, criterionIds[i]],
        );
        if (entryRows.length > 0) continue;
        const reviewStatus = application.reviews[i];
        const reviewed = reviewStatus !== 'PENDING';
        await conn.query(
          `INSERT INTO honor_criterion_entries
           (id, application_id, criterion_id, content, achieved_period, confirming_unit,
            review_status, review_note, reviewed_by, reviewed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(),
            applicationId,
            criterionIds[i],
            `Minh chứng ${criteria[i][0]} của sinh viên`,
            'Năm học 2025-2026',
            'Đoàn – Hội khoa',
            reviewStatus,
            reviewStatus === 'NEEDS_INFO'
              ? 'Vui lòng bổ sung ảnh giấy chứng nhận rõ dấu đỏ'
              : reviewStatus === 'FAILED'
                ? 'Chưa đủ mức tối thiểu quy định'
                : null,
            reviewed ? adminId : null,
            reviewed ? new Date('2026-05-12T08:00:00.000Z') : null,
          ],
        );
      }
    }

    const insertedTemplates = await ensureTemplates(conn, adminId);
    await conn.commit();
    console.log(
      `Đã nạp dữ liệu demo: ${students.length} hồ sơ sinh viên, ${insertedApplications} hồ sơ xét tuyên dương mới, ${insertedTemplates} mẫu vinh danh mới.`,
    );
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
