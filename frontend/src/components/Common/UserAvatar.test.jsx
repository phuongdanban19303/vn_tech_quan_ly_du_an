import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import UserAvatar, { getAvatarColorClass, getVietnameseInitials } from './UserAvatar.jsx';

describe('UserAvatar & getVietnameseInitials', () => {
  it('extracts initials from middle name + given name (last 2 words) for Vietnamese names', () => {
    expect(getVietnameseInitials('Nguyễn Văn Luận')).toBe('VL');
    expect(getVietnameseInitials('Phan Duy Phương')).toBe('DP');
    expect(getVietnameseInitials('Duy Phương')).toBe('DP');
    expect(getVietnameseInitials('Nguyễn Thị Ngọc Điệp')).toBe('NĐ');
    expect(getVietnameseInitials('Admin')).toBe('AD');
    expect(getVietnameseInitials('')).toBe('?');
    expect(getVietnameseInitials(null)).toBe('?');
  });

  it('produces deterministic color class and renders circular avatar with initials', () => {
    const color1 = getAvatarColorClass('Nguyễn Văn Luận');
    const color2 = getAvatarColorClass('Nguyễn Văn Luận');
    expect(color1).toBe(color2);

    render(<UserAvatar name="Nguyễn Văn Luận" size="md" />);
    expect(screen.getByText('VL')).toBeInTheDocument();
  });
});
