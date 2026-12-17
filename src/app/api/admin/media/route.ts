import { NextRequest, NextResponse } from "next/server";
import {
  ALLOWED_MEDIA_FOLDERS,
  type AllowedMediaFolder,
} from "@/lib/security/upload";
import { requireRole } from "@/lib/supabase/auth";
import { MediaUploadError, uploadSareeMedia } from "@/lib/supabase/storage";

export async function POST(request: NextRequest) {
  try {
    await requireRole(["admin", "merchandiser"]);

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "Invalid multipart form data." },
        { status: 400 }
      );
    }

    const fileEntry = formData.get("file");
    const folderRaw = formData.get("folder");

    if (!(fileEntry instanceof File) || fileEntry.size === 0) {
      return NextResponse.json(
        { error: "A non-empty media file is required." },
        { status: 400 }
      );
    }

    if (typeof folderRaw !== "string" || !folderRaw.trim()) {
      return NextResponse.json(
        {
          error:
            "Media folder is required. Allowed folders: drapes, macros, videos.",
        },
        { status: 400 }
      );
    }

    const folder = folderRaw.trim().toLowerCase();
    if (!ALLOWED_MEDIA_FOLDERS.includes(folder as AllowedMediaFolder)) {
      return NextResponse.json(
        {
          error: `Invalid media folder "${folder}". Allowed folders: drapes, macros, videos.`,
        },
        { status: 400 }
      );
    }

    const result = await uploadSareeMedia(fileEntry, folder);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_STAFF_ACCESS") {
      return NextResponse.json(
        { error: "Unauthorized staff access." },
        { status: 401 }
      );
    }
    if (err instanceof Error && err.message === "FORBIDDEN_ROLE") {
      return NextResponse.json(
        { error: "Forbidden: insufficient role permissions." },
        { status: 403 }
      );
    }
    if (err instanceof MediaUploadError) {
      if (err.status >= 500) {
        console.error("[admin/media] Upload error:", err);
        return NextResponse.json(
          { error: "Failed to upload media file." },
          { status: 500 }
        );
      }
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[admin/media] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to upload media file." },
      { status: 500 }
    );
  }
}
