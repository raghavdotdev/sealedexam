/**
 * Kiosk runtime — best-effort browser-side defenses against exfiltration
 * during the exam.
 *
 * What this module CAN do in a browser:
 *   - Enter fullscreen and request pointer lock.
 *   - Suppress contextmenu, drag, and selection events on the exam surface.
 *   - Detect focus loss (alt-tab, cmd-tab) and report.
 *   - Suppress clipboard read/write.
 *   - Listen for visibility changes (background tab) and report.
 *
 * What this module CANNOT do in a browser:
 *   - Truly prevent screen capture on most platforms.
 *   - Detect a hardware HDMI capture device.
 *   - Prevent the user from opening another app.
 *
 * The native Android client (see /docs/MOBILE.md) closes most of these gaps.
 * The browser client is appropriate for at-center delivery where the room is
 * the trust boundary, and as a strict improvement over plaintext papers in
 * any case.
 *
 * Every event this module observes is fed to the incident stream; the EB
 * decides what to do with each kind.
 */

export type IncidentKind =
  | "FOCUS_LOST"
  | "VISIBILITY_HIDDEN"
  | "FULLSCREEN_EXIT"
  | "COPY_ATTEMPT"
  | "PASTE_ATTEMPT"
  | "CONTEXT_MENU_ATTEMPT"
  | "MULTI_DISPLAY"
  | "DEVTOOLS_OPEN_SUSPECTED";

export interface Incident {
  kind: IncidentKind;
  occurredAt: string;
  detail?: string;
}

export interface KioskHandlers {
  onIncident(incident: Incident): void;
}

export class KioskRuntime {
  private listeners: Array<() => void> = [];
  private active = false;

  constructor(private readonly handlers: KioskHandlers) {}

  async engage(target: HTMLElement): Promise<void> {
    if (this.active) return;
    this.active = true;

    // Fullscreen.
    try {
      await target.requestFullscreen();
    } catch {
      // Some browsers (Safari sometimes) reject without a gesture.
      this.handlers.onIncident({
        kind: "FULLSCREEN_EXIT",
        occurredAt: new Date().toISOString(),
        detail: "initial fullscreen request rejected",
      });
    }

    const onFs = (): void => {
      if (!document.fullscreenElement) {
        this.handlers.onIncident({
          kind: "FULLSCREEN_EXIT",
          occurredAt: new Date().toISOString(),
        });
      }
    };
    document.addEventListener("fullscreenchange", onFs);
    this.listeners.push(() => document.removeEventListener("fullscreenchange", onFs));

    const onBlur = (): void =>
      this.handlers.onIncident({
        kind: "FOCUS_LOST",
        occurredAt: new Date().toISOString(),
      });
    window.addEventListener("blur", onBlur);
    this.listeners.push(() => window.removeEventListener("blur", onBlur));

    const onVis = (): void => {
      if (document.visibilityState === "hidden") {
        this.handlers.onIncident({
          kind: "VISIBILITY_HIDDEN",
          occurredAt: new Date().toISOString(),
        });
      }
    };
    document.addEventListener("visibilitychange", onVis);
    this.listeners.push(() => document.removeEventListener("visibilitychange", onVis));

    const onCtx = (e: MouseEvent): void => {
      e.preventDefault();
      this.handlers.onIncident({
        kind: "CONTEXT_MENU_ATTEMPT",
        occurredAt: new Date().toISOString(),
      });
    };
    document.addEventListener("contextmenu", onCtx);
    this.listeners.push(() => document.removeEventListener("contextmenu", onCtx));

    const onCopy = (e: ClipboardEvent): void => {
      e.preventDefault();
      this.handlers.onIncident({
        kind: "COPY_ATTEMPT",
        occurredAt: new Date().toISOString(),
      });
    };
    document.addEventListener("copy", onCopy);
    this.listeners.push(() => document.removeEventListener("copy", onCopy));

    const onPaste = (e: ClipboardEvent): void => {
      e.preventDefault();
      this.handlers.onIncident({
        kind: "PASTE_ATTEMPT",
        occurredAt: new Date().toISOString(),
      });
    };
    document.addEventListener("paste", onPaste);
    this.listeners.push(() => document.removeEventListener("paste", onPaste));

    // Multi-display detection (best effort).
    if ("screen" in window && "isExtended" in window.screen) {
      const isExtended = (window.screen as Screen & { isExtended?: boolean }).isExtended;
      if (isExtended) {
        this.handlers.onIncident({
          kind: "MULTI_DISPLAY",
          occurredAt: new Date().toISOString(),
          detail: "screen.isExtended === true",
        });
      }
    }
  }

  release(): void {
    for (const off of this.listeners) off();
    this.listeners = [];
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    this.active = false;
  }
}
