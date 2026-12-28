# plan

a chrome extension that restyles albumoftheyear.org so it feels closer to apple music, without moving things around.

## rules

- keep the site's layout: no reordering, no new columns, no replaced markup. mostly css, with small scripts only where css can't do it.
- no vibecoded look: no gradient text, glow, glass cards on everything, emoji, or bouncing animation. colour comes from the album art, and score colours keep their meaning.
- inter, bundled, as the closest freely licensed match to san francisco. few sizes, few weights, tabular numbers.
- follow the site's own light or dark theme.
- if the site changes and a selector stops matching, that part falls back to the normal site.

## features

### album pages
1. **artwork backdrop**: the cover, heavily blurred and darkened, behind the header, fading into the page.
2. **score panel**: large white numbers on a quiet panel, keeping the site's own bar and arrangement.
3. **decimal scores**: show 93.9 instead of 94, only where the page itself provides the precise value. never invented.
4. **title block**: artist in grey above a large bold title.
5. **must hear pill**: outlined capsule instead of the stock badge.
6. **artwork**: soft corners, hairline edge, one natural shadow.
7. **track list**: apple music style rows with muted numbers, hairline dividers, a hover highlight and aligned durations and ratings.
8. **reviews**: calmer spacing, readable line height, clear score, muted metadata.

### everywhere
9. **navigation bar**: translucent, with a hairline border.
10. **album grids**: consistent corners, two-line titles, subtle hover.
11. **controls**: buttons, inputs, menus and tabs share one shape and focus style.
12. **accent**: apple music red for links and active states.
13. **comfort**: respects reduced motion and reduced transparency, with visible keyboard focus.

14. **every page**: covers, panels, buttons, menus, fields and dividers are recognised by how the site draws them, so home, charts, artist, user and list pages match without relying on class names.
15. **liquid glass**: refracting glass on the floating layer only (top bar, menus, buttons, score panel). content stays plain.

### settings
16. **popup**: a master switch plus a toggle per feature. changes apply live.

## working with DontInfluenceMe

it tags score elements with `data-dim` and hides them with `visibility: hidden`, and hides must hear badges with `display: none`. so this extension will:

- never set `visibility` or an `!important` `display` on anything it may hide.
- never rename, replace or clone score elements, and never put a form control inside one (it skips elements that contain them).
- draw score bars only from elements it already hides, so a bar can't reveal a hidden score.
- never put a score in a tooltip, attribute or colour outside a hidden element.
- use its own class prefix and storage, and leave alt+shift+d alone.

checked with both extensions loaded together, in either order, with hiding on, off, and toggled live.

## checks

- both extensions loaded in real chromium against stand-in pages, and against saved copies of real album, artist, home, list and profile pages (not committed). the live site blocks automated browsers, so its own stylesheet still needs a look by hand.
- desktop and phone widths, light and dark.
- before and after screenshots.
