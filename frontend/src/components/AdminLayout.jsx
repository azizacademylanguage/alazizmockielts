import { useNavigate, useLocation } from 'react-router-dom';
import '../styles/adminLayout.css';

const NAV_ITEMS = [
  {
    key: 'tests',
    label: 'Mock Tests',
    path: '/admin/tests',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="16" rx="2" /><path d="M8 9h8M8 13h5" />
      </svg>
    ),
  },
  {
    key: 'results',
    label: 'Results',
    path: '/admin/dashboard',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 3v18h18" /><path d="M18.7 8l-5.1 5.1-2.8-2.8L7 14" />
      </svg>
    ),
  },
  {
    key: 'stats',
    label: 'Statistics',
    path: '/admin/stats',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="12" width="4" height="8" /><rect x="10" y="7" width="4" height="13" /><rect x="17" y="3" width="4" height="17" />
      </svg>
    ),
  },
];

export default function AdminLayout({ children, title, subtitle, backTo }) {
  const navigate = useNavigate();
  const location = useLocation();

  function handleLogout() {
    localStorage.removeItem('admin_token');
    localStorage.removeItem('admin_username');
    navigate('/admin/login');
  }

  const isResultsActive = location.pathname.startsWith('/admin/dashboard') || location.pathname.startsWith('/admin/attempt');
  const isStatsActive = location.pathname.startsWith('/admin/stats');
  const isTestsActive = location.pathname.startsWith('/admin/tests');
  const activeMap = { tests: isTestsActive, results: isResultsActive, stats: isStatsActive };

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="admin-sidebar-brand">
          <div className="admin-sidebar-logo-mark">
            <img src="/brand/logo.png" alt="AL-AZIZ Academy logo" />
          </div>
          <div>
            <div className="admin-sidebar-logo">AL-AZIZ<span>.</span></div>
            <div className="admin-sidebar-tag">ACADEMY ADMIN</div>
          </div>
        </div>

        <nav className="admin-sidebar-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.key}
              className={`admin-nav-item ${activeMap[item.key] ? 'active' : ''}`}
              onClick={() => navigate(item.path)}
            >
              <span className="admin-nav-icon">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>

        <div className="admin-sidebar-footer">
          <div className="admin-sidebar-user">
            <div className="admin-sidebar-avatar">A</div>
            <div>
              <div className="admin-sidebar-username">admin</div>
              <div className="admin-sidebar-role">Administrator</div>
            </div>
          </div>
          <button className="admin-sidebar-logout" onClick={handleLogout}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            Log out
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <div className="admin-main-header">
          {backTo && (
            <button className="admin-back-link" onClick={() => navigate(backTo)}>
              ← Back to results
            </button>
          )}
          <div className="admin-main-title">{title}</div>
          {subtitle && <div className="admin-main-subtitle">{subtitle}</div>}
        </div>
        <div className="admin-main-body">
          {children}
        </div>
      </main>
    </div>
  );
}
