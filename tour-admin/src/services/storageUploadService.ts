import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { getFirebaseStorage } from "./firebase";
import { ServiceError } from "./serviceErrors";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

export async function uploadAdminFile(path: string, file: File): Promise<string> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ServiceError("El archivo supera el límite máximo permitido de 10 MB.");
  }
  if (file.type && !ALLOWED_MIME_TYPES.has(file.type)) {
    throw new ServiceError("Tipo de archivo no permitido. Usá JPG, PNG, WebP o PDF.");
  }
  const storageRef = ref(getFirebaseStorage(), path);
  await uploadBytes(storageRef, file, { contentType: file.type || undefined });
  return getDownloadURL(storageRef);
}
