import { AppHeader } from "./AppHeader";
import { BusinessSectionBoundary } from "./ui/business-section-boundary";
import { cn } from "./ui/utils";

function RoleNavigation({ role, items, activeItem, onNavigate, placement }) {
  if (!items?.length) return null;

  const roleName = role ? `${role[0].toUpperCase()}${role.slice(1)}` : "Role";
  return (
    <nav
      className={cn("role-layout__navigation", `role-layout__navigation--${placement}`)}
      aria-label={`${roleName} sections`}
    >
      <div className="role-layout__navigation-inner">
        {items.map((item) => {
          const active = item.value === activeItem;
          return (
            <button
              key={item.value}
              type="button"
              className="role-layout__navigation-button"
              data-active={active ? "true" : "false"}
              aria-current={active ? "page" : undefined}
              aria-label={item.accessibleLabel || item.label}
              onClick={() => (item.onSelect ? item.onSelect() : onNavigate?.(item.value))}
            >
              <span className="role-layout__navigation-icon" aria-hidden="true">{item.icon}</span>
              <span className="role-layout__navigation-label">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function RoleLayout({
  role,
  headerActions,
  navItems = [],
  activeNav,
  onNavigate,
  navPlacement,
  contentWidth = "wide",
  sectionKey,
  sectionName,
  children,
  className,
  contentClassName,
}) {
  // Vendors work from a phone, so their navigation is a fixed bottom bar.
  // Owner / manager / admin get a section bar under the header; on phones the
  // stylesheet docks that bar to the bottom edge as well.
  const placement = navPlacement ?? (role === "vendor" ? "bottom" : "section");
  const hasBottomNavigation = placement === "bottom" && navItems.length > 0;
  const hasSectionNavigation = placement === "section" && navItems.length > 0;
  const activeSection = navItems.find((item) => item.value === activeNav);
  const resolvedSectionName = sectionName || activeSection?.label || "Business section";
  const resolvedSectionKey = sectionKey ?? `${role || "role"}:${activeNav || "content"}`;
  const navigation = (
    <RoleNavigation
      role={role}
      items={navItems}
      activeItem={activeNav}
      onNavigate={onNavigate}
      placement={placement}
    />
  );

  return (
    <div className={cn("role-layout", `role-layout--${role}`, className)}>
      <AppHeader>{headerActions}</AppHeader>
      {placement === "section" ? navigation : null}
      <main
        className={cn(
          "role-layout__content",
          hasBottomNavigation && "role-layout__content--bottom-nav",
          hasSectionNavigation && "role-layout__content--section-nav",
          contentClassName
        )}
      >
        <div className={cn("role-layout__container", `role-layout__container--${contentWidth}`)}>
          <BusinessSectionBoundary
            resetKey={resolvedSectionKey}
            sectionName={resolvedSectionName}
          >
            {children}
          </BusinessSectionBoundary>
        </div>
      </main>
      {placement === "bottom" ? navigation : null}
    </div>
  );
}

export function RoleTableScroll({ children, className, label = "Scrollable table" }) {
  return (
    <div className={cn("role-layout__table-scroll", className)} role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  );
}

export default RoleLayout;