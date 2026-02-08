import { useEffect, useRef } from 'react';

const CHAT_PANEL_WIDTH_PX = 280;

// Canonical chat-based window resizing behavior.
// Uses `window.auriAPI.window.autoResize` so the main process can clamp/pin bounds.
// No-ops when `window.auriAPI.window.autoResize` is unavailable.
export function useChatDrivenWindowResize({
  isChatVisible,
  enabled = true,
  chatPanelWidthPx = CHAT_PANEL_WIDTH_PX,
}: {
  isChatVisible: boolean;
  enabled?: boolean;
  chatPanelWidthPx?: number;
}) {
  const isChatVisibleRef = useRef(isChatVisible);
  const lastChatVisibleRef = useRef<boolean | null>(null);
  const lastWidthWithChatRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);

  isChatVisibleRef.current = isChatVisible;

  useEffect(() => {
    if (!enabled) return;

    const onResize = () => {
      if (!isChatVisibleRef.current) return;
      lastWidthWithChatRef.current = window.innerWidth;
    };

    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      if (rafIdRef.current) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const api = window.auriAPI?.window;
    if (!api?.autoResize) return;

    const previous = lastChatVisibleRef.current;
    lastChatVisibleRef.current = isChatVisible;

    if (isChatVisible) {
      if (previous === false) {
        const targetWidth = lastWidthWithChatRef.current ?? window.innerWidth + chatPanelWidthPx;
        const targetHeight = window.innerHeight;

        if (rafIdRef.current) window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = window.requestAnimationFrame(() => {
          rafIdRef.current = null;
          api.autoResize(targetWidth, targetHeight);
          lastWidthWithChatRef.current = targetWidth;
        });
        return;
      }

      lastWidthWithChatRef.current = window.innerWidth;
      return;
    }

    if (previous !== true) return;

    const currentWidth = lastWidthWithChatRef.current ?? window.innerWidth;
    const targetWidth = currentWidth - chatPanelWidthPx;
    const targetHeight = window.innerHeight;

    if (rafIdRef.current) window.cancelAnimationFrame(rafIdRef.current);
    rafIdRef.current = window.requestAnimationFrame(() => {
      rafIdRef.current = null;
      api.autoResize(targetWidth, targetHeight);
    });
  }, [chatPanelWidthPx, enabled, isChatVisible]);
}
