import { useQuery } from "@tanstack/react-query";
import { BellIcon } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import { FormError } from "#/components/field";
import { Button } from "#/components/ui/button";
import {
	forgetDevice,
	getPushStatus,
	onDeviceChange,
	refreshDevice,
	turnOnPush,
} from "#/lib/push";
import { pushConfigQuery } from "#/lib/queries";

const isApplePhone = () => /iPhone|iPad/.test(navigator.userAgent);

/** Turns duty reminders on or off for this browser. */
export function PushToggle({ userId }: { userId: string }) {
	const { data: config } = useQuery(pushConfigQuery);
	const status = useSyncExternalStore(
		onDeviceChange,
		() => getPushStatus(userId),
		() => null,
	);
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (config) refreshDevice(config, userId).catch(console.error);
	}, [config, userId]);

	if (!config || !status) return null;

	if (status === "unsupported") {
		return (
			<p className="text-sm text-muted-foreground">
				{isApplePhone()
					? "Muốn nhận thông báo trên iPhone, hãy bấm Chia sẻ, chọn Thêm vào MH chính, rồi mở trang từ biểu tượng đó."
					: "Trình duyệt này không hỗ trợ thông báo."}
			</p>
		);
	}
	if (status === "blocked") {
		return (
			<p className="text-sm text-muted-foreground">
				Thông báo đang bị chặn. Hãy cho phép trang này gửi thông báo trong cài
				đặt trình duyệt, rồi tải lại trang.
			</p>
		);
	}

	const change = async (action: () => Promise<void>) => {
		setPending(true);
		setError(null);
		try {
			await action();
		} catch (cause) {
			console.error(cause);
			setError("Không đổi được cài đặt thông báo. Hãy thử lại.");
		}
		setPending(false);
	};

	return (
		<div className="grid gap-2">
			{status === "on" ? (
				<div className="flex flex-wrap items-center justify-between gap-2 text-sm">
					<p>Thiết bị này sẽ nhắc khi đến lượt bạn.</p>
					<Button
						size="sm"
						variant="outline"
						disabled={pending}
						onClick={() => change(forgetDevice)}
					>
						Tắt thông báo
					</Button>
				</div>
			) : (
				<Button
					variant="outline"
					disabled={pending}
					onClick={() => change(() => turnOnPush(config, userId))}
				>
					<BellIcon />
					{pending ? "Đang bật…" : "Nhắc tôi khi đến lượt"}
				</Button>
			)}
			<FormError>{error}</FormError>
		</div>
	);
}
