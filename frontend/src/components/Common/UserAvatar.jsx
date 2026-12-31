import React from 'react';

const AVATAR_COLORS = Object.freeze([
  'bg-blue-500',
  'bg-indigo-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-cyan-600',
  'bg-violet-500',
  'bg-teal-600'
]);

const SIZE_CLASSES = Object.freeze({
  xs: 'w-4 h-4 text-[8px]',
  sm: 'w-5 h-5 text-[9px]',
  md: 'w-6 h-6 text-[10px]',
  lg: 'w-7 h-7 text-[11px]'
});

/**
 * Extract 2 Vietnamese initials from middle name + given name (last 2 words).
 * Examples:
 *  - "Nguyễn Văn Luận" -> "VL"
 *  - "Phan Duy Phương" -> "DP"
 *  - "Duy Phương" -> "DP"
 *  - "Nguyễn Thị Ngọc Điệp" -> "NĐ"
 *  - "Admin" -> "AD"
 */
export function getVietnameseInitials(fullName) {
  if (!fullName || typeof fullName !== 'string') {
    return '?';
  }
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    const word = parts[0];
    return word.slice(0, 2).toLocaleUpperCase('vi-VN');
  }
  const middleWord = parts[parts.length - 2];
  const givenWord = parts[parts.length - 1];
  const firstChar = Array.from(middleWord)[0] || '';
  const secondChar = Array.from(givenWord)[0] || '';
  return `${firstChar}${secondChar}`.toLocaleUpperCase('vi-VN');
}

export function getAvatarColorClass(name) {
  if (!name || typeof name !== 'string' || !name.trim()) {
    return AVATAR_COLORS[0];
  }
  let hash = 0;
  const normalized = name.trim().toLowerCase();
  for (let i = 0; i < normalized.length; i += 1) {
    hash = ((hash << 5) - hash + normalized.charCodeAt(i)) | 0;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export default function UserAvatar({ name = '', size = 'sm', className = '' }) {
  const initials = getVietnameseInitials(name);
  const colorCls = getAvatarColorClass(name);
  const sizeCls = SIZE_CLASSES[size] || SIZE_CLASSES.sm;

  return (
    <span
      aria-hidden="true"
      title={name || undefined}
      className={`inline-flex items-center justify-center rounded-full text-white font-bold tracking-tight shrink-0 select-none ${colorCls} ${sizeCls} ${className}`}
    >
      {initials}
    </span>
  );
}
