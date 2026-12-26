import { type ComponentProps, type ReactNode, useId } from "react";

import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";

export function Field({
	label,
	hint,
	...props
}: ComponentProps<"input"> & { label: string; hint?: string }) {
	const id = useId();
	return (
		<div className="grid gap-2">
			<Label htmlFor={id}>{label}</Label>
			<Input
				id={id}
				required
				aria-describedby={hint ? `${id}-hint` : undefined}
				className="bg-card"
				{...props}
			/>
			{hint && (
				<p id={`${id}-hint`} className="text-sm text-muted-foreground">
					{hint}
				</p>
			)}
		</div>
	);
}

export function FormError({ children }: { children: ReactNode }) {
	return (
		<p
			role="alert"
			className="text-sm font-medium text-destructive empty:hidden"
		>
			{children}
		</p>
	);
}
