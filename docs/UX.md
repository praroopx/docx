# UX: Docx

Status: approved 22 Dec 2026, updated as built. The mockups we approved before building are in `mockup/`.

## Idea

**The people are the colour.** The interface is quiet: white page, cool grey sidebar, dark ink. Strong colour belongs to the people in the document, so you notice at once who is here and where they are typing. One green marks what is selected or synced.

Scene: two colleagues at laptops in a bright office, with the document next to a call. That is why the design is light, and why presence matters more than decoration.

## What makes it feel modern

| Behaviour | Detail |
|---|---|
| No page reloads between documents | The sidebar stays put. My documents and Shared with me are always visible |
| Writing fills the screen | No grey desk, no paper frame, no ribbon. One small floating toolbar |
| Type formatting as you write | `# ` makes a heading, `- ` a list, `1. ` a numbered list, plus the usual shortcuts |
| Find anything | Cmd+K or Ctrl+K opens a document by name, from the keyboard |
| Go to a person | Click an avatar to jump to where they are typing |
| Drop to import | Drop a file anywhere on the home screen and it opens as a document |
| Calm presence | A name tag shows while someone types, then fades so it never covers text |
| Access changes live | A new role applies in the open editor, with a short message saying what changed |

## Visual system

- **Type:** Geist for everything. Interface 14px, document text 17px on 1.7 line height, lines up to 68 characters, headings 36 and 23px.
- **Colour:** ink `#14201b`, secondary `#55635c`, sidebar `#f3f6f5`, lines `#dfe6e3`, accent `#0b7355`.
- **People:** Maya `#2456c9`, Arjun `#b8500a`, Lena `#a8246b`. White text is readable on all three.
- **Shape:** 8 to 9px corners on controls, 14px on panels. Shadows only on things that float.
- **Icons:** Lucide, one stroke weight, always for an obvious action.
- **Motion:** 150 to 200ms, only when something changes state. Off when the system asks for reduced motion.

## States

| State | What people see |
|---|---|
| Loading | Grey lines in the shape of the document |
| Empty list | "Nothing here yet. Start a document or drop in a file." |
| Offline | "Offline. Keep this tab open and your edits will sync." |
| View only | "View only" label, no toolbar |
| Access removed | "You no longer have access to this document", with a way back |
| Import failed | What was wrong with that file and which types work |
| Unknown email | "No one here uses that email. Ask them to sign up first." |

## What we did not take from the design guides

Constant looping animations, staggered list entrances and dark mode. The first two distract people who are writing. Dark mode doubles the visual checks for a four-hour build.
