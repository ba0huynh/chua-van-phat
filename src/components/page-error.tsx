import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";

import { Button } from "#/components/ui/button";

export function PageError() {
	const router = useRouter();
	const { reset } = useQueryErrorResetBoundary();
	return (
		<div className="mx-auto max-w-md px-4 py-16">
			<h1 className="text-2xl font-semibold">Không tải được trang</h1>
			<p className="mt-2">Hãy kiểm tra kết nối mạng rồi thử lại.</p>
			<Button
				className="mt-6"
				onClick={() => {
					reset();
					void router.invalidate();
				}}
			>
				Thử lại
			</Button>
		</div>
	);
}
