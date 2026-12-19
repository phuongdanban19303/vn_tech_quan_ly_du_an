import React from 'react';
import ProjectTasksPage from './ProjectTasksPage.jsx';

/**
 * Backward-compatible alias delegating directly to unified ProjectTasksPage (SPEC-016).
 */
export default function GlobalTasksPage({
  workspaceData = null,
  projects = [],
  bidPackages = [],
  projectTasks = [],
  users = [],
  searchQuery = '',
  loading = false,
  onRefreshWorkspace,
  onClaimTask,
  onUpdateTask,
  onCreateTask,
  onApplyTemplate,
  onDeleteTask,
  onOpenProject,
  onOpenBidPackage
}) {
  const effectiveTasks = Array.isArray(workspaceData?.tasks) ? workspaceData.tasks : projectTasks;

  return (
    <ProjectTasksPage
      projects={projects}
      bidPackages={bidPackages}
      tasks={effectiveTasks}
      users={users}
      searchQuery={searchQuery}
      loading={loading}
      onRefreshTasks={onRefreshWorkspace}
      onCreateTask={onCreateTask}
      onApplyTemplate={onApplyTemplate}
      onUpdateTask={onUpdateTask
        ? (taskId, patch, taskObj) => (taskObj ? onUpdateTask(taskObj, patch) : onUpdateTask(taskId, patch))
        : undefined}
      onClaimTask={onClaimTask
        ? (taskId, taskObj) => (taskObj ? onClaimTask(taskObj) : onClaimTask(taskId))
        : undefined}
      onDeleteTask={onDeleteTask}
      onOpenBidPackage={onOpenBidPackage}
      onOpenProject={onOpenProject}
      onJumpToBiddingStep={onOpenBidPackage ? (_step, bidId) => onOpenBidPackage(bidId) : undefined}
      onJumpToFulfillmentStep={onOpenProject ? (_step, projId) => onOpenProject(projId) : undefined}
    />
  );
}
