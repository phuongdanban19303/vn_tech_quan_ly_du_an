import React, { createContext, useContext, useMemo } from 'react';
import {
  SYSTEM_ROLE_LABELS,
  SYSTEM_ROLES,
  canEditTask as domainCanEditTask,
  canModifyDocument as domainCanModifyDocument,
  isLeader as domainIsLeader
} from '../domain/auth-rbac.js';

const DEFAULT_FALLBACK_AUTH = Object.freeze({
  currentUser: { id: 'user-1', fullName: 'Leader', systemRole: SYSTEM_ROLES.LEADER, active: true },
  isLeader: true,
  isStaff: false,
  roleLabel: SYSTEM_ROLE_LABELS.LEADER,
  canEditTask: () => true,
  canModifyDoc: () => ({ allowed: true, reason: '' }),
  onToggleAttachmentApproval: null,
  onRemoveAttachment: null
});

const AuthContext = createContext(DEFAULT_FALLBACK_AUTH);

export function AuthProvider({
  currentUser,
  onToggleAttachmentApproval = null,
  onRemoveAttachment = null,
  children
}) {
  const value = useMemo(() => {
    const leader = domainIsLeader(currentUser);
    return {
      currentUser,
      isLeader: leader,
      isStaff: Boolean(currentUser) && !leader,
      roleLabel: leader ? SYSTEM_ROLE_LABELS.LEADER : SYSTEM_ROLE_LABELS.STAFF,
      canEditTask: (task) => domainCanEditTask(currentUser, task),
      canModifyDoc: (docOrFile, ownerAssigneeId) =>
        domainCanModifyDocument(currentUser, docOrFile, ownerAssigneeId),
      onToggleAttachmentApproval,
      onRemoveAttachment
    };
  }, [currentUser, onToggleAttachmentApproval, onRemoveAttachment]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
