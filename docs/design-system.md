# Design System

## Application Theme

The application uses a Premium Gold theme with dark and light modes. All colors are defined as CSS custom properties in `apps/web/src/styles/tokens.css`.

### Color Tokens

Dark mode (default):

| Token | Value | Usage |
|-------|-------|-------|
| `--bg` | `#0b0e17` | Page background |
| `--bg2` | `#101524` | Secondary background |
| `--card` | `#141a2c` | Card surfaces |
| `--card2` | `#182038` | Elevated surfaces |
| `--line` | `#232c47` | Borders, dividers |
| `--ink` | `#eaeefb` | Primary text |
| `--mute` | `#9aa6c7` | Secondary text |
| `--gold` | `#e2c07a` | Primary accent |
| `--gold2` | `#f3dca4` | Accent hover |
| `--acc` | `#7c9cff` | Secondary accent |
| `--ok` | `#5fd4a4` | Success states |
| `--bad` | `#ff8f7a` | Error states |

Light mode:

| Token | Value |
|-------|-------|
| `--bg` | `#f6f3ec` |
| `--bg2` | `#efeadf` |
| `--card` | `#ffffff` |
| `--card2` | `#fbf8f1` |
| `--line` | `#e4dccb` |
| `--ink` | `#1b2033` |
| `--mute` | `#63698a` |
| `--gold` | `#a67c1f` |
| `--gold2` | `#7b5a10` |
| `--acc` | `#3b58d6` |
| `--ok` | `#12805c` |
| `--bad` | `#c2410c` |

### Typography

- **Headings**: Fraunces (serif) - used for page titles, section headers, brand
- **Body**: Inter (sans-serif) - 15px base, 1.65 line height
- **Code**: JetBrains Mono (monospace) - code blocks, data tables, keyboard shortcuts

### Spacing Scale

```
--space-xs: 4px
--space-sm: 8px
--space-md: 16px
--space-lg: 24px
--space-xl: 32px
--space-2xl: 48px
```

### Radius

```
--radius-sm: 8px   (inputs, small elements)
--radius-md: 12px  (buttons, form elements)
--radius-lg: 18px  (cards, panels)
```

### Component Patterns

Cards use an 18px radius with a subtle top accent strip (gold-to-blue gradient at 70% opacity). Buttons use a 10px radius. Primary buttons use gold background with dark text for readability.

## Theme Switching

Theme is controlled by the `data-theme` attribute on the `<html>` element:

```html
<html data-theme="dark">   <!-- default -->
<html data-theme="light">
```

The `useTheme` hook in `apps/web/src/hooks/useTheme.ts` handles:
- Reading stored preference from localStorage
- Applying the theme attribute
- Persisting changes back to localStorage
- Gracefully handling unavailable storage

The default is dark mode. The preference persists across sessions.

## Document Theme

Generated documentation uses a completely separate design system defined in `apps/web/src/styles/document-tokens.css`. This ensures documents remain consistent regardless of the application's current theme.

### Document Colors

| Token | Value | Usage |
|-------|-------|-------|
| `--doc-bg` | `#ffffff` | Page background |
| `--doc-ink` | `#1a1a2e` | Primary text |
| `--doc-mute` | `#5a5a72` | Secondary text |
| `--doc-gold` | `#b8923f` | Accents, headings |
| `--doc-gold-light` | `#d4b06a` | Decorative elements |
| `--doc-acc` | `#2d3a8c` | Links, emphasis |

### Document Typography

Same font families (Fraunces, Inter, JetBrains Mono) but tuned for print readability on white backgrounds.

### Document Layout

- A4 page dimensions (210mm x 297mm)
- 25mm margins on all sides
- Print-optimized spacing scale

## Independence of Design Systems

The application theme and document theme are completely separate:

1. **Application UI** uses `tokens.css` with dark/light variants controlled by `data-theme`
2. **Generated documents** use `document-tokens.css` which has no theme variants - it is always the same white-background, professional document style

This separation ensures:
- The dashboard can be dark or light without affecting document output
- Documents look consistent regardless of user theme preference
- Print/PDF output is always optimized for readability on white

## Responsive Behavior

- Desktop: Full layout with sidebar, wide cards, multi-column grids
- Tablet (768px): Stacked layouts, adjusted grid columns
- Mobile (380px): Single column, compact spacing, readable typography
