---
grilled: true
---

# Shared weekly calendar (#363)

## Scope

Build on the shared grid and tooltip from #338. Use one weekly calendar
component for the masseur availability editor, client booking picker and
client sessions calendar.

The shared component owns week navigation, Today, the week heading, time
grid, tooltip presentation, shared styling and responsive layout. Each
screen supplies events, navigation limits, extra controls and action handlers.

## Layout

Preserve each screen's existing layout on desktop and mobile. Keep the
current order, alignment, spacing and wrapping of the navigation buttons,
week heading, time zone text, booking window message and extra actions
where each is currently shown.

## Navigation

Each screen supplies its current navigation limits. All three allow moving
back and disable Today on the current week. Only the booking picker disables
Next at the booking window limit and explains why. Keep marking the entire
week and repeating the schedule exclusive to the masseur editor.

## Tooltips

Use the masseur calendar's positioning in all three calendars. On pointer
entry and movement, center the tooltip above the event or, for a time row,
above the day column under the pointer. Hide it on pointer exit. Each screen
provides its own localized hint content.

Only the masseur availability editor shows the time interval on empty cells.
The client booking picker and sessions calendar show hints on events only.

Show event hints on keyboard focus as well as hover, using the same content
and styling. Associate the hint with its event for assistive technology.
Dismiss on blur or Escape. Escape keeps focus on the event and must not
activate it or change the selection.

On touchscreens, a single tap performs the existing action immediately.
Do not open a hint on touch-generated hover or focus, require a second tap,
or introduce a long-press gesture.

## Boundaries and verification

Keep data loading, booking mutations and authorization in their existing
owners. No API, database or permission changes. Preserve each screen's
time zone, week boundaries, loading states and localization. Clear stale
hints on navigation and remove listeners when their targets unmount.

Exercise all three calendars in English and Ukrainian at desktop and mobile
widths. Run the availability-add, booking-happy-path and client-sessions-cancel
browser scenarios. Cover the booking limit, keyboard focus, Escape and touch
activation in targeted tests.

## Acceptance

- All three screens use the same navigation implementation and week grid.
- A single tap on an actionable event performs its action exactly once.
- Keyboard focus shows an event hint. Escape dismisses it without moving
  focus, and leaving the event clears its hint.
- Hovering an empty cell shows a time interval in the editor and no tooltip
  on either client screen.
- Moving across day columns in a row with a hint moves the hint to the
  hovered day. Event hints remain centered above their events.
- At the booking window boundary, Next cannot advance the picker. The other
  two calendars can still advance beyond that week.
- Preserve booking rules, permissions, time zones, selected slots and
  screen-specific actions.
