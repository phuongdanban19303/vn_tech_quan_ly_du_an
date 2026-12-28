/**
 * Pure helpers for SPEC-026 2-tier Project Workspace navigation:
 * unifies Bid Packages (GĐ1) and Execution Projects (GĐ2) without duplicates,
 * derives soft-lock status (`isExecutionUnlocked`), and scopes tasks/documents.
 */

import {
  RECORD_TYPES,
  getEnabledG1StepNumbers,
  getEnabledG2StepNumbers,
  getEnabledStepsForRecord,
  isContractRecord,
  normalizeRecordType
} from '../domain/record-workflow.js';

export const ENTITY_STAGES = Object.freeze({
  BIDDING: 'bidding',
  EXECUTION: 'execution',
  COMPLETED: 'completed'
});

function isNonEmptyString(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

/**
 * Determine whether GĐ2 (Execution) is unlocked for a bid/project pair.
 * Unlocked when a real project exists OR GĐ1 Step 4 contract is signed (`da_ky`).
 * @param {Record<string, any> | null} project
 * @param {Record<string, any> | null} bid
 * @returns {boolean}
 */
export function isEntityExecutionUnlocked(project, bid) {
  if (project && isNonEmptyString(project.id)) return true;
  if (bid?.linkedProjectId && isNonEmptyString(bid.linkedProjectId)) return true;
  return bid?.step4?.signStatus === 'da_ky';
}

function resolveStage(project, bid) {
  if (project) {
    const status = String(project.status || '').toLowerCase();
    if (status === 'completed' || status === 'done' || status === 'closed') {
      return ENTITY_STAGES.COMPLETED;
    }
    return ENTITY_STAGES.EXECUTION;
  }
  if (bid?.step4?.signStatus === 'da_ky' || bid?.overallStatus === 'won_contract_signed') {
    return ENTITY_STAGES.EXECUTION;
  }
  return ENTITY_STAGES.BIDDING;
}

/**
 * Unify Bid Packages and Projects into a deduplicated list for ProjectsHubPage & Sidebar.
 * @param {Array<Record<string, any>>} projects
 * @param {Array<Record<string, any>>} bidPackages
 * @returns {Array<Record<string, any>>}
 */
export function buildUnifiedProjectEntities(projects = [], bidPackages = []) {
  const safeProjects = Array.isArray(projects) ? projects.filter((p) => p && isNonEmptyString(p.id)) : [];
  const safeBids = Array.isArray(bidPackages) ? bidPackages.filter((b) => b && isNonEmptyString(b.id)) : [];

  const projectById = new Map(safeProjects.map((p) => [p.id, p]));
  const bidById = new Map(safeBids.map((b) => [b.id, b]));
  const consumedProjectIds = new Set();
  const entities = [];

  for (const bid of safeBids) {
    const linkedProject = bid.linkedProjectId ? (projectById.get(bid.linkedProjectId) || null) : null;
    const projectBySource = !linkedProject
      ? safeProjects.find((p) => p.sourceBidPackageId === bid.id) || null
      : null;
    const resolvedProject = linkedProject || projectBySource;
    if (resolvedProject) {
      consumedProjectIds.add(resolvedProject.id);
    }

    const recordType = normalizeRecordType(resolvedProject?.recordType || bid.recordType);
    const enabledSteps = getEnabledStepsForRecord({
      recordType,
      enabledSteps: resolvedProject?.enabledSteps ?? bid.enabledSteps
    });
    entities.push({
      key: resolvedProject ? `proj:${resolvedProject.id}` : `bid:${bid.id}`,
      code: resolvedProject?.code || bid.code || '',
      name: resolvedProject?.name || bid.displayName || bid.baseName || bid.code || '',
      projectId: resolvedProject?.id || bid.linkedProjectId || null,
      bidPackageId: bid.id,
      recordType,
      enabledSteps,
      enabledG1Steps: getEnabledG1StepNumbers({ recordType, enabledSteps }),
      enabledG2Steps: getEnabledG2StepNumbers({ recordType, enabledSteps }),
      stage: resolveStage(resolvedProject, bid),
      isExecutionUnlocked: isEntityExecutionUnlocked(resolvedProject, bid),
      linkedProject: resolvedProject,
      linkedBid: bid
    });
  }

  for (const project of safeProjects) {
    if (consumedProjectIds.has(project.id)) continue;
    const linkedBid = project.sourceBidPackageId ? (bidById.get(project.sourceBidPackageId) || null) : null;
    const recordType = normalizeRecordType(project.recordType || linkedBid?.recordType);
    const enabledSteps = getEnabledStepsForRecord({
      recordType,
      enabledSteps: project.enabledSteps ?? linkedBid?.enabledSteps
    });
    entities.push({
      key: `proj:${project.id}`,
      code: project.code || linkedBid?.code || '',
      name: project.name || linkedBid?.displayName || project.code || '',
      projectId: project.id,
      bidPackageId: linkedBid?.id || project.sourceBidPackageId || null,
      recordType,
      enabledSteps,
      enabledG1Steps: getEnabledG1StepNumbers({ recordType, enabledSteps }),
      enabledG2Steps: getEnabledG2StepNumbers({ recordType, enabledSteps }),
      stage: resolveStage(project, linkedBid),
      isExecutionUnlocked: true,
      linkedProject: project,
      linkedBid
    });
  }

  return entities;
}

/**
 * Look up a UnifiedEntity by `key` (`proj:<id>` / `bid:<id>`), raw `projectId`, or `bidPackageId`.
 * @param {Array<Record<string, any>>} entities
 * @param {string | null | undefined} keyOrId
 * @returns {Record<string, any> | null}
 */
export function resolveEntityContext(entities, keyOrId) {
  if (!Array.isArray(entities) || entities.length === 0 || !isNonEmptyString(keyOrId)) {
    return null;
  }
  const clean = keyOrId.trim();
  const byKey = entities.find((e) => e && e.key === clean);
  if (byKey) return byKey;

  if (clean.startsWith('bid:')) {
    const bidId = clean.slice(4);
    return entities.find((e) => e && e.bidPackageId === bidId) || null;
  }
  if (clean.startsWith('proj:')) {
    const projId = clean.slice(5);
    return entities.find((e) => e && e.projectId === projId) || null;
  }

  return entities.find((e) => e && (e.projectId === clean || e.bidPackageId === clean)) || null;
}

/**
 * Filter project tasks belonging to the active unified entity context.
 * @param {Array<Record<string, any>>} tasks
 * @param {Record<string, any> | null | undefined} entity
 * @returns {Array<Record<string, any>>}
 */
export function filterProjectScopedTasks(tasks, entity) {
  if (!Array.isArray(tasks) || !entity) return [];
  return tasks.filter((task) => {
    if (!task) return false;
    if (entity.bidPackageId && task.bidPackageId === entity.bidPackageId) return true;
    if (entity.projectId && task.projectId === entity.projectId) return true;
    return false;
  });
}

/**
 * Filter project documents belonging to the active unified entity context.
 * @param {Array<Record<string, any>>} docs
 * @param {Record<string, any> | null | undefined} entity
 * @returns {Array<Record<string, any>>}
 */
export function filterProjectScopedDocs(docs, entity) {
  if (!Array.isArray(docs) || !entity) return [];
  return docs.filter((doc) => {
    if (!doc) return false;
    if (entity.bidPackageId && doc.bidPackageId === entity.bidPackageId) return true;
    if (entity.projectId && doc.projectId === entity.projectId) return true;
    return false;
  });
}
