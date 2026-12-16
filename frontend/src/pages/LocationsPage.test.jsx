import React, { useState } from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import LocationsPage from './LocationsPage.jsx';
import { createDataStore } from '../services/dataStore.js';

function Harness() {
  const [store] = useState(() => createDataStore());
  const [, setTick] = useState(0);
  const state = store.getState();
  const project = state.projects.find((p) => p.id === 'proj-yb04');

  return (
    <LocationsPage
      project={project}
      locations={state.locations}
      allocations={state.allocations.filter((a) => a.projectId === project.id)}
      products={state.products}
      onAddLocation={(input) => {
        const res = store.addLocation(input);
        setTick((t) => t + 1);
        return res;
      }}
    />
  );
}

describe('T13: LocationsPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('tự động cộng gộp thiết bị từ Điểm A + Điểm B lên Phân hiệu 2 và không còn khối hồ sơ', () => {
    render(<Harness />);
    expect(screen.getByText(/Tự động cộng gộp từ 2 cơ sở bên dưới/i)).toBeInTheDocument();
    expect(screen.getByText('105')).toBeInTheDocument();
    expect(screen.getByText('300')).toBeInTheDocument();
    expect(screen.queryByText(/Hồ sơ gắn với cấp này/i)).not.toBeInTheDocument();
  });
});
