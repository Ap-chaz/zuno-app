# ZUNO dashboards: design rules

The layout follows the signed-in Wise app, in ZUNO's own colours and font. Wise doesn't
publish its app design rules any more, so the sizes marked "measured" come from screenshots
of the real app, scaled to a 1440px wide screen. The general rules were checked against
two unofficial write-ups on Refero Styles (Wise and Wise Design).

## Swapped for ZUNO
| Wise | ZUNO |
|---|---|
| Lime button | Gold `--primary` |
| Forest green text | Navy `--foreground` |
| Pale green-grey cards | Sand `--surface-2` |
| Inter and Wise Sans | Plus Jakarta Sans everywhere |

## Sizes (measured)
| Part | Size |
|---|---|
| Side menu | 240px wide, no line or box; 48px rows; the current page is only darker and bolder |
| Content column | 884px, centred in the space beside the menu |
| Balance | small grey label, then about 32px semibold |
| Buttons | pills with an icon; 40px tall (Wise uses about 32px, too small for thumbs) |
| Cards | about 204px tall, 16px corners, 16px padding, 12px gap, three in a row |
| Card content | 48px circle and name at the top; grey line and 22px figure at the bottom |
| Section title | 22px semibold, underlined link on the right |
| List row | 48px icon circle, name and status, amount and date; no divider lines |
| Banner | one picture per home page, 16px corners, heavy white headline |
| Deal page | one outlined card: summary, tabs, then steps beside a sand action box |

## Rules
- One gold button per group. The others are sand, or underlined text.
- No shadows, gradients on panels, or dark blue panels.
- Gold circle: waiting on you. Red circle: a problem. Plain circle: information.
- Finished steps have a thin green tick. The current step has a dark dot and bold text.
- "Needs you now" is rows in one outlined box, never tiles. Only rows of pills (categories, filters, seller links) slide sideways: always one line on phones, never wrapped.
- Phones have no bottom bar. Home's quick actions are the menu, and every other page has a back arrow.
- Every page uses `Page` from `src/components/zuno/dash/ui.tsx`, so titles and gaps stay the same.
- Status is written in words, not coloured labels. Never add a button that only says "coming soon".

- Text sizes (these replace any bigger ones above): balance 28px, page title 24px, section title 18px, card and row names 15 to 16px, details 13 to 14px, smallest 12px. Typing boxes stay 16px, or iPhones zoom in.
- Home starts with one outlined panel (`HomePanel`): balance with an eye beside its label, then shortcuts under a thin line, like Safaricom My OneApp. Four across on phones. On bigger screens the first one becomes the gold button beside the balance.
- Admin pages use `AdminPage` from `src/components/zuno/dash/admin.tsx`; `AdminGate` adds the frame and side menu. Anything serious (money, suspending, sending to everyone) asks first with `AskDialog`, never the browser's own pop-ups.
- Charts: one dark colour, thin bars, no gold (too faint on white), with the numbers available as text.
