import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useId, useState } from "react";

import { BankQr } from "#/components/bank-qr";
import { FormError } from "#/components/field";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { useLunar } from "#/hooks/use-lunar";
import { useSwapAction } from "#/hooks/use-swap-action";
import { describeDay } from "#/lib/dates";
import { formatLunar, toLunar } from "#/lib/lunar";
import { helperQrQuery, myQrQuery } from "#/lib/queries";
import { formatAmount, MAX_AMOUNT, type Swap } from "#/lib/swap";
import {
	acceptOffer,
	cancelSwap,
	confirmPayment,
	markPaid,
	offerSwap,
	reopenSwap,
	withdrawOffer,
} from "#/server/swap.functions";

type Act = ReturnType<typeof useSwapAction>["act"];
interface StepProps {
	swap: Swap;
	pending: boolean;
	act: Act;
}

/** One swap under way, with whatever I can do about it now. */
export function SwapCard({ swap }: { swap: Swap }) {
	const { pending, error, act } = useSwapAction();
	const showLunar = useLunar();
	const Step = swap.isMine ? MyRequest : TheirRequest;

	return (
		<li className="grid gap-3 rounded-md border bg-card p-4">
			<div>
				<p className="font-semibold">
					{swap.isMine
						? "Bạn xin đổi ca"
						: `${swap.requesterName} cần người trực thay`}
				</p>
				<p className="text-sm text-muted-foreground">
					{describeDay(swap.date)}
					{showLunar && `, âm lịch ${formatLunar(toLunar(swap.date))}`}
				</p>
				{swap.note && <p className="mt-2 break-words">{swap.note}</p>}
			</div>
			<Step swap={swap} pending={pending} act={act} />
			<FormError>{error}</FormError>
		</li>
	);
}

const Actions = ({ children }: { children: ReactNode }) => (
	<div className="flex flex-wrap gap-2">{children}</div>
);

function MyRequest({ swap, pending, act }: StepProps) {
	const { id: requestId, helperName, status, offers } = swap;
	const amount = swap.amount ?? 0;
	const cancel = (
		<Button
			variant="ghost"
			disabled={pending}
			onClick={() => {
				const paid = status === "paid" && amount > 0;
				const question = `Hủy yêu cầu đổi ca? Hãy tự liên hệ ${helperName} để lấy lại tiền.`;
				if (paid && !window.confirm(question)) return;
				void act(() => cancelSwap({ data: { requestId } }));
			}}
		>
			Hủy yêu cầu
		</Button>
	);

	if (swap.moved || (swap.past && status === "open")) {
		return (
			<>
				<p className="text-sm">
					{swap.moved
						? "Quản trị đã đổi lịch ngày này nên không đổi ca được nữa."
						: "Ngày này đã qua."}
				</p>
				<Actions>{cancel}</Actions>
			</>
		);
	}

	if (status === "paid") {
		return (
			<>
				<p className="text-sm">
					{amount > 0
						? `Đang chờ ${helperName} xác nhận đã nhận ${formatAmount(amount)}.`
						: `Đang chờ ${helperName} xác nhận.`}{" "}
					Bạn vẫn trực ngày này cho đến lúc đó.
				</p>
				<Actions>{cancel}</Actions>
			</>
		);
	}

	if (status === "accepted") {
		return (
			<>
				<p className="text-sm">
					{amount > 0 ? (
						<>
							Hãy chuyển <strong>{formatAmount(amount)}</strong> cho{" "}
							{helperName}, rồi bấm xác nhận.
						</>
					) : (
						`${helperName} trực thay miễn phí.`
					)}
				</p>
				{amount > 0 && <HelperQr swap={swap} />}
				<Actions>
					<Button
						disabled={pending}
						onClick={() => act(() => markPaid({ data: { requestId } }))}
					>
						{amount > 0 ? "Tôi đã chuyển khoản" : `Nhờ ${helperName}`}
					</Button>
					<Button
						variant="outline"
						disabled={pending}
						onClick={() => act(() => reopenSwap({ data: { requestId } }))}
					>
						Chọn người khác
					</Button>
					{cancel}
				</Actions>
			</>
		);
	}

	return (
		<>
			{offers.length > 0 ? (
				<ul className="divide-y border-y">
					{offers.map((offer) => (
						<li key={offer.userId} className="flex items-center gap-3 py-2">
							<div className="min-w-0 flex-1">
								<p className="truncate">{offer.name}</p>
								<p className="text-sm text-muted-foreground tabular-nums">
									{formatAmount(offer.amount)}
								</p>
							</div>
							<Button
								size="sm"
								disabled={pending}
								aria-label={`Chọn ${offer.name}`}
								onClick={() =>
									act(() =>
										acceptOffer({
											data: {
												requestId,
												helperId: offer.userId,
												amount: offer.amount,
											},
										}),
									)
								}
							>
								Chọn
							</Button>
						</li>
					))}
				</ul>
			) : (
				<p className="text-sm">
					Chưa có ai nhận. Bạn sẽ được báo khi có người trả lời.
				</p>
			)}
			<Actions>{cancel}</Actions>
		</>
	);
}

function HelperQr({ swap }: { swap: Swap }) {
	const {
		data: qr,
		isPending,
		isError,
	} = useQuery(helperQrQuery(swap.id, swap.helperId));
	if (isPending) {
		return <p className="text-sm text-muted-foreground">Đang tải mã QR…</p>;
	}
	if (isError || !qr) {
		return (
			<p className="text-sm">
				{isError
					? "Không tải được mã QR. Hãy tải lại trang."
					: `${swap.helperName} chưa có ảnh QR. Hãy liên hệ trực tiếp.`}
			</p>
		);
	}
	return (
		<div className="grid justify-items-start gap-2">
			<img
				src={qr}
				alt={`Mã QR ngân hàng của ${swap.helperName}`}
				className="w-full max-w-sm rounded-md border bg-white"
			/>
			{/* For paying on this same phone: bank apps can open a saved image. */}
			<Button asChild variant="outline" size="sm">
				<a href={qr} download={`qr-${swap.helperName}.jpg`}>
					Lưu ảnh QR
				</a>
			</Button>
		</div>
	);
}

function TheirRequest({ swap, pending, act }: StepProps) {
	const { id: requestId, requesterName, status, myAmount } = swap;
	const amount = swap.amount ?? 0;

	if (swap.moved) {
		return (
			<p className="text-sm">
				Quản trị đã đổi lịch ngày này nên không đổi ca được nữa. Hãy liên hệ{" "}
				{requesterName}.
			</p>
		);
	}

	if (status === "accepted") {
		return (
			<p className="text-sm">
				{amount > 0
					? `${requesterName} đã chọn bạn và đang chuyển ${formatAmount(amount)}.`
					: `${requesterName} đã chọn bạn.`}{" "}
				Bạn sẽ được báo khi cần xác nhận.
			</p>
		);
	}

	if (status === "paid") {
		const answer = (received: boolean) =>
			act(() => confirmPayment({ data: { requestId, received } }));
		return (
			<>
				<p className="text-sm">
					{amount > 0 ? (
						<>
							{requesterName} báo đã chuyển{" "}
							<strong>{formatAmount(amount)}</strong>. Hãy kiểm tra tài khoản
							trước khi xác nhận.
						</>
					) : (
						`${requesterName} nhờ bạn trực thay.`
					)}{" "}
					Xác nhận xong, ngày này là ca của bạn.
				</p>
				<Actions>
					<Button disabled={pending} onClick={() => answer(true)}>
						{amount > 0 ? "Đã nhận tiền, nhận ca" : "Nhận ca"}
					</Button>
					<Button
						variant="outline"
						disabled={pending}
						onClick={() => answer(false)}
					>
						{amount > 0 ? "Chưa nhận được" : "Từ chối"}
					</Button>
				</Actions>
			</>
		);
	}

	if (myAmount !== null) {
		return (
			<>
				<p className="text-sm">
					Bạn đã nhận với giá <strong>{formatAmount(myAmount)}</strong>. Đang
					chờ {requesterName} chọn.
				</p>
				<Actions>
					<Button
						variant="outline"
						disabled={pending}
						onClick={() => act(() => withdrawOffer({ data: { requestId } }))}
					>
						Rút lại
					</Button>
				</Actions>
			</>
		);
	}

	return <OfferForm swap={swap} pending={pending} act={act} />;
}

function OfferForm({ swap, pending, act }: StepProps) {
	const inputId = useId();
	const [value, setValue] = useState("");
	const { data: qr } = useQuery(myQrQuery);
	const amount = Number(value);
	const valid =
		value !== "" &&
		Number.isInteger(amount) &&
		amount >= 0 &&
		amount <= MAX_AMOUNT;
	const needsQr = valid && amount > 0 && qr === null;

	return (
		<form
			noValidate
			className="grid gap-3"
			onSubmit={(event) => {
				event.preventDefault();
				if (!valid || needsQr) return;
				void act(() => offerSwap({ data: { requestId: swap.id, amount } }));
			}}
		>
			<div className="grid gap-2">
				<label htmlFor={inputId} className="text-sm font-medium">
					Bạn nhận với giá bao nhiêu?
				</label>
				<div className="flex items-center gap-2">
					<Input
						id={inputId}
						type="number"
						inputMode="numeric"
						min={0}
						max={MAX_AMOUNT}
						step={1000}
						value={value}
						onChange={(event) => setValue(event.target.value)}
						aria-describedby={`${inputId}-hint`}
						className="w-36"
					/>
					đ
				</div>
				<p id={`${inputId}-hint`} className="text-sm text-muted-foreground">
					{valid && amount > 0
						? `Tức là ${formatAmount(amount)}.`
						: "Điền 0 nếu giúp miễn phí."}
				</p>
			</div>
			{needsQr && (
				<div className="grid gap-2">
					<p className="text-sm">
						Thêm ảnh QR ngân hàng để {swap.requesterName} chuyển khoản cho bạn.
						Ảnh được lưu cho những lần sau.
					</p>
					<BankQr />
				</div>
			)}
			<Actions>
				<Button type="submit" disabled={pending || !valid || needsQr}>
					Nhận trực thay
				</Button>
			</Actions>
		</form>
	);
}
