const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 10000;
const PUBLIC_UPLOAD_DIR = path.resolve(__dirname, "../../public/uploads/avatars");
const WEB_UPLOAD_PREFIX = "/uploads/avatars";
const CONTENT_TYPE_TO_EXTENSION = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp"
};

function normalizeImageUrl(value) {
  const trimmed = String(value || "").trim();

  if (!trimmed) {
    throw new Error("Paste an image URL first.");
  }

  let parsed;

  try {
    parsed = new URL(trimmed);
  } catch (_error) {
    throw new Error("Enter a valid http or https image URL.");
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Only http and https avatar URLs are allowed.");
  }

  return parsed;
}

function extensionFromContentType(contentType, sourceUrl) {
  const normalizedType = String(contentType || "").split(";")[0].trim().toLowerCase();

  if (CONTENT_TYPE_TO_EXTENSION[normalizedType]) {
    return CONTENT_TYPE_TO_EXTENSION[normalizedType];
  }

  const pathname = new URL(sourceUrl).pathname.toLowerCase();

  if (pathname.endsWith(".png")) {
    return "png";
  }

  if (pathname.endsWith(".jpg") || pathname.endsWith(".jpeg")) {
    return "jpg";
  }

  if (pathname.endsWith(".webp")) {
    return "webp";
  }

  return null;
}

function sniffImageExtension(bytes) {
  if (!bytes || bytes.length < 12) {
    return null;
  }

  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "png";
  }

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpg";
  }

  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp";
  }

  return null;
}

function absoluteUploadPath(webPath) {
  if (!webPath || !webPath.startsWith(`${WEB_UPLOAD_PREFIX}/`)) {
    return null;
  }

  const filename = path.basename(webPath);
  return path.join(PUBLIC_UPLOAD_DIR, filename);
}

async function removeStoredAvatar(webPath) {
  const target = absoluteUploadPath(webPath);

  if (!target) {
    return;
  }

  try {
    await fs.unlink(target);
  } catch (_error) {
    // Ignore cleanup failures for replaced avatars.
  }
}

async function downloadAvatarFromUrl(userId, imageUrl) {
  const normalizedUrl = normalizeImageUrl(imageUrl);

  let response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);

  try {
    response = await fetch(normalizedUrl, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        Accept: "image/png,image/jpeg,image/webp,image/*;q=0.9,*/*;q=0.1"
      }
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("The avatar download timed out.");
    }

    throw new Error("The avatar image could not be downloaded.");
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new Error("The avatar image URL returned an error.");
  }

  const contentType = response.headers.get("content-type") || "";

  if (!contentType.toLowerCase().startsWith("image/")) {
    throw new Error("That URL did not return an image.");
  }

  const contentLength = Number(response.headers.get("content-length") || 0);

  if (contentLength > MAX_AVATAR_BYTES) {
    throw new Error("That image is too large. Keep avatar files under 5 MB.");
  }

  const extension = extensionFromContentType(contentType, normalizedUrl.href);

  if (!extension) {
    throw new Error("Only png, jpg, jpeg, and webp avatars are supported.");
  }

  let bytes;

  try {
    bytes = Buffer.from(await response.arrayBuffer());
  } catch (_error) {
    throw new Error("The avatar image could not be read.");
  }

  if (!bytes.length) {
    throw new Error("The avatar image was empty.");
  }

  if (bytes.length > MAX_AVATAR_BYTES) {
    throw new Error("That image is too large. Keep avatar files under 5 MB.");
  }

  const detectedExtension = sniffImageExtension(bytes);

  if (!detectedExtension) {
    throw new Error("That URL did not return a supported image file.");
  }

  const finalExtension = detectedExtension || extension;

  await fs.mkdir(PUBLIC_UPLOAD_DIR, { recursive: true });

  const safeUserId = Number.isInteger(Number(userId)) ? Number(userId) : "user";
  const fileName = `user-${safeUserId}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${finalExtension}`;
  const filePath = path.join(PUBLIC_UPLOAD_DIR, fileName);
  await fs.writeFile(filePath, bytes);

  return {
    avatarMode: "custom",
    avatarUploadPath: `${WEB_UPLOAD_PREFIX}/${fileName}`,
    avatarUploadOriginalUrl: normalizedUrl.href
  };
}

module.exports = {
  downloadAvatarFromUrl,
  removeStoredAvatar
};
