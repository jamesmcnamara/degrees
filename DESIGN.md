---
name: Six Degrees
description: A personal viewing diary and cast connection game.
colors:
  slate-canvas: "#1f2430"
  slate-panel: "#262b38"
  raised-slate: "#2f3545"
  slate-border: "#3b4252"
  frost-text: "#e5e9f0"
  muted-slate: "#8b93a7"
  ice-blue: "#88c0d0"
  soft-green: "#a3be8c"
  muted-red: "#bf616a"
typography:
  body:
    fontFamily: "Inter, system-ui, -apple-system, Avenir, Helvetica, Arial, sans-serif"
    lineHeight: 1.45
rounded:
  control: "12px"
---

# Design System: Six Degrees

## Overview

**Creative North Star: "A quiet film notebook"**

Keep the diary and graph easy to scan. Controls are plain and practical, with
dark slate surfaces and sparse accents that help distinguish actions and graph
states.

## Colors

Use the slate canvas behind the page and the lighter slate surfaces to separate
controls and panels. Frost is the default text color; muted slate is for
secondary text. Ice blue marks actions and highlighted routes. Soft green marks
graph endpoints. Muted red is reserved for destructive actions and errors.

## Typography

Use the shared sans-serif stack for text and controls. Small muted labels group
fields; stronger weights distinguish headings and key actions.

## Layout

Keep library and diary pages stacked in a centered, 640px-wide shell. The build
game can show two panels from 42rem up. Respect safe areas in sticky navigation.

## Elevation & Depth

Use flat, bordered surfaces for persistent content. Shadows distinguish menus
and autocomplete suggestions that float over it.

## Shapes

Fields and panels use 12px corners. Chips use pill shapes. In the graph, movies
are rounded rectangles and actors are ovals.

## Components

- **Navigation:** Sticky slate app bar with the title or Back on the left and
  actions on the right.
- **Buttons and fields:** Reuse the existing `.btn` and `.field__input` styles.
  Focused fields switch their border to ice blue.
- **Diary entries:** Use a bordered slate panel with the title, viewing date,
  and notes.

## Do's and Don'ts

- Do use the existing slate, border, and accent tokens.
- Don't add shadows to persistent panels just to separate them.
