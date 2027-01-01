import type React from "react";
import type { FirePerson } from "../types/fire";
import { getPersonColor, JOINT_OWNER_COLOR } from "../utils/fireDefaults";

interface PersonIdentityProps {
  person?: FirePerson | null;
  personId?: string | null;
  people?: ReadonlyArray<FirePerson>;
  jointOwnerIds?: ReadonlyArray<string>;
}

interface PersonIconProps extends PersonIdentityProps {
  className?: string;
  showJointIcon?: boolean;
}

interface PersonBadgeProps extends PersonIdentityProps {
  children: React.ReactNode;
  iconClassName?: string;
  className?: string;
  showJointIcon?: boolean;
  hideLabelOnMobile?: boolean;
  title?: string;
}

export function resolvePersonColor(
  person?: FirePerson | null,
  personId?: string | null,
  people: ReadonlyArray<FirePerson> = [],
): string {
  const resolved =
    person ??
    (personId ? (people.find((p) => p.id === personId) ?? null) : null);
  return resolved ? getPersonColor(resolved, people) : JOINT_OWNER_COLOR;
}

function resolveJointPeople(
  jointOwnerIds: ReadonlyArray<string> | undefined,
  people: ReadonlyArray<FirePerson>,
): FirePerson[] {
  if (!jointOwnerIds || jointOwnerIds.length === 0 || people.length === 0)
    return [];
  const idSet = new Set(jointOwnerIds);
  return people.filter((p) => idSet.has(p.id));
}

/**
 * Subtle translucent background tinted with the person's configured color.
 */
export function getPersonTintStyle(
  person?: FirePerson | null,
  personId?: string | null,
  people: ReadonlyArray<FirePerson> = [],
): React.CSSProperties {
  const color = resolvePersonColor(person, personId, people);
  return {
    backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
  };
}

/**
 * Renders a solid colored person icon matching the person's custom household color.
 * For joint accounts with specific people selected, renders overlapping colored person icons.
 * Falls back to a muted solid joint-people icon when personId is null/unassigned and showJointIcon is true.
 */
export function PersonIcon({
  person,
  personId,
  people = [],
  jointOwnerIds,
  className = "w-3.5 h-3.5 shrink-0",
  showJointIcon = true,
}: PersonIconProps) {
  const resolved =
    person ??
    (personId ? (people.find((p) => p.id === personId) ?? null) : null);
  if (!resolved) {
    if (!showJointIcon) return null;
    const jointPeople = resolveJointPeople(jointOwnerIds, people);
    if (jointPeople.length > 0) {
      return (
        <span
          className="inline-flex items-center -space-x-1 shrink-0"
          aria-hidden="true"
        >
          {jointPeople.map((jp) => (
            <svg
              key={jp.id}
              viewBox="0 0 24 24"
              fill="currentColor"
              className={className}
              style={{ color: getPersonColor(jp, people) }}
              aria-hidden="true"
            >
              <circle cx="12" cy="7" r="4" />
              <path d="M12 13c-4.42 0-8 2.24-8 5v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2c0-2.76-3.58-5-8-5z" />
            </svg>
          ))}
        </span>
      );
    }
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        style={{ color: JOINT_OWNER_COLOR }}
        aria-hidden="true"
      >
        <circle cx="16.5" cy="8" r="2.75" />
        <path d="M16.75 12.5c-.55 0-1.08.08-1.58.22 1.97 1.15 3.18 2.86 3.18 4.88V20h3.65a1 1 0 0 0 1-1v-1.75c0-2.62-2.8-4.75-6.25-4.75z" />
        <circle cx="9.25" cy="7.5" r="3.5" />
        <path d="M9.25 13C5.25 13 2 15.02 2 17.6V19a1 1 0 0 0 1 1h12.5a1 1 0 0 0 1-1v-1.4C16.5 15.02 13.25 13 9.25 13z" />
      </svg>
    );
  }
  const color = getPersonColor(resolved, people);
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      style={{ color }}
      aria-hidden="true"
    >
      <circle cx="12" cy="7" r="4" />
      <path d="M12 13c-4.42 0-8 2.24-8 5v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2c0-2.76-3.58-5-8-5z" />
    </svg>
  );
}

/**
 * Renders a person's solid colored icon and name together on a light tinted background
 * matching their configured color so they stand out cleanly in both light and dark modes.
 */
export function PersonBadge({
  person,
  personId,
  people = [],
  jointOwnerIds,
  children,
  iconClassName = "w-3 h-3 shrink-0",
  className = "text-[11px] font-medium px-1.5 py-0.5 rounded-md",
  showJointIcon = true,
  hideLabelOnMobile = false,
  title,
}: PersonBadgeProps) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 text-slate-800 dark:text-slate-100 leading-tight max-w-full ${className}`}
      style={getPersonTintStyle(person, personId, people)}
    >
      <PersonIcon
        person={person}
        personId={personId}
        people={people}
        jointOwnerIds={jointOwnerIds}
        className={iconClassName}
        showJointIcon={showJointIcon}
      />
      <span
        className={hideLabelOnMobile ? "hidden sm:inline truncate" : "truncate"}
      >
        {children}
      </span>
      {hideLabelOnMobile && typeof children === "string" && (
        <span className="sr-only sm:hidden">{children}</span>
      )}
    </span>
  );
}
