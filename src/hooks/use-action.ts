import { useState } from "react";

/** Runs a server call while tracking its pending state and error message. */
export function useAction() {
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function run(
		action: () => Promise<{ error: string | null } | undefined>,
	) {
		setPending(true);
		setError(null);
		let message: string | null;
		try {
			message = (await action())?.error ?? null;
		} catch (cause) {
			console.error(cause);
			message = "Không thực hiện được. Hãy tải lại trang rồi thử lại.";
		}
		setPending(false);
		setError(message);
		return message === null;
	}

	return { pending, error, run };
}
