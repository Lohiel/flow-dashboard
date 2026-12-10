# Flow Dashboard — Behavioral Redesign Plan

## Executive Summary
Complete behavioral redesign of Flow Dashboard based on Fogg Behavior Model, Self-Determination Theory, Cognitive Load Theory, GNOME HIG, WCAG 2.2, and Toggl Track UX patterns. Focus on five target behaviors: Start, Stay, Resume, Regulate, Learn.

---

## Phase A: Inventory & Diagnosis (COMPLETED)

### Current Architecture
- **Stack**: Tauri v2 (Rust) + React 18 + TypeScript + Tailwind CSS
- **Windows**: Main dashboard (1200x800, undecorated) + Mini Timer (floating, compact)
- **State**: localStorage for timer (survives suspension), sessions.jsonl for work sessions, triggers.log for leisure
- **Communication**: CustomEvent DOM injection (Tauri emit→listen broken in 2.12)
- **Scripts**: 5 shell scripts in ~/.local/bin/ (leisure-mode, ritual-entrada, revisar-gatilhos, env-reset, sleep-manager)

### Behavioral Problems Identified

| Page | Primary Behavior | Problems (Impact Order) |
|------|------------------|-------------------------|
| **Flow** | Start → Stay → Resume | 1. No clear primary action when idle<br>2. Micro-task (decision) buried below tracker<br>3. 6 timer controls competing (start/pause/resume/abandon/immersive/mini)<br>4. Breathing exercise visually dominant but secondary<br>5. History pushes controls down<br>6. System actions (env reset, ritual) at bottom, easy to miss |
| **Mini Timer** | Stay (glanceable) | 1. Good architecture (view-only)<br>2. Progress bar at bottom easily missed<br>3. Micro-task truncation loses context<br>4. No keyboard shortcuts visible |
| **Leisure** | Regulate | 1. Mode selection + duration + confirm = 3 decisions<br>2. Active mode highlighted but not clearly "running"<br>3. Custom duration validation inline, not preventive |
| **Triggers** | Learn | 1. Two data sources (work/leisure) visually merged<br>2. 5 insight cards + 3 charts = cognitive overload<br>3. Pie chart for 4 modes is overkill<br>4. No actionable suggestions from data |
| **Sleep** | Regulate (transition) | 1. Status + raw systemd output + config all mixed<br>2. Enable requires confirmation but disable doesn't<br>3. Bedtime input validates on blur, not preventively |
| **Sessions** | Learn/Resume | 1. Dense table with 9 columns<br>2. Edit dialog has 11 fields (overwhelming)<br>3. F/F/D/Next step ratings feel like judgment |
| **Settings** | Control | 1. Script diagnostics table is dev-oriented<br>2. Theme preview immediate but save required for others<br>3. Mini-timer prefs auto-save (inconsistent) |

---

## Phase B: Design Strategy

### Behavioral Principles
1. **Reduce Friction for Primary Actions** — One clear "Start" when idle
2. **Progressive Disclosure** — Advanced controls hidden until needed
3. **Single Source of Truth** — Timer state owned by FlowPage, mini-timer is view-only
4. **Autonomy Support** — No guilt language, skipable evaluations, user controls system
5. **Glanceability** — Mini-timer readable in <1s, Flow page scannable in <3s

### Information Architecture (Revised)

```
Flow Dashboard (Main Window)
├── Flow (Primary)          ← DEFAULT LANDING
│   ├── Micro-task (decide what)     ← PRIMARY when idle
│   ├── Focus Timer (do it)          ← PRIMARY when running
│   ├── Breathing (prepare)          ← SECONDARY, collapsible
│   ├── Today's Sessions (resume)    ← SECONDARY, collapsible
│   └── System Actions (env/ritual)  ← TERTIARY, drawer
├── Sessions (History)      ← Full list, searchable, editable
├── Leisure (Regulate)      ← One-tap modes, smart defaults
├── Triggers (Learn)        ← Insights first, charts on demand
├── Sleep (Transition)      ← Status + next event + quick adjust
└── Settings (Control)      ← Grouped: Appearance, Timers, Mini-timer, Scripts

Mini Timer (Floating Window)
├── Time remaining (HUGE)
├── Micro-task (truncated, tooltip on hover)
├── Status dot + label
├── Controls: Pause/Resume, Stop, Open Dashboard, Hide
└── Progress ring (subtle)
```

### Design System Tokens

```css
/* Colors - Semantic tokens */
--color-bg-primary: var(--tn-bg);
--color-bg-secondary: var(--tn-bg-dark);
--color-bg-tertiary: var(--tn-bg-highlight);
--color-fg-primary: var(--tn-fg);
--color-fg-secondary: var(--tn-comment);
--color-fg-muted: var(--tn-comment) / 0.6;

--color-primary: var(--tn-blue);
--color-primary-hover: var(--tn-cyan);
--color-primary-subtle: var(--tn-blue) / 0.15;

--color-success: var(--tn-green);
--color-success-subtle: var(--tn-green) / 0.15;

--color-warning: var(--tn-yellow);
--color-warning-subtle: var(--tn-yellow) / 0.15;

--color-danger: var(--tn-red);
--color-danger-subtle: var(--tn-red) / 0.15;

--color-focus: var(--tn-blue);
--color-border: var(--tn-bg-highlight);
--color-border-strong: var(--tn-comment) / 0.4;

/* Typography Scale */
--text-xs: 0.7rem;    /* 11px - labels, hints */
--text-sm: 0.8125rem; /* 13px - body small */
--text-base: 0.875rem; /* 14px - body */
--text-lg: 1rem;      /* 16px - emphasis */
--text-xl: 1.25rem;   /* 20px - section titles */
--text-2xl: 1.5rem;   /* 24px - page titles */
--text-3xl: 2.5rem;   /* 40px - timer display */
--text-4xl: 4rem;     /* 64px - immersive timer */
--text-5xl: 6rem;     /* 96px - mini timer huge */

/* Spacing Scale (4px base) */
--space-1: 4px;  --space-2: 8px;  --space-3: 12px;  --space-4: 16px;
--space-5: 20px; --space-6: 24px; --space-8: 32px; --space-10: 40px;
--space-12: 48px; --space-16: 64px;

/* Radius */
--radius-sm: 4px;  --radius-md: 8px; --radius-lg: 12px; --radius-xl: 16px; --radius-full: 9999px;

/* Shadows */
--shadow-sm: 0 1px 2px rgb(0 0 0 / 0.08);
--shadow-md: 0 4px 8px rgb(0 0 0 / 0.12);
--shadow-lg: 0 8px 24px rgb(0 0 0 / 0.16);
--shadow-xl: 0 16px 48px rgb(0 0 0 / 0.2);

/* Transitions */
--transition-fast: 120ms ease-out;
--transition-base: 200ms ease-out;
--transition-slow: 300ms ease-out;

/* Focus Ring */
--focus-ring: 0 0 0 2px var(--color-focus);
```

### Component Specifications

| Component | Variants | States | Behavioral Notes |
|-----------|----------|--------|------------------|
| **Button** | primary, secondary, ghost, danger | default, hover, focus, active, disabled, loading | Primary = 1 per view; ghost for secondary actions |
| **Card** | default, bordered, elevated | - | No hover shadow (reduces distraction) |
| **Input** | default, error | default, focus, filled, disabled | Inline validation on blur |
| **Select** | default | default, focus, open | Native select styled |
| **Toggle** | default | on/off, focus, disabled | Immediate effect |
| **StatusDot** | running, paused, done, idle, error | - | Never color-only |
| **ProgressRing** | indeterminate, determinate | - | Text label always |
| **Dialog** | confirm, form, info | open, closing | Trap focus, Esc closes |
| **Tooltip** | default | - | 200ms delay, keyboard accessible |

---

## Phase C: Implementation Priority

### Sprint 1: Design System Foundation
1. Update `index.css` with semantic tokens
2. Refactor Button, Card, Input, Select, Toggle, StatusDot
3. Add new components: ProgressRing, Tooltip, Drawer, Badge
4. Update all pages to use new tokens

### Sprint 2: Flow Page Redesign (Core)
1. **Idle State**: Single "Start Focus" card with micro-task inline
2. **Running State**: Timer prominent, micro-task visible, minimal controls
3. **Collapsible Sections**: Breathing, History, System Actions (closed by default)
4. **Immersive Mode**: Refined, less visual noise

### Sprint 3: Mini Timer Polish
1. Larger time display, progress ring
2. Better micro-task handling (expand on hover)
3. Keyboard hints (tooltip on focus)

### Sprint 4: Leisure Page
1. One-tap mode cards with smart defaults
2. Inline duration picker (no separate confirm dialog for defaults)
3. Clear active state visualization

### Sprint 5: Triggers Page
1. Insights summary cards (3-4 key metrics)
2. Charts in accordions (collapsed by default)
3. Actionable suggestions section

### Sprint 6: Sleep Page
1. Status card → Next shutdown card → Quick adjust
2. Preventive validation on bedtime input
3. Consistent enable/disable confirmations

### Sprint 7: Sessions Page
1. Virtualized list, grouped by day
2. Inline edit for simple fields, dialog for full edit
3. Quick "Resume" action prominent

### Sprint 8: Settings Page
1. Grouped sections with clear hierarchy
2. Script diagnostics as cards with status badges
3. Consistent save patterns

### Sprint 9: Cross-Cutting
1. Keyboard navigation audit
2. Reduced motion support
3. Screen reader testing
4. Visual regression testing

---

## Phase D: Validation Criteria

### Visual
- [ ] All pages share consistent spacing, typography, color tokens
- [ ] No hardcoded color values in components (only semantic tokens)
- [ ] Dark/light/system themes work correctly
- [ ] Mini timer readable at 200px width

### Functional
- [ ] Timer starts/pauses/resumes/stops correctly from all entry points
- [ ] Mini timer stays synchronized (<1s drift)
- [ ] Immersive mode enters/exits cleanly
- [ ] Leisure modes start/stop with correct blocking
- [ ] Sleep manager enable/disable/move works
- [ ] Sessions CRUD works
- [ ] Settings persist and apply

### Behavioral
- [ ] Idle Flow page shows ONE primary action
- [ ] Running Flow page shows timer + micro-task + 2 controls max
- [ ] Leisure mode starts in ≤2 clicks with defaults
- [ ] Triggers page shows insights before charts
- [ ] No guilt language anywhere
- [ ] All evaluations skippable with Escape

### Accessibility
- [ ] WCAG AA contrast on all text
- [ ] Focus visible on all interactive elements
- [ ] Keyboard operable (Tab, Enter, Escape, arrows)
- [ ] ARIA labels on icon-only buttons
- [ ] Reduced motion respected
- [ ] Color never sole indicator

### Regression
- [ ] `npm run build` passes
- [ ] `npm run lint` passes
- [ ] `cargo test` passes
- [ ] Tauri dev runs without errors
- [ ] Global shortcuts work
- [ ] Tray menu works
- [ ] Window hide/show/minimize works

---

## Open Questions / Risks

1. **Tauri 2.12 emit→listen** — Still broken? Current workaround (CustomEvent) works but is fragile
2. **Wayland window positioning** — Mini timer position not restored reliably
3. **WebKitGTK select styling** — Native select popup may not respect dark theme
4. **Breathing animation** — CSS transform scale may cause layout shift
5. **Recharts bundle size** — Consider lighter alternative or dynamic import

---

## Success Metrics (Post-Launch Observation)

| Metric | Target | Measurement |
|--------|--------|-------------|
| Time to start first focus session | <10s | User testing |
| Timer glance time (mini) | <1s | Eye tracking / self-report |
| Leisure mode activation clicks | ≤2 | Analytics |
| Settings change success rate | 100% | Error logs |
| Session resume from history | 1 click | Analytics |
| Accessibility audit score | 0 violations | axe-core |

---

*Plan created: 2026-10-24 | Next: Implement Design System (Sprint 1)*