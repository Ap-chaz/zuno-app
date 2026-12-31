const MAX_SIDE = 1800;
/** Three of these fit well inside the 8 MB the server accepts in one go. */
const MAX_BYTES = 2.3 * 1024 * 1024;

/**
 * Phone photos are often 5 to 10 MB. This makes one small enough to send while an ID stays easy
 * to read, and turns it into a JPG. Throws a message for the person when the photo can't be used.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.88, 0.75, 0.6]) {
      const blob = await new Promise<Blob | null>((done) =>
        canvas.toBlob(done, "image/jpeg", quality),
      );
      if (blob && blob.size <= MAX_BYTES) {
        return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
      }
    }
    throw new Error("too big");
  } catch {
    // This browser can't open the photo (some iPhone formats). Send it as it is when it's small.
    if (/^image\/(jpeg|png|webp|heic)$/.test(file.type) && file.size <= MAX_BYTES) return file;
    throw new Error("We couldn't open that photo. Choose a JPG or PNG photo.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
