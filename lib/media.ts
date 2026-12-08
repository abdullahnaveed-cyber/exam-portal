// Server-only. Pictures from Site settings live in their own Firestore documents (media/<key>)
// and are served from /media/<key>, so they never count toward the settings document's 1 MiB limit
// and are not pasted into the HTML of every page.
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./firebase-admin";

export const IMAGE_KEYS = [
  "heroImage", "storyImage", "logoImage", "footerLogoImage", "faviconImage",
  "step1Image", "step2Image", "step3Image",
] as const;
export type ImageKey = (typeof IMAGE_KEYS)[number];
export const isImageKey = (k: string): k is ImageKey => (IMAGE_KEYS as readonly string[]).includes(k);

const DATA_URL = /^data:image\/(jpeg|png|webp);base64,/;
const MEDIA_URL = new RegExp(`^/media/(${IMAGE_KEYS.join("|")})\\?v=\\d+$`);

// Takes what the form sent and returns what to store in the settings document:
// "" (removed), the unchanged /media URL, or a new /media URL after saving a new picture.
// A picture still stored as base64 from an older save is moved over the first time it is saved.
export async function persistImage(key: ImageKey, value: string): Promise<string> {
  const ref = adminDb().collection("media").doc(key);
  if (!value) {
    await ref.delete().catch(() => undefined);
    return "";
  }
  if (MEDIA_URL.test(value)) return value;
  if (!DATA_URL.test(value)) throw new Error("Not a supported image.");
  const version=String(Date.now());
  await ref.set({ data: value, version, updatedAt: FieldValue.serverTimestamp() });
  return `/media/${key}?v=${version}`;
}
