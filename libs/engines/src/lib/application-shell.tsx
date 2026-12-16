import { Component, lazy, Suspense, useMemo, useState, type ErrorInfo, type ReactNode } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import type { ApplicationModule, IconName } from '@nstack/core';
import { Badge, Button, Dropdown, EmptyState, Icon, Input, Skeleton } from '@nstack/ui';
import { ThemeProvider, useTheme } from './theme-provider';

const themeOptions: { value: 'light' | 'dark' | 'system'; label: string; icon: IconName }[] = [
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
  { value: 'system', label: 'System', icon: 'monitor' },
];

function RouteFallback() {
  return (
    <div className="page-loading" aria-label="Loading application">
      <Skeleton height={28} width="36%" />
      <Skeleton height={15} width="52%" />
      <Skeleton height={180} />
    </div>
  );
}

class RouteErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application route failed to render', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <EmptyState
          title="This page could not be loaded"
          description="Try again, or return to the application overview."
          icon={<Icon name="shield" size={28} />}
          action={<Button onClick={() => window.location.reload()}>Reload page</Button>}
        />
      );
    }

    return this.props.children;
  }
}

function NotFound({ homePath }: { homePath: string }) {
  return (
    <main className="not-found">
      <Badge tone="primary">404</Badge>
      <h1>Page not found</h1>
      <p>The page you’re looking for doesn’t exist or may have moved.</p>
      <Link to={homePath} className="text-link">Back to workspace</Link>
    </main>
  );
}

function Breadcrumbs({ modules }: { modules: readonly ApplicationModule[] }) {
  const location = useLocation();
  const module = modules.find((item) => location.pathname.startsWith(item.route));
  const navigationItem = module?.navigation.find((item) => location.pathname === item.path);

  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      <Link to={modules[0]?.route ?? '/404'} aria-label="Workspace home"><Icon name="home" size={16} /></Link>
      {module && (
        <>
          <Icon name="chevron-left" size={14} className="breadcrumbs__separator" />
          <Link to={module.route}>{module.name}</Link>
          {navigationItem && (
            <>
              <Icon name="chevron-left" size={14} className="breadcrumbs__separator" />
              <span aria-current="page">{navigationItem.label}</span>
            </>
          )}
        </>
      )}
    </nav>
  );
}

function ThemeMenu() {
  const { theme, setTheme } = useTheme();
  const activeOption = themeOptions.find((option) => option.value === theme) ?? themeOptions[2];

  return (
    <Dropdown
      trigger={<span className="icon-trigger" aria-label={`Theme: ${activeOption.label}`}><Icon name={activeOption.icon} size={19} /></span>}
    >
      <div className="menu-heading">Appearance</div>
      {themeOptions.map((option) => (
        <button className="menu-item" key={option.value} onClick={() => setTheme(option.value)}>
          <Icon name={option.icon} size={17} />
          <span>{option.label}</span>
          {theme === option.value && <Icon name="check" size={16} className="menu-item__check" />}
        </button>
      ))}
    </Dropdown>
  );
}

function ApplicationLauncher({ modules }: { modules: readonly ApplicationModule[] }) {
  return (
    <Dropdown
      align="start"
      trigger={<span className="launcher-trigger" aria-label="Open applications"><Icon name="grid" size={20} /></span>}
    >
      <div className="launcher-panel">
        <div className="launcher-panel__header">
          <div>
            <strong>Applications</strong>
            <span>Everything you need, in one place</span>
          </div>
          <Badge tone="neutral">{modules.length}</Badge>
        </div>
        <div className="launcher-grid">
          {modules.map((module) => (
            <Link className="launcher-app" to={module.route} key={module.id}>
              <span className="launcher-app__icon" style={{ color: module.color, backgroundColor: `${module.color}20` }}>
                <Icon name={module.icon} size={21} />
              </span>
              <span>{module.name}</span>
            </Link>
          ))}
        </div>
      </div>
    </Dropdown>
  );
}

function Sidebar({
  module,
  collapsed,
  mobileOpen,
  onClose,
}: {
  module: ApplicationModule;
  collapsed: boolean;
  mobileOpen: boolean;
  onClose: () => void;
}) {
  return (
    <>
      {mobileOpen && <button className="sidebar-backdrop" onClick={onClose} aria-label="Close navigation" />}
      <aside className={`sidebar${collapsed ? ' sidebar--collapsed' : ''}${mobileOpen ? ' sidebar--mobile-open' : ''}`}>
        <div className="sidebar__app">
          <span className="sidebar__app-icon" style={{ color: module.color, backgroundColor: `${module.color}20` }}>
            <Icon name={module.icon} size={19} />
          </span>
          {!collapsed && <span className="sidebar__app-name">{module.name}</span>}
          {!collapsed && <button className="sidebar__app-menu" aria-label="Application menu"><Icon name="chevron-down" size={16} /></button>}
        </div>
        <nav className="sidebar__navigation" aria-label={`${module.name} navigation`}>
          <span className="sidebar__section-label">{!collapsed ? 'WORKSPACE' : ''}</span>
          {module.navigation.map((item) => (
            <NavLink
              to={item.path}
              key={item.id}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) => `sidebar__link${isActive ? ' sidebar__link--active' : ''}`}
              onClick={onClose}
            >
              <Icon name={item.icon ?? module.icon} size={18} />
              {!collapsed && <span>{item.label}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar__bottom">
          <div className="workspace-card">
            <span className="workspace-card__mark">N</span>
            {!collapsed && <span><strong>Nstack workspace</strong><small>Enterprise plan</small></span>}
            {!collapsed && <Icon name="dots" size={18} />}
          </div>
        </div>
      </aside>
    </>
  );
}

export function ApplicationShell({ modules }: { modules: readonly ApplicationModule[] }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const activeModule = modules.find((module) =>
    location.pathname === module.route || location.pathname.startsWith(`${module.route}/`)
  );
  const routes = useMemo(
    () => modules.map((module) => ({ module, Page: lazy(module.loadPage) })),
    [modules]
  );
  const homePath = modules[0]?.route ?? '/404';

  return (
    <ThemeProvider>
      <div className="application">
        <header className="topbar">
          <div className="topbar__leading">
            <ApplicationLauncher modules={modules} />
            <Link to={homePath} className="brand" aria-label="Nstack home">
              <span className="brand__mark"><span /><span /><span /></span>
              <span className="brand__name">nstack</span>
            </Link>
            <div className="topbar__divider" />
            <button className="mobile-menu icon-trigger" aria-label="Open navigation" onClick={() => setMobileOpen(true)}>
              <Icon name="menu" size={20} />
            </button>
            <Breadcrumbs modules={modules} />
          </div>
          <div className="topbar__actions">
            <label className="global-search">
              <Icon name="search" size={17} />
              <Input aria-label="Search" placeholder="Search anything..." />
              <kbd>⌘ K</kbd>
            </label>
            <span className="topbar__action-divider" />
            <ThemeMenu />
            <button className="icon-trigger notification-trigger" aria-label="Notifications"><Icon name="bell" size={19} /><span /></button>
            <button className="user-avatar" aria-label="User menu">PA</button>
          </div>
        </header>
        <div className="app-body">
          {activeModule && (
            <Sidebar
              module={activeModule}
              collapsed={collapsed}
              mobileOpen={mobileOpen}
              onClose={() => setMobileOpen(false)}
            />
          )}
          {activeModule && (
            <button
              className={`sidebar-collapse${collapsed ? ' is-collapsed' : ''}`}
              onClick={() => setCollapsed((value) => !value)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <Icon name={collapsed ? 'arrow-right' : 'chevron-left'} size={15} />
            </button>
          )}
          <main className="main-content">
            <Routes>
              <Route path="/" element={<Navigate to={homePath} replace />} />
              {routes.map(({ module, Page }) => {
                return (
                  <Route key={module.id}>
                    <Route path={module.route.slice(1)} element={<Navigate to={module.navigation[0]?.path ?? module.route} replace />} />
                    <Route
                      path={`${module.route.slice(1)}/*`}
                      element={
                        <RouteErrorBoundary>
                          <Suspense fallback={<RouteFallback />}>
                            <Page module={module} />
                          </Suspense>
                        </RouteErrorBoundary>
                      }
                    />
                  </Route>
                );
              })}
              <Route path="*" element={<NotFound homePath={homePath} />} />
            </Routes>
          </main>
        </div>
      </div>
    </ThemeProvider>
  );
}
