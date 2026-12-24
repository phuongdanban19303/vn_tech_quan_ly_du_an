import React, { useState } from 'react';
import { UserPlus, Users } from 'lucide-react';

/**
 * Dual-assignee selector with 2 tabs: "Chính" (primary) and "Phụ" (secondary).
 * Clicking "Thêm người thứ 2" switches directly to the "Phụ" tab.
 */
export default function TaskAssigneeTabs({
  users = [],
  primaryId = '',
  secondaryId = '',
  onChangePrimary,
  onChangeSecondary,
  disabledPrimary = false,
  disabledSecondary = false,
  renderUserLabel = (u) => u.fullName
}) {
  const [activeRoleTab, setActiveRoleTab] = useState('primary'); // primary | secondary
  const primaryUser = users.find((u) => u.id === primaryId);
  const secondaryUser = users.find((u) => u.id === secondaryId);

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          <button
            type="button"
            onClick={() => setActiveRoleTab('primary')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
              activeRoleTab === 'primary'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Users className="w-3 h-3" />
            Chính {primaryUser ? `(${primaryUser.fullName})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setActiveRoleTab('secondary')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
              activeRoleTab === 'secondary'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <UserPlus className="w-3 h-3" />
            Phụ {secondaryUser ? `(${secondaryUser.fullName})` : ''}
          </button>
        </div>

        {!secondaryId && activeRoleTab === 'primary' && !disabledSecondary && (
          <button
            type="button"
            onClick={() => setActiveRoleTab('secondary')}
            className="text-[11px] font-semibold text-indigo-600 hover:underline cursor-pointer"
          >
            + Thêm người thứ 2 (Phụ)
          </button>
        )}
      </div>

      {activeRoleTab === 'primary' ? (
        <select
          aria-label="Người thực hiện chính"
          disabled={disabledPrimary}
          value={primaryId}
          onChange={(e) => {
            const next = e.target.value;
            onChangePrimary(next);
            if (next && next === secondaryId) {
              onChangeSecondary('');
            }
          }}
          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white disabled:bg-slate-100"
        >
          <option value="">-- Để trống (Chờ nhận việc) --</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {renderUserLabel(u)}
            </option>
          ))}
        </select>
      ) : (
        <select
          aria-label="Người thực hiện phụ"
          disabled={disabledSecondary}
          value={secondaryId}
          onChange={(e) => onChangeSecondary(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white disabled:bg-slate-100"
        >
          <option value="">-- Chưa chọn người phụ --</option>
          {users
            .filter((u) => !primaryId || u.id !== primaryId)
            .map((u) => (
              <option key={u.id} value={u.id}>
                {renderUserLabel(u)}
              </option>
            ))}
        </select>
      )}
    </div>
  );
}
