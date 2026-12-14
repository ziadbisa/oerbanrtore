import { Outlet } from 'react-router-dom';

export function PrintLayout() {
  return (
    <div className="min-h-screen bg-surface-container-low print:bg-white text-on-surface">
      <Outlet />
    </div>
  );
}
