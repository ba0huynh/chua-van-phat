import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// OWASP-recommended scrypt settings (32 MB per hash). They are saved with each
// hash, so they can be raised later without breaking existing passwords.
const N = 2 ** 15;
const R = 8;
const P = 3;
const KEY_LENGTH = 32;

function derive(
	password: string,
	salt: Buffer,
	n: number,
	r: number,
	p: number,
) {
	return new Promise<Buffer>((resolve, reject) => {
		scrypt(
			password.normalize("NFKC"),
			salt,
			KEY_LENGTH,
			{ N: n, r, p, maxmem: 256 * n * r },
			(error, key) => (error ? reject(error) : resolve(key)),
		);
	});
}

export async function hashPassword(password: string) {
	const salt = randomBytes(16);
	const key = await derive(password, salt, N, R, P);
	return [
		"scrypt",
		N,
		R,
		P,
		salt.toString("base64"),
		key.toString("base64"),
	].join("$");
}

export async function verifyPassword(password: string, stored: string) {
	const [, n, r, p, salt, key] = stored.split("$");
	const expected = Buffer.from(key, "base64");
	const actual = await derive(
		password,
		Buffer.from(salt, "base64"),
		Number(n),
		Number(r),
		Number(p),
	);
	return timingSafeEqual(actual, expected);
}

let dummyHash: Promise<string> | undefined;

/** Takes as long as a real check, so login timing does not reveal which emails exist. */
export async function verifyNothing(password: string) {
	dummyHash ??= hashPassword(randomBytes(16).toString("hex"));
	await verifyPassword(password, await dummyHash);
}
