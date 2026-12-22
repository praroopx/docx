# PRD: Docx, a small collaborative document editor

Status: approved 22 Dec 2026, updated as built. Timebox: 4 hours, ends about 00:50.

## Problem

Teams pass drafts around as files. People edit different copies, and nobody is sure which one is current. They need one place to open a draft, edit it together and control who can change it.

## Who uses it

| User | Needs |
|---|---|
| Owner | Start or import a draft, invite people, take access back |
| Editor | Open a shared draft and edit it at the same time as others |
| Viewer | Read the current version, without being able to change it |
| Reviewer | Test all of this in a few minutes, without signing up |

## Goals

1. Two people can type in the same document at once and both end up with the same text.
2. A document comes back after refresh with its formatting intact.
3. The server decides who can read or write. Hiding a button is not access control.
4. A reviewer can see sharing and real-time editing work within 3 minutes.

## What we build

| # | Feature | Done when |
|---|---|---|
| 1 | Accounts | Sign up and log in with email and password. Three demo users, one click each. Separate Chrome profiles hold separate users |
| 2 | Create, rename, reopen | A new document opens straight away. A rename shows in the list and for others who have it open |
| 3 | Rich text | Bold, italic, underline, headings 1 to 3, bullet and numbered lists, undo and redo. Undo only reverses your own changes |
| 4 | Real-time editing | Changes and named cursors appear for other people without a refresh |
| 5 | Save status | Shows Connecting, Saving, Synced or Offline. Edits made offline sync after reconnecting |
| 6 | Import | A `.txt`, `.md`, `.docx` or `.pdf` file up to 2 MB becomes a new document. The UI lists the types and limit. Bad files get a clear error |
| 7 | Sharing | The owner adds a person by email as Viewer or Editor, changes the role or removes them. This takes effect at once, even if the document is open |
| 8 | Document list | "My documents" and "Shared with me" are separate. Shared ones show the owner and your role |

Real-time editing and the Viewer/Editor roles go beyond the required scope. We chose them because "faster on shared work" is the point of the product.

## What we leave out

| Cut | Why |
|---|---|
| Google login, email verification, password reset | Needs an email service and shows little about the product |
| Comments, suggestions, version history | Each one is a product of its own |
| Public links | Sharing by person covers the brief |
| Tables, images, page layout | Would spread the editor thin. Images in an imported `.docx` are dropped, and the UI says so |
| Phone editing | Pages must be readable on a phone, but editing is designed for desktop |
| Deleting documents | Not in the brief. First thing to add next |

## Main flow, also the video script

1. Chrome profile A signs in as Maya, imports a `.docx` and renames it.
2. Maya shares it with Arjun as Editor.
3. Chrome profile B signs in as Arjun and finds it under "Shared with me".
4. Both type at the same time and see each other's cursors.
5. Maya changes Arjun to Viewer. Arjun's editor becomes read-only without a refresh.
6. Refresh both windows. Everything is still there.

## Risks

| Risk | Plan |
|---|---|
| Real-time takes too long | Prove two clients syncing on the deployed server before polishing any UI |
| Deployment surprises | Deploy a bare version early, not at the end |
| Reviewers share the same demo accounts | Seeded users see each other's test documents. The README says so |
| The free server sleeps when idle | A scheduled job keeps it awake during review, and the README warns about a slow first load |
