# Design Guidelines: Prestige Plumbing & Drains Timesheet Application

## Design Approach: Design System (Material Design + Tailwind)

**Rationale**: This is a utility-focused, information-dense productivity tool where clarity, efficiency, and mobile usability are paramount. Using Material Design principles ensures accessible, familiar patterns for form-heavy interfaces.

---

## Core Design Elements

### Typography Hierarchy

**Font Family**: Inter (Google Fonts) for clean, professional readability
- **Headings**: 
  - H1 (Page Titles): text-2xl md:text-3xl font-bold
  - H2 (Section Headers): text-xl md:text-2xl font-semibold
  - H3 (Subsections): text-lg font-medium
- **Body Text**: text-base (16px) font-normal
- **Labels**: text-sm font-medium uppercase tracking-wide
- **Helper Text**: text-xs text-gray-600

### Layout System

**Spacing Primitives**: Tailwind units of 2, 4, 6, and 8
- Component padding: p-4 md:p-6
- Section spacing: space-y-6 md:space-y-8
- Form field gaps: gap-4
- Container max-width: max-w-4xl (forms should not be too wide)

**Grid Strategy**:
- Mobile: Single column (grid-cols-1)
- Tablet+: 2-column for date/time pairs (grid-cols-2)
- Desktop: 3-column for compact data entry (grid-cols-3) where appropriate

---

## Component Library

### Navigation & Authentication
**Header**: Sticky top navigation with company logo (left), employee name (center on mobile, right on desktop), logout button
- Height: h-16
- Background: Elevated card style with subtle shadow

**Login Screen**: Centered card (max-w-md) with company branding, Replit Auth integration, minimal distractions

### Timesheet Form Components

**Daily Entry Rows** (Monday-Sunday):
- Each day as a card with rounded corners (rounded-lg)
- Fields: Day label (bold), Start time, Finish time, Hours (auto-calculated, read-only, muted), Job No, Comments, Travel
- Mobile: Stack fields vertically with clear labels
- Desktop: Horizontal layout with consistent field widths
- Touch targets: min-h-12 for all input fields

**Input Fields**:
- All inputs: Outlined style with clear borders, rounded-md, p-3
- Time inputs: Use native time pickers for mobile compatibility
- Number inputs: Numeric keyboard on mobile
- Text inputs: Full-width on mobile, constrained on desktop
- Focus states: Prominent border emphasis (no color specified)

**Auto-Calculated Fields**:
- Hours per day: Display with subtle background treatment to indicate read-only
- Total Travel: Prominent display at bottom with larger text (text-lg font-semibold)
- Total Hours, O/T calculations: Grouped in summary section

**Signature Fields**:
- Canvas-based signature capture on touch devices
- Fallback text input on desktop
- Clear "Reset" button for each signature
- Visual indicator when signature is captured

### Admin Dashboard

**Email Configuration Panel**:
- Card-based layout (p-6)
- Form with current email display, edit field, save button
- Success/error messaging with clear visual feedback
- Access control: Only visible to authenticated admin/host

### Office Use Section

**Data Entry Grid**:
- Compact table layout for Total HRS, O/T R1, O/T R2, Sick Leave, RDO, Annual Leave
- Desktop: 6-column grid
- Mobile: 2-column grid with clear row separators
- Inputs: Small, aligned, with minimal padding

---

## Page Layouts

### Employee Timesheet View
1. **Header**: Company info, week ending date selector
2. **Personal Info**: Name field (auto-populated from login)
3. **Daily Entries**: 7 expandable/collapsible day cards (mobile optimization)
4. **Summary Section**: Totals, productivity field
5. **Signatures**: Employee and Foreman signature capture with date
6. **Actions**: Submit button (primary, full-width on mobile), Save Draft (secondary)

### Admin Dashboard
- Simple single-column layout
- Email configuration card at top
- Submitted timesheets list below (table on desktop, cards on mobile)
- Search/filter functionality

---

## Mobile Optimization

**Critical Mobile Patterns**:
- Full-width form fields with generous padding (p-4)
- Sticky submit button at bottom of viewport
- Collapsible daily sections to reduce scrolling
- Large, easy-to-tap buttons (min-h-12)
- Clear visual separation between form sections
- Native input types for optimal mobile keyboards

**Responsive Breakpoints**:
- Mobile-first approach
- md: 768px (tablet landscape)
- lg: 1024px (desktop)

---

## Interaction Patterns

**Form Validation**:
- Inline validation with clear error messages below fields
- Required field indicators (asterisks)
- Submit button disabled until required fields complete

**Auto-Save**: Draft auto-save every 30 seconds with visual indicator

**Loading States**: Skeleton screens for form loading, spinner for submission

**Success Confirmation**: Modal or toast notification after successful timesheet submission with email confirmation

---

## Animations

Use sparingly:
- Form field focus transitions (150ms)
- Button press feedback (scale-95 active state)
- Collapsible section expand/collapse (200ms ease)
- No decorative animations