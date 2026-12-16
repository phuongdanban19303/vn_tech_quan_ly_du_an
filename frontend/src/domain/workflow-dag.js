import { DomainError, ERROR_CODES, requireNonEmptyString } from './errors.js';

export const STEP_STATUSES = Object.freeze({
  NOT_STARTED: 'not_started',
  IN_PROGRESS: 'in_progress',
  WAITING_REVIEW: 'waiting_review',
  COMPLETED: 'completed',
  BLOCKED: 'blocked'
});

const ACTIVE_TRANSITION_TARGETS = new Set([
  STEP_STATUSES.IN_PROGRESS,
  STEP_STATUSES.WAITING_REVIEW,
  STEP_STATUSES.COMPLETED
]);

const MAX_PERCENT = 100;

/**
 * Detect whether workflow step dependencies contain any cycle or self-dependency.
 * @param {Array<{ id: string, dependsOn?: string[] }>} steps
 * @returns {boolean}
 */
export function detectCycle(steps = []) {
  const stepMap = new Map(steps.map((step) => [step.id, step]));
  const state = new Map(); // 0/undefined = unvisited, 1 = visiting, 2 = visited

  function hasCycleFrom(stepId) {
    const currentState = state.get(stepId);
    if (currentState === 1) {
      return true;
    }
    if (currentState === 2) {
      return false;
    }
    state.set(stepId, 1);
    const step = stepMap.get(stepId);
    const deps = step && Array.isArray(step.dependsOn) ? step.dependsOn : [];
    for (const depId of deps) {
      if (depId === stepId || (stepMap.has(depId) && hasCycleFrom(depId))) {
        return true;
      }
    }
    state.set(stepId, 2);
    return false;
  }

  for (const step of steps) {
    if (hasCycleFrom(step.id)) {
      return true;
    }
  }
  return false;
}

/**
 * Validate step dependency references and ensure the DAG has no cycles.
 * @param {Array<{ id: string, dependsOn?: string[] }>} steps
 */
export function validateStepDependencies(steps = []) {
  const stepIds = new Set(steps.map((step) => step.id));
  for (const step of steps) {
    const deps = Array.isArray(step.dependsOn) ? step.dependsOn : [];
    for (const depId of deps) {
      if (depId === step.id) {
        throw new DomainError(
          ERROR_CODES.CYCLE_DETECTED,
          400,
          `Bước "${step.id}" không thể tự phụ thuộc vào chính nó.`
        );
      }
      if (!stepIds.has(depId)) {
        throw new DomainError(
          ERROR_CODES.ENTITY_NOT_FOUND,
          404,
          `Bước tiên quyết "${depId}" không tồn tại trong quy trình.`
        );
      }
    }
  }

  if (detectCycle(steps)) {
    throw new DomainError(
      ERROR_CODES.CYCLE_DETECTED,
      400,
      'Phụ thuộc giữa các bước tạo thành vòng lặp (cycle).'
    );
  }
}

/**
 * Group workflow steps into parallel execution layers using Kahn's topological sort.
 * @param {Array<Record<string, any>>} steps
 * @returns {Array<Array<Record<string, any>>>}
 */
export function computeExecutionLayers(steps = []) {
  validateStepDependencies(steps);
  const inDegree = new Map();
  const dependents = new Map();

  for (const step of steps) {
    const deps = Array.isArray(step.dependsOn) ? step.dependsOn : [];
    inDegree.set(step.id, deps.length);
    dependents.set(step.id, []);
  }
  for (const step of steps) {
    for (const depId of step.dependsOn || []) {
      dependents.get(depId).push(step.id);
    }
  }

  const stepMap = new Map(steps.map((step) => [step.id, step]));
  const layers = [];
  let readyIds = steps.filter((step) => inDegree.get(step.id) === 0).map((step) => step.id);

  while (readyIds.length > 0) {
    layers.push(readyIds.map((id) => stepMap.get(id)));
    const nextReady = [];
    for (const id of readyIds) {
      for (const dependentId of dependents.get(id)) {
        const nextDegree = inDegree.get(dependentId) - 1;
        inDegree.set(dependentId, nextDegree);
        if (nextDegree === 0) {
          nextReady.push(dependentId);
        }
      }
    }
    readyIds = nextReady;
  }

  return layers;
}

/**
 * Check if a step can transition to targetStatus based on prerequisite step completions.
 * @param {string} stepId
 * @param {string} targetStatus
 * @param {Array<Record<string, any>>} steps
 * @returns {{ allowed: boolean, blockingStepIds: string[], blockingStepNames: string[] }}
 */
export function canTransitionStepStatus(stepId, targetStatus, steps = []) {
  const id = requireNonEmptyString(stepId, 'ID bước');
  const stepMap = new Map(steps.map((step) => [step.id, step]));
  const step = stepMap.get(id);
  if (!step) {
    throw new DomainError(ERROR_CODES.ENTITY_NOT_FOUND, 404, `Không tìm thấy bước "${id}".`);
  }

  if (!ACTIVE_TRANSITION_TARGETS.has(targetStatus)) {
    return { allowed: true, blockingStepIds: [], blockingStepNames: [] };
  }

  const blocking = (step.dependsOn || [])
    .map((depId) => stepMap.get(depId))
    .filter((dep) => dep && dep.status !== STEP_STATUSES.COMPLETED);

  return {
    allowed: blocking.length === 0,
    blockingStepIds: blocking.map((dep) => dep.id),
    blockingStepNames: blocking.map((dep) => dep.name || dep.id)
  };
}

/**
 * Throw DomainError if a step cannot transition to targetStatus due to incomplete prerequisites.
 * @param {string} stepId
 * @param {string} targetStatus
 * @param {Array<Record<string, any>>} steps
 */
export function assertCanTransitionStepStatus(stepId, targetStatus, steps = []) {
  const result = canTransitionStepStatus(stepId, targetStatus, steps);
  if (!result.allowed) {
    throw new DomainError(
      ERROR_CODES.PREREQUISITE_NOT_COMPLETED,
      409,
      `Chưa thể thực hiện vì các bước tiên quyết chưa hoàn thành: ${result.blockingStepNames.join(', ')}.`
    );
  }
}

/**
 * Calculate rounded progress percentage (0..100) for a workflow step.
 * @param {Record<string, any>} step
 * @returns {number}
 */
export function calculateStepProgress(step) {
  if (!step || typeof step !== 'object') {
    return 0;
  }
  if (step.status === STEP_STATUSES.COMPLETED) {
    return MAX_PERCENT;
  }
  const tasks = Array.isArray(step.tasks) ? step.tasks : [];
  if (tasks.length === 0) {
    const direct = Number(step.progressPercent || 0);
    return Math.min(MAX_PERCENT, Math.max(0, Math.round(direct)));
  }

  const total = tasks.reduce((sum, task) => {
    const val = task.status === STEP_STATUSES.COMPLETED ? MAX_PERCENT : Number(task.progressPercent || 0);
    return sum + Math.min(MAX_PERCENT, Math.max(0, val));
  }, 0);
  return Math.round(total / tasks.length);
}

/**
 * Calculate overall project progress percentage across workflow steps.
 * @param {Array<Record<string, any>>} steps
 * @returns {number}
 */
export function calculateProjectProgress(steps = []) {
  if (!Array.isArray(steps) || steps.length === 0) {
    return 0;
  }
  const total = steps.reduce((sum, step) => sum + calculateStepProgress(step), 0);
  return Math.round(total / steps.length);
}

/**
 * Determine whether a step or task is past dueDate without being completed.
 * @param {{ dueDate?: string | null, status?: string }} item
 * @param {string} referenceDateIso
 * @returns {boolean}
 */
export function isOverdue(item, referenceDateIso) {
  if (!item || !item.dueDate || item.status === STEP_STATUSES.COMPLETED) {
    return false;
  }
  return item.dueDate < referenceDateIso;
}
