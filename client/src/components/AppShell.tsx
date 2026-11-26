import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Home,
  Users,
  Network,
  CalendarDays,
  CalendarPlus,
  BarChart3,
  Settings,
  ShieldCheck,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  TreePine,
} from "lucide-react";
import { useAuth } from "../state/AuthContext";
import { Avatar } from "./Avatar";
import { InstallPrompt } from "./InstallPrompt";
import { ThemeToggle } from "./ThemeToggle";

interface NavItem {
  to: string;
  label: string;
  icon: typeof Home;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Home", icon: Home },
  { to: "/people", label: "People", icon: Users },
  { to: "/tree", label: "Family Tree", icon: Network },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/events", label: "Events", icon: CalendarPlus },
  { to: "/stats", label: "Stats", icon: BarChart3 },
  { to: "/settings", label: "Settings", icon: Settings, adminOnly: true },
  { to: "/admins", label: "Admins", icon: ShieldCheck, adminOnly: true },
];

function SidebarContent({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const { me, isAdmin, logout } = useAuth();
  const items = NAV_ITEMS.filter((i) => !i.adminOnly || isAdmin);

  return (
    <div className="flex h-full flex-col">
      <div className={`flex items-center gap-2.5 px-4 py-5 ${collapsed ? "justify-center px-2" : ""}`}>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white">
          <TreePine size={22} />
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <div className="truncate font-display text-base font-bold leading-tight">Family Tree</div>
            <div className="text-xs font-semibold text-ink-faint">Birthdays &amp; Tree</div>
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-1 px-2" aria-label="Main">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            onClick={onNavigate}
            title={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              `flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold transition ${
                collapsed ? "justify-center" : ""
              } ${
                isActive
                  ? "bg-primary-soft text-primary-deep"
                  : "text-ink-soft hover:bg-cream-deep hover:text-ink"
              }`
            }
          >
            <item.icon size={20} className="shrink-0" />
            {!collapsed && <span>{item.label}</span>}
          </NavLink>
        ))}
      </nav>

      <div className={`border-t border-line p-3 ${collapsed ? "px-2" : ""}`}>
        <div className={`flex items-center gap-2.5 ${collapsed ? "flex-col" : ""}`}>
          {me?.person && <Avatar name={me.person.name} photo={me.person.photo} size="sm" />}
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold">
                {me?.role === "admin" ? "Administrator" : me?.person?.name ?? "Family"}
              </div>
              <div className="text-xs font-semibold text-ink-faint capitalize">
                {me?.role === "admin" ? "full access" : "view-only"}
              </div>
            </div>
          )}
          <ThemeToggle className={collapsed ? "" : "ml-auto"} />
          <button
            onClick={() => void logout()}
            title="Sign out"
            aria-label="Sign out"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-faint transition hover:bg-danger-soft hover:text-danger"
          >
            <LogOut size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();

  // Close the mobile drawer on navigation.
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  return (
    <div className="flex h-dvh overflow-hidden">
      {/* Desktop sidebar */}
      <aside
        className={`relative hidden shrink-0 border-r border-line bg-surface transition-[width] duration-200 md:block ${
          collapsed ? "w-[76px]" : "w-64"
        }`}
      >
        <SidebarContent collapsed={collapsed} />
        <button
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="absolute -right-3 top-16 flex h-7 w-7 items-center justify-center rounded-full border border-line bg-surface text-ink-faint shadow-sm transition hover:text-ink"
        >
          {collapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
        </button>
      </aside>

      {/* Mobile top bar */}
      <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur md:hidden">
        <button
          onClick={() => setDrawerOpen(true)}
          aria-label="Open menu"
          className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-soft"
        >
          <Menu size={22} />
        </button>
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white">
            <TreePine size={18} />
          </div>
          <span className="font-display font-bold">Family Tree</span>
        </div>
        <ThemeToggle className="ml-auto" />
      </header>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 flex w-[280px] flex-col bg-surface shadow-2xl">
            <button
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
              className="absolute right-3 top-4 flex h-10 w-10 items-center justify-center rounded-xl text-ink-faint"
            >
              <X size={20} />
            </button>
            <SidebarContent collapsed={false} onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}

      {/* Main content */}
      <main className="thin-scroll h-full flex-1 overflow-y-auto pb-16 pt-14 md:pb-6 md:pt-0">
        <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </div>
      </main>

      <InstallPrompt />
    </div>
  );
}
