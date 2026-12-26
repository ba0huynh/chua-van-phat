import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useId } from "react";

import { FormError } from "#/components/field";
import { Button } from "#/components/ui/button";
import { useAction } from "#/hooks/use-action";
import { toSmallJpeg } from "#/lib/image";
import { myQrQuery } from "#/lib/queries";
import { cn } from "#/lib/utils";
import { deleteMyQr, saveMyQr } from "#/server/swap.functions";

/** Lets someone add the bank QR code that others will pay them with. */
export function BankQr() {
	const inputId = useId();
	const queryClient = useQueryClient();
	const { data: qr, isPending: loading } = useQuery(myQrQuery);
	const { pending, error, run } = useAction();
	if (loading) return null;

	const reload = () =>
		queryClient.invalidateQueries({ queryKey: myQrQuery.queryKey });

	async function save(file: File) {
		let image: string;
		try {
			image = await toSmallJpeg(file);
		} catch (cause) {
			console.error(cause);
			return { error: "Không đọc được ảnh này. Hãy chọn ảnh JPG hoặc PNG." };
		}
		await saveMyQr({ data: { image } });
		await reload();
		return { error: null };
	}

	return (
		<div className="grid gap-3">
			{qr && (
				<img
					src={qr}
					alt="Mã QR ngân hàng của bạn"
					className="max-h-64 max-w-full justify-self-start rounded-md border bg-white"
				/>
			)}
			<div className="flex flex-wrap gap-2">
				<input
					id={inputId}
					type="file"
					// Naming the formats makes iPhones convert their photos.
					accept="image/jpeg,image/png"
					className="peer sr-only"
					disabled={pending}
					onChange={(event) => {
						const input = event.currentTarget;
						const file = input.files?.[0];
						if (file) void run(() => save(file));
						// So that choosing the same file again counts as a change.
						input.value = "";
					}}
				/>
				<Button
					asChild
					variant="outline"
					size="sm"
					className={cn(
						"cursor-pointer peer-focus-visible:border-ring peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50",
						pending && "pointer-events-none opacity-50",
					)}
				>
					<label htmlFor={inputId}>
						{pending ? "Đang lưu…" : qr ? "Đổi ảnh QR" : "Thêm ảnh QR"}
					</label>
				</Button>
				{qr && (
					<Button
						variant="ghost"
						size="sm"
						disabled={pending}
						onClick={() =>
							run(async () => {
								await deleteMyQr();
								await reload();
								return undefined;
							})
						}
					>
						Xóa ảnh
					</Button>
				)}
			</div>
			<FormError>{error}</FormError>
		</div>
	);
}
