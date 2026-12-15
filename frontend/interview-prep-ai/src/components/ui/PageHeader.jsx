import React from "react";
import { Link } from "react-router-dom";
import { LuChevronRight } from "react-icons/lu";

const PageHeader = ({
  title,
  description = "",
  breadcrumbs = [],
  badge = null,
  actions = null,
  className = "",
}) => {
  return (
    <div className={`mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between ${className}`}>
      <div className="min-w-0 space-y-1.5">
        {breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#5E5C58]">
            {breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={`${crumb.label}-${idx}`}>
                {idx > 0 && <LuChevronRight className="text-[#5E5C58] shrink-0" aria-hidden="true" />}
                {crumb.to ? (
                  <Link to={crumb.to} className="hover:text-[#1C1C1C] transition-colors">
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="text-[#1C1C1C] font-semibold">{crumb.label}</span>
                )}
              </React.Fragment>
            ))}
          </nav>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-bold tracking-tight text-[#1C1C1C] sm:text-[26px]">
            {title}
          </h1>
          {badge}
        </div>

        {description && (
          <p className="text-sm text-[#5E5C58] max-w-2xl leading-relaxed">
            {description}
          </p>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
};

export default PageHeader;
