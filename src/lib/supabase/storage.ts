import { validateAndInspectMediaUpload } from "@/lib/security/upload";
import { createSupabaseAdminClient } from "./admin";
import { isDemoModeAllowed, SAREE_MEDIA_BUCKET } from "./config";

export interface MediaUploadResult {
  url: string;
  path: string;
  storageMode: "supabase" | "demo";
}

export class MediaUploadError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "MediaUploadError";
    this.status = status;
  }
}

export async function uploadSareeMedia(
  file: File,
  folder: string = "drapes"
): Promise<MediaUploadResult> {
  const validation = await validateAndInspectMediaUpload(file, folder);
  if (!validation.ok) {
    throw new MediaUploadError(validation.error, validation.status);
  }

  // Strictly construct objectPath from validated folder and UUID+extension filename (zero traversal)
  const objectPath = `${validation.folder}/${validation.safeFilename}`;
  const admin = createSupabaseAdminClient();

  if (!admin) {
    if (!isDemoModeAllowed()) {
      throw new MediaUploadError("Media storage is not configured.", 500);
    }

    if (/svg|html|xml|javascript/i.test(validation.mimeType)) {
      throw new MediaUploadError("Unsafe media MIME type rejected.", 415);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    return {
      url: `data:${validation.mimeType};base64,${buffer.toString("base64")}`,
      path: objectPath,
      storageMode: "demo",
    };
  }

  const arrayBuffer = await file.arrayBuffer();
  const { error } = await admin.storage
    .from(SAREE_MEDIA_BUCKET)
    .upload(objectPath, arrayBuffer, {
      contentType: validation.mimeType,
      upsert: false,
    });

  if (error) {
    throw new MediaUploadError(`Storage upload failed: ${error.message}`, 500);
  }

  const {
    data: { publicUrl },
  } = admin.storage.from(SAREE_MEDIA_BUCKET).getPublicUrl(objectPath);

  return {
    url: publicUrl,
    path: objectPath,
    storageMode: "supabase",
  };
}
