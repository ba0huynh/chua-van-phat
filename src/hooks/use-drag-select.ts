import { type PointerEvent, useEffect, useRef } from "react";

import type { DayRange } from "#/components/duty-calendar";

/** How long a finger must rest on a day first; a quicker swipe scrolls. */
const HOLD_MS = 350;
/** Movement smaller than this is a shaky click, not a drag. */
const SLOP_PX = 8;
/** Dragging this close to the top or bottom of the page scrolls it. */
const EDGE_PX = 56;
const SCROLL_PX = 8;

const dayAt = (target: Element | null) =>
	target?.closest<HTMLElement>("[data-day]")?.dataset.day;

/**
 * Press a day and drag to select several. `onSelect` is told whether the drag
 * is still going on. Days are found through their `data-day` attribute.
 */
export function useDragSelect<List extends HTMLElement>(
	onSelect: ((range: DayRange, dragging: boolean) => void) | undefined,
) {
	const listRef = useRef<List>(null);
	const selecting = useRef(false);
	const endPress = useRef<(() => void) | null>(null);

	useEffect(() => {
		const list = listRef.current;
		// Keeps the page still under a selecting finger. React's own touch
		// listeners cannot do this, and Safari needs it in place beforehand.
		const holdStill = (event: TouchEvent) => {
			if (selecting.current && event.cancelable) event.preventDefault();
		};
		list?.addEventListener("touchmove", holdStill, { passive: false });
		return () => {
			list?.removeEventListener("touchmove", holdStill);
			endPress.current?.();
		};
	}, []);

	/** The bottom of what can be seen, above the tab bar that phones show. */
	const visibleBottom = () =>
		window.innerHeight -
		(Number.parseFloat(
			getComputedStyle(document.documentElement).scrollPaddingBottom,
		) || 0);

	function onPointerDown(event: PointerEvent<List>) {
		if (!onSelect || event.button !== 0 || !event.isPrimary) return;
		const start = dayAt(event.target as Element);
		if (!start) return;
		endPress.current?.();

		const { pointerId, clientX, clientY } = event;
		const listeners = new AbortController();
		let y = clientY;
		let last = start;
		let moved = false;
		let frame = 0;
		let holdTimer: ReturnType<typeof setTimeout> | undefined;

		const select = (dragging: boolean) =>
			onSelect(
				last < start ? { from: last, to: start } : { from: start, to: last },
				dragging,
			);

		const begin = () => {
			selecting.current = true;
			select(true);
		};

		const follow = (x: number) => {
			const inside = Math.min(Math.max(y, 1), visibleBottom() - 1);
			const day = dayAt(document.elementFromPoint(x, inside));
			if (!day || day === last) return;
			last = day;
			select(true);
		};

		const end = () => {
			clearTimeout(holdTimer);
			cancelAnimationFrame(frame);
			listeners.abort();
			endPress.current = null;
			if (selecting.current) {
				selecting.current = false;
				select(false);
			}
		};
		endPress.current = end;

		const onMove = (move: globalThis.PointerEvent) => {
			if (move.pointerId !== pointerId) return;
			const x = move.clientX;
			y = move.clientY;
			if (!moved && Math.hypot(x - clientX, y - clientY) < SLOP_PX) return;
			if (!selecting.current) {
				end();
				return;
			}
			moved = true;
			follow(x);

			cancelAnimationFrame(frame);
			const scroll = () => {
				const nearTop = y < EDGE_PX;
				if (!nearTop && y <= visibleBottom() - EDGE_PX) return;
				window.scrollBy(0, nearTop ? -SCROLL_PX : SCROLL_PX);
				follow(x);
				frame = requestAnimationFrame(scroll);
			};
			frame = requestAnimationFrame(scroll);
		};
		const onEnd = (up: globalThis.PointerEvent) => {
			if (up.pointerId === pointerId) end();
		};

		const { signal } = listeners;
		window.addEventListener("pointermove", onMove, { signal });
		window.addEventListener("pointerup", onEnd, { signal });
		window.addEventListener("pointercancel", onEnd, { signal });

		if (event.pointerType === "touch") {
			holdTimer = setTimeout(begin, HOLD_MS);
		} else {
			begin();
		}
	}

	return { listRef, onPointerDown };
}
