import { getMetadataArgsStorage } from 'typeorm';
import { ENTITIES, MIGRATIONS } from '../src/database/data-source';
import {
  HonorApplication, HonorCriterion, HonorCriterionEntry, HonorEvidence, HonorFile, HonorProfile,
  HonorPublication, HonorPublicationPhoto, HonorReviewLog, HonorStudentProfile, HonorTemplate, HonorTitle,
} from '../src/honors/entities';

describe('shared honors foundation registry', () => {
  it('registers the 10 mir review entities alongside the current D1/D2 entities once', () => {
    const sharedEntities = [
      HonorFile, HonorProfile, HonorTitle, HonorCriterion, HonorApplication, HonorCriterionEntry,
      HonorEvidence, HonorReviewLog, HonorTemplate, HonorPublication, HonorStudentProfile, HonorPublicationPhoto,
    ];
    const registered = new Set(ENTITIES);
    for (const entity of sharedEntities) expect(registered.has(entity)).toBe(true);

    const tableNames = ENTITIES.map((entity) => getMetadataArgsStorage().tables.find((table) => table.target === entity)?.name);
    expect(tableNames).toContain('honor_profiles');
    expect(tableNames).toContain('honor_titles');
    expect(tableNames).toContain('honor_criteria');
    expect(tableNames).toContain('honor_applications');
    expect(tableNames).toContain('honor_criterion_entries');
    expect(tableNames).toContain('honor_evidences');
    expect(tableNames).toContain('honor_review_logs');
    expect(new Set(tableNames).size).toBe(tableNames.length);
  });

  it('registers the additive integration migration and keeps schema sync disabled', () => {
    expect(MIGRATIONS.some((migration) => migration.name === 'IntegrateHonorsFoundation1795200000000')).toBe(true);
    expect(MIGRATIONS.some((migration) => migration.name === 'AddHonors1794000000000')).toBe(false);
  });
});
