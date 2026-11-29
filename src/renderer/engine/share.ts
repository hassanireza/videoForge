export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function canShareFile(blob: Blob, name: string): boolean {
  try {
    const f = new File([blob], name, { type: blob.type });
    return typeof navigator.canShare === "function" && navigator.canShare({ files: [f] });
  } catch {
    return false;
  }
}

/** Opens the native share sheet (Save to Photos / Files, AirDrop, apps…). */
export async function shareFile(blob: Blob, name: string): Promise<boolean> {
  const f = new File([blob], name, { type: blob.type });
  try {
    await navigator.share({ files: [f], title: name });
    return true;
  } catch (e) {
    if ((e as DOMException)?.name === "AbortError") return true;
    return false;
  }
}
