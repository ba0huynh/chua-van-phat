import type { listSwaps } from "#/server/swap.functions";

/**
 * How a duty day changes hands:
 *
 * open:      free people have been told and can offer to take the day
 * accepted:  the requester chose an offer, and is paying it
 * paid:      the requester says the money is sent
 * done:      the helper confirmed receiving it, and now has the day
 * cancelled: the requester keeps the day
 */
export const SWAP_STATUSES = [
	"open",
	"accepted",
	"paid",
	"done",
	"cancelled",
] as const;

export const MAX_AMOUNT = 100_000_000;
export const MAX_NOTE = 200;

/** `150.000 đ`, or `miễn phí` */
export const formatAmount = (amount: number) =>
	amount === 0 ? "miễn phí" : `${amount.toLocaleString("vi-VN")} đ`;

export type Swap = Awaited<ReturnType<typeof listSwaps>>[number];

/** Whether the next step of this swap is up to me. */
export function needsMe(swap: Swap, myId: string) {
	if (swap.isMine) {
		return (
			swap.status === "accepted" ||
			(swap.status === "open" && swap.offers.length > 0)
		);
	}
	return swap.status === "open"
		? swap.myAmount === null
		: swap.status === "paid" && swap.helperId === myId;
}
