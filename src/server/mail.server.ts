import nodemailer from "nodemailer";

import { env } from "#/env";
import { APP_NAME } from "#/lib/app";

interface Mail {
	to: string;
	subject: string;
	text: string;
	html: string;
}

function createTransport() {
	const { SMTP_HOST, SMTP_USERNAME, SMTP_PASSWORD, MAIL_FROM_ADDRESS } = env;
	if (!SMTP_HOST || !MAIL_FROM_ADDRESS) {
		throw new Error(
			"Set SMTP_HOST and MAIL_FROM_ADDRESS, or set MAIL_DRIVER=log.",
		);
	}
	// Port 465 is encrypted from the start; other ports upgrade with STARTTLS.
	const implicitTls = env.SMTP_TLS && env.SMTP_PORT === 465;
	return nodemailer.createTransport(
		{
			host: SMTP_HOST,
			port: env.SMTP_PORT,
			secure: implicitTls,
			requireTLS: env.SMTP_TLS && !implicitTls,
			auth: SMTP_USERNAME
				? { user: SMTP_USERNAME, pass: SMTP_PASSWORD }
				: undefined,
		},
		{
			from: {
				name: env.MAIL_FROM_NAME ?? APP_NAME,
				address: MAIL_FROM_ADDRESS,
			},
		},
	);
}

let transport: ReturnType<typeof createTransport> | undefined;

async function sendMail(mail: Mail) {
	if (env.MAIL_DRIVER === "log") {
		console.info(`[mail] To: ${mail.to}\n${mail.subject}\n\n${mail.text}`);
		return;
	}
	transport ??= createTransport();
	await transport.sendMail(mail);
}

const escapeHtml = (value: string) =>
	value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export function sendResetPasswordMail(
	to: { name: string; email: string },
	url: string,
) {
	const intro = `Có yêu cầu đặt lại mật khẩu cho tài khoản ${APP_NAME} của bạn.`;
	const outro =
		"Liên kết có hiệu lực trong 1 giờ. Nếu bạn không yêu cầu, hãy bỏ qua email này; mật khẩu của bạn không thay đổi.";
	const name = escapeHtml(to.name);
	const href = escapeHtml(url);

	return sendMail({
		to: to.email,
		subject: `Đặt lại mật khẩu ${APP_NAME}`,
		text: `Chào ${to.name},\n\n${intro}\n\nMở liên kết sau để đặt mật khẩu mới:\n${url}\n\n${outro}`,
		html: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6;color:#1c2833;max-width:480px">
<p>Chào ${name},</p>
<p>${intro}</p>
<p><a href="${href}" style="display:inline-block;padding:10px 20px;background:#2f4459;color:#ffffff;text-decoration:none;border-radius:4px">Đặt mật khẩu mới</a></p>
<p style="font-size:14px;color:#56687a">Nếu nút không hoạt động, mở liên kết này:<br><a href="${href}" style="color:#2f4459;word-break:break-all">${href}</a></p>
<p style="font-size:14px;color:#56687a">${outro}</p>
</div>`,
	});
}
