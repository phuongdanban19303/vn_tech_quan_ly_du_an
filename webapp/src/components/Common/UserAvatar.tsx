import React from 'react';

const AVATAR_PALETTE = [
  'bg-blue-500',
  'bg-indigo-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-violet-500',
  'bg-cyan-600',
  'bg-teal-600'
];

export function getVietnameseInitials(fullName?: string): string {
  const cleaned = String(fullName || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '?';
  const parts = cleaned.split(' ').filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  const middle = parts[parts.length - 2];
  const given = parts[parts.length - 1];
  return `${middle.charAt(0)}${given.charAt(0)}`.toUpperCase();
}

export function getAvatarColorClass(fullName?: string): string {
  const str = String(fullName || '').trim();
  if (!str) return AVATAR_PALETTE[0];
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

interface UserAvatarProps {
  name?: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'w-5 h-5 text-[9px]',
  sm: 'w-6 h-6 text-[10px]',
  md: 'w-8 h-8 text-xs'
};

export default function UserAvatar({ name = '', size = 'sm', className = '' }: UserAvatarProps) {
  const initials = getVietnameseInitials(name);
  const bg = getAvatarColorClass(name);
  return (
    <span
      title={name || 'Nhân sự'}
      aria-hidden="true"
      className={`inline-flex items-center justify-center rounded-full font-bold text-white shrink-0 select-none ${bg} ${SIZE_CLASSES[size]} ${className}`}
    >
      {initials}
    </span>
  );
}
