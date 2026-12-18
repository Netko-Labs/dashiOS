/**
 * A first-party window's frame, laid out the way System Settings is: an
 * optional sidebar on the left that runs to the top edge, and over the
 * content a toolbar with the window's title and its controls (search, a
 * segmented control, buttons). With the unified title bar the compositor
 * draws its window controls over the top-left corner (over the sidebar when
 * there is one); the toolbar and the sidebar's top strip are where the window
 * is grabbed. With the standard title bar the compositor shows the title, and
 * the toolbar only holds the controls.
 *
 * The toolbar is the window's one chrome row (docs/design.html, VS-1): the
 * title is one line, and there is no footer. A count goes in the sidebar or
 * the content; something happening (a job's progress, an error) is a
 * `notice` that floats over the content's foot and takes no room from it.
 */

import { Text, useWindowActive, useWindowChrome, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { Frosted } from "./frosted.tsx";
import { SIDEBAR } from "./sidebar.tsx";
import { CLEAR, SPACE, scaled, useColors, useSurface, useTextScale, WEIGHT, WindowFocusContext } from "./theme/index.ts";
import { TooltipLayer } from "./tooltip.tsx";
import { WindowTitle } from "./window-title.tsx";

/** The toolbar's height at the standard text size, and when the compositor reports no window controls to line up with. */
export const TOOLBAR_HEIGHT = 38;

/**
 * The toolbar's height at text size `size` (VS-1: the one row grows with its words, D1165). The shell tells
 * the compositor (`chrome {row}`), which centres the window's lights in it and reports their strip that high.
 */
export function toolbarHeight(size: number): number {
  return scaled(TOOLBAR_HEIGHT, size);
}
export const SIDEBAR_WIDTH = 200;
/** A wizard's page (VS-3: Setup, the Installer): its words this far in from the window's sides. */
export const WIZARD_PAGE = { inset: 56 } as const;

export interface TitleBarInset {
  /** The window has the unified title bar, with the controls over the content. */
  unified: boolean;
  /** Height of the strip the window controls sit in; 0 with the standard title bar. */
  top: number;
  /** Where content may start beside the controls; 0 with the standard title bar. */
  leading: number;
}

/** What a custom layout (a calculator's display) must keep clear for the window controls. */
export function useTitleBarInset(): TitleBarInset {
  const { titleBar, controls } = useWindowChrome();
  if (!controls) return { unified: titleBar === "unified", top: 0, leading: 0 };
  return { unified: true, top: Math.ceil(controls.y + controls.height), leading: Math.ceil(controls.x + controls.width) };
}

/**
 * The toolbar's left inset: 18 after a sidebar, else clear of the window
 * controls by 14. A sidebar narrower than the controls (a rail) leaves the
 * toolbar to clear what they still cover.
 */
export function toolbarInset(leading: number, sidebarWidth: number): number {
  if (leading <= 0) return 18;
  return Math.max(18, leading + 14 - sidebarWidth);
}

/**
 * The rail's width (LA-5): 76, or wider for wider window controls, with the room they have on their left on their
 * right too, so all three shapes sit on the rail's glass and none straddles its edge (D1463).
 */
export function railWidth(controls: { x: number; width: number } | null | undefined): number {
  if (!controls) return SIDEBAR.rail;
  return Math.max(SIDEBAR.rail, Math.ceil(2 * controls.x + controls.width));
}

export interface AppWindowProps {
  /** The window's name, on one line. */
  title: string;
  /**
   * A short word about it, after the title on the same line, muted ("All Notes — 3 notes").
   * Never a second line: short of room it gives way first, then the title. A long one is cut
   * with an ellipsis down to `DETAIL_KEEP`; with less room than that (or than a short one
   * needs whole) it is not shown, never a bare "…".
   */
  detail?: string;
  /** Controls at the toolbar's start, before the title (back and forward). */
  leading?: ReactNode;
  /** The toolbar's controls, at its end. */
  toolbar?: ReactNode;
  /**
   * VS-8: the title's room given away. What takes its place (Find, Files'
   * omnibox) goes in `titleSlot`, filling the toolbar between `leading` and
   * `toolbar`; `title` stays the window's name (the Dock, the switcher,
   * screen readers). With neither, the title shows.
   */
  hideTitle?: boolean;
  titleSlot?: ReactNode;
  /** Tools after the title, in its row (Preview's): the title's detail gives way before them (WindowTitle). */
  afterTitle?: ReactNode;
  /** The sidebar's rows (`SidebarSection`s and `SidebarItem`s). */
  sidebar?: ReactNode;
  sidebarWidth?: number;
  /** The sidebar folded to its rail (LA-5), as wide as the window controls: its rows draw `rail` too. */
  rail?: boolean;
  /** A right click on the sidebar where no row has a menu of its own (its empty space, a section's head): the sidebar's menu (D1797). */
  onSidebarMenu?: (at: { x: number; y: number }) => void;
  /**
   * Something happening, floating over the foot of the content (a `Notice`):
   * a job's progress, an error with its action. Only while it lasts.
   */
  notice?: ReactNode;
  /** Above everything: a sheet or a popup menu. */
  overlay?: ReactNode;
  /** The content paints no ground, so glass shown in it frosts what is behind the window: the gallery's Glass page only (GL-6). */
  seeThrough?: boolean;
  children: ReactNode;
}

export function AppWindow({
  title,
  detail,
  leading,
  toolbar,
  hideTitle,
  titleSlot,
  afterTitle,
  sidebar,
  sidebarWidth: wide = SIDEBAR_WIDTH,
  rail,
  onSidebarMenu,
  notice,
  overlay,
  seeThrough = false,
  children,
}: AppWindowProps) {
  const colors = useColors();
  const surface = useSurface();
  const inset = useTitleBarInset();
  const { controls } = useWindowChrome();
  // Text size reaches the window's one row (TY-3, VS-1): it grows with the words it holds, still one row.
  const { at } = useTextScale();
  // The compositor's strip is the same height once the shell has told it (`toolbarHeight`); never shorter than it.
  const height = Math.max(inset.top, at(TOOLBAR_HEIGHT));
  const sidebarWidth = rail ? railWidth(controls) : wide;
  const titleGone = hideTitle === true || titleSlot !== undefined;
  // Without focus every selection in it turns neutral (CO-9).
  const focused = useWindowActive();
  return (
    // The focus ring is kombu in every control inside (KB-2).
    // With a sidebar the window paints no ground of its own: the sidebar is glass (or its twin), the content opaque (GL-6).
    <View
      style={{
        flex: 1,
        flexDirection: "row",
        backgroundColor: seeThrough || sidebar !== undefined ? CLEAR : surface.window,
        position: "relative",
        focusRingColor: colors.focusRing,
      }}
    >
      <WindowFocusContext.Provider value={focused}>
        <TooltipLayer>
          {sidebar !== undefined && (
            <WindowSidebar width={sidebarWidth} top={inset.unified ? height : WINDOW_SIDEBAR_TOP} focused={focused} onMenu={onSidebarMenu}>
              {sidebar}
            </WindowSidebar>
          )}
          <View style={{ flex: 1, flexDirection: "column", minWidth: 0, ...(sidebar !== undefined && !seeThrough ? { backgroundColor: surface.window } : {}) }}>
            {(inset.unified || toolbar !== undefined || titleSlot !== undefined) && (
              <WindowToolbar
                height={height}
                inset={toolbarInset(inset.leading, sidebar === undefined ? 0 : sidebarWidth)}
                ground={seeThrough}
                title={
                  !titleGone && inset.unified ? (
                    <WindowTitle title={title} {...(detail ? { detail } : {})} {...(afterTitle !== undefined ? { after: afterTitle } : {})} />
                  ) : null
                }
                {...{ leading, titleSlot, toolbar }}
              />
            )}
            <View style={{ flex: 1, flexDirection: "column", minHeight: 0, position: "relative" }}>
              {children}
              {notice !== undefined && notice !== null && notice !== false && (
                <View testID="window-notice" style={{ position: "absolute", left: 16, right: 16, bottom: 14, alignItems: "center" }}>
                  {notice}
                </View>
              )}
            </View>
          </View>
          {overlay}
        </TooltipLayer>
      </WindowFocusContext.Provider>
    </View>
  );
}

/** The toolbar row: its leading controls, the title (or what takes its room), its controls; a grab handle. */
function WindowToolbar({
  height,
  inset,
  ground,
  title,
  leading,
  titleSlot,
  toolbar,
}: {
  height: number;
  inset: number;
  /** Paint the window's ground (a see-through window's toolbar stays opaque, GL-6). */
  ground: boolean;
  title: ReactNode;
  leading: ReactNode;
  titleSlot: ReactNode;
  toolbar: ReactNode;
}) {
  const colors = useColors();
  const surface = useSurface();
  return (
    <View
      testID="window-toolbar"
      dragRegion
      style={{
        height,
        flexShrink: 0,
        flexDirection: "row",
        alignItems: "center",
        gap: SPACE.gap,
        paddingLeft: inset,
        paddingRight: SPACE.inset,
        borderBottomWidth: 1,
        borderColor: colors.separator,
        ...(ground ? { backgroundColor: surface.window } : {}),
      }}
    >
      {leading}
      {titleSlot}
      {title ?? (titleSlot === undefined && <View style={{ flex: 1 }} />)}
      {toolbar}
    </View>
  );
}

/**
 * One sidebar (LA-1, decisions.md D1101): its rows 32 apart, touching, and a section's head in one voice (11
 * SemiBold, the sub, as written: Title case) that belongs to its own rows: 16 under the rows above (14 here and the
 * list's 2), 2 over its own.
 */
export const SIDEBAR_SECTION = { after: 14, under: SPACE.xxs } as const;

/**
 * A heading over a run of sidebar rows: one Tab stop, where ↑ and ↓ move the
 * selection, as on the Mac (KB-1).
 */
export function SidebarSection({ title, children }: { title?: string; children: ReactNode }) {
  const colors = useColors();
  const { type } = useTextScale();
  return (
    <View focusGroup selectsOnFocus style={{ flexDirection: "column", flexShrink: 0, marginBottom: SIDEBAR_SECTION.after }}>
      {title !== undefined && (
        <View style={{ paddingHorizontal: SPACE.m, paddingBottom: SIDEBAR_SECTION.under }}>
          <Text style={{ fontSize: type.caption.size, fontWeight: WEIGHT.semibold, color: colors.textMuted }}>{title}</Text>
        </View>
      )}
      {children}
    </View>
  );
}

/** The sidebar's strip under the window controls when the title bar is the compositor's. */
const WINDOW_SIDEBAR_TOP = 10;

/**
 * The sidebar, its top strip a grab handle: thick glass while its window has focus, thick's solid twin
 * with neutral inks without it (GL-2, decisions.md D813). The twin comes at once, within MOTION.exit.
 */
type OnMenu = AppWindowProps["onSidebarMenu"];
function WindowSidebar({ width, top, focused, onMenu, children }: { width: number; top: number; focused: boolean; onMenu: OnMenu; children: ReactNode }) {
  const colors = useColors();
  return (
    <Frosted
      level="thick"
      solid={!focused}
      testID="window-sidebar"
      // A row with a menu of its own takes its right click first, the innermost (D1797).
      {...(onMenu ? { onContextMenu: (event: { x: number; y: number }) => onMenu({ x: event.x, y: event.y }) } : {})}
      style={{
        width,
        flexShrink: 0,
        flexDirection: "column",
        gap: SPACE.xxs,
        paddingHorizontal: SPACE.gap,
        paddingBottom: SPACE.gap,
        borderRightWidth: 1,
        borderColor: colors.separator,
      }}
    >
      <View dragRegion style={{ height: top, flexShrink: 0, marginLeft: -SPACE.gap, marginRight: -SPACE.gap }} />
      {children}
    </Frosted>
  );
}
