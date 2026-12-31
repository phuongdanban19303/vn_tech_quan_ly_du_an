import React from 'react';
import { UserPlus, Users, X } from 'lucide-react';
import UserAvatar from './UserAvatar.jsx';

/**
 * Multi-assignee selector supporting any number of assignees (no 2-person limit).
 * Displays selected assignees as removable chips and provides a dropdown to add more.
 */
export default function TaskAssigneeTabs({
  users = [],
  assigneeIds,
  onChangeAssigneeIds,
  primaryId = '',
  secondaryId = '',
  onChangePrimary,
  onChangeSecondary,
  disabled = false,
  disabledPrimary = false,
  renderUserLabel = (u) => u.fullName
}) {
  const isDisabled = Boolean(disabled || disabledPrimary);
  const selectedIds = Array.isArray(assigneeIds)
    ? Array.from(new Set(assigneeIds.filter(Boolean)))
    : Array.from(new Set([primaryId, secondaryId].filter(Boolean)));

  const emitChange = (nextIds) => {
    const clean = Array.from(new Set((nextIds || []).filter(Boolean)));
    if (typeof onChangeAssigneeIds === 'function') {
      onChangeAssigneeIds(clean);
      return;
    }
    onChangePrimary?.(clean[0] || '');
    onChangeSecondary?.(clean[1] || '');
  };

  const userMap = new Map(users.map((u) => [u.id, u]));
  const availableUsers = users.filter((u) => u && u.id && !selectedIds.includes(u.id));

  const handleAdd = (userId) => {
    if (!userId || selectedIds.includes(userId)) return;
    emitChange([...selectedIds, userId]);
  };

  const handleRemove = (userId) => {
    emitChange(selectedIds.filter((id) => id !== userId));
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 space-y-2 text-xs">
      <div className="flex flex-wrap items-center gap-1.5 min-h-[26px]">
        {selectedIds.length === 0 ? (
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
            <Users className="w-3.5 h-3.5 shrink-0" />
            Chưa chọn người thực hiện (Chờ nhận việc)
          </span>
        ) : (
          selectedIds.map((uid, idx) => {
            const user = userMap.get(uid);
            const label = user ? renderUserLabel(user) : uid;
            return (
              <span
                key={uid}
                className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-semibold"
              >
                <UserAvatar name={user?.fullName || label} size="sm" />
                <span className="text-blue-500 font-bold">#{idx + 1}</span>
                <span>{label}</span>
                {!isDisabled && (
                  <button
                    type="button"
                    aria-label={`Bỏ ${user?.fullName || uid}`}
                    onClick={() => handleRemove(uid)}
                    className="ml-0.5 rounded-full p-0.5 text-blue-500 hover:bg-blue-100 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            );
          })
        )}
      </div>

      {!isDisabled && availableUsers.length > 0 && (
        <div className="flex items-center gap-1.5">
          <UserPlus className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <select
            aria-label="Thêm người thực hiện"
            value=""
            onChange={(e) => handleAdd(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white text-xs text-slate-700"
          >
            <option value="">-- + Thêm người thực hiện --</option>
            {availableUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {renderUserLabel(u)}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
