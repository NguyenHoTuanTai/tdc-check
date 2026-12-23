// Shared honors domain barrel. D1/D2 models are canonical for design/export;
// the review workflow models are integrated from the 10 mir foundation.
export { HonorFile } from '../../honor-templates/honor-file.entity';
export { HonorTemplate } from '../../honor-templates/honor-template.entity';
export type { HonorTemplateConfig, TemplateBox, TemplatePhotoField, TemplateTextField } from '../../honor-templates/honor-template.entity';
export { HonorPublication } from '../../honor-publications/honor-publication.entity';
export { HonorPublicationPhoto } from '../../honor-publications/honor-publication-photo.entity';
export { HonorStudentProfile } from '../../honor-publications/honor-student-profile.entity';
export { HonorProfile } from './honor-profile.entity';
export { HonorCriterion, HonorTitle } from './honor-title.entity';
export {
  HONOR_APPLICATION_STATUSES, HONOR_CRITERION_STATUSES, HonorApplication, HonorCriterionEntry, HonorEvidence, HonorReviewLog,
} from './honor-application.entity';
export type { HonorApplicationStatus, HonorCriterionStatus } from './honor-application.entity';
export type { HonorTemplateType as HonorTemplateKind } from '../../honor-templates/honor-templates.constants';
export type HonorPublicationFormat = 'PNG' | 'JPG' | 'PDF';
