import { Outlet } from 'react-router-dom';
import { ThemeToggle } from '../components/ThemeToggle';

export function AppLayout() {
  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <a href="/" className="app-brand">
            <span className="app-brand-icon">DocGen</span>
            <span className="app-brand-text">Documentation Generator</span>
          </a>
          <nav className="app-nav">
            <a href="/" className="nav-link">Home</a>
            <a href="/import" className="nav-link">Import</a>
            <a href="/projects" className="nav-link">Projects</a>
            <ThemeToggle />
          </nav>
        </div>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
      <footer className="app-footer">
        <p>AI-Powered Project Documentation Generator</p>
      </footer>
    </div>
  );
}
