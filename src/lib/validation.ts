import { z } from "zod";

import { PASSWORD_MAX, PASSWORD_MIN } from "./password-rules";

export const emailSchema = z
	.string()
	.trim()
	.toLowerCase()
	.pipe(z.email("Email không hợp lệ."));

export const newPasswordSchema = z
	.string()
	.min(PASSWORD_MIN, `Mật khẩu phải có ít nhất ${PASSWORD_MIN} ký tự.`)
	.max(PASSWORD_MAX, "Mật khẩu quá dài.");

export const nameSchema = z
	.string()
	.trim()
	.min(1, "Hãy nhập tên.")
	.max(80, "Tên quá dài.");
