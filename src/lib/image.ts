const MAX_SIDE = 1600;
/** What the server accepts, in base64 characters. */
const MAX_LENGTH = 700_000;

/**
 * Shrinks a photo or screenshot to a small JPEG, in base64. Redrawing it also
 * drops anything hidden in the file, such as where the photo was taken.
 */
export async function toSmallJpeg(file: File): Promise<string> {
	const bitmap = await createImageBitmap(file);
	const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(bitmap.width * scale);
	canvas.height = Math.round(bitmap.height * scale);
	const context = canvas.getContext("2d");
	if (!context) throw new Error("This browser cannot draw images.");
	// JPEG has no transparency; without this it would turn black.
	context.fillStyle = "#fff";
	context.fillRect(0, 0, canvas.width, canvas.height);
	context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();

	for (const quality of [0.9, 0.75, 0.6]) {
		const image = canvas.toDataURL("image/jpeg", quality).split(",")[1];
		if (image.length <= MAX_LENGTH) return image;
	}
	throw new Error("The image is too large.");
}
