import { Outlet } from 'react-router-dom';

export function PrintLayout() {
  return (
    <main
      id="main-content"
      className="min-h-screen bg-surface-container-low print:bg-white text-on-surface"
    >
      <Outlet />
    </main>
  );
}
