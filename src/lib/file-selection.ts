export interface UploadFileLike {
  name: string;
  size: number;
  type: string;
  lastModified?: number;
}

export interface FileSelectionRules {
  multiple?: boolean;
  maxFiles?: number;
  maxFileBytes: number;
  maxTotalBytes?: number;
  acceptedMimeTypes?: readonly string[];
  acceptedExtensions?: readonly string[];
}

export interface FileSelectionResult<TFile extends UploadFileLike> {
  files: TFile[];
  rejections: string[];
}

function normalizedExtension(fileName: string) {
  const index = fileName.lastIndexOf(".");
  return index >= 0 ? fileName.slice(index).toLowerCase() : "";
}

function matchesMimeType(fileType: string, acceptedType: string) {
  const normalizedFileType = fileType.toLowerCase();
  const normalizedAcceptedType = acceptedType.toLowerCase();
  if (normalizedAcceptedType.endsWith("/*")) {
    return normalizedFileType.startsWith(normalizedAcceptedType.slice(0, -1));
  }
  return normalizedFileType === normalizedAcceptedType;
}

export function formatFileSize(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1_000_000)
    return `${Math.max(1, Math.round(bytes / 1_000))} KB`;
  return `${(bytes / 1_000_000).toFixed(bytes >= 10_000_000 ? 1 : 2)} MB`;
}

export function isAcceptedUploadFile(
  file: UploadFileLike,
  rules: FileSelectionRules,
) {
  const mimeRules = rules.acceptedMimeTypes ?? [];
  const extensionRules = (rules.acceptedExtensions ?? []).map((extension) =>
    extension.startsWith(".")
      ? extension.toLowerCase()
      : `.${extension.toLowerCase()}`,
  );
  if (!mimeRules.length && !extensionRules.length) return true;

  return (
    mimeRules.some((acceptedType) => matchesMimeType(file.type, acceptedType)) ||
    extensionRules.includes(normalizedExtension(file.name))
  );
}

export function filesMeetUploadRules(
  files: readonly UploadFileLike[],
  rules: FileSelectionRules,
) {
  const maxFiles = rules.multiple ? (rules.maxFiles ?? Number.POSITIVE_INFINITY) : 1;
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  const normalizedNames = files.map((file) => file.name.trim().toLowerCase());

  return (
    files.length <= maxFiles &&
    normalizedNames.length === new Set(normalizedNames).size &&
    files.every(
      (file) =>
        file.size > 0 &&
        file.size <= rules.maxFileBytes &&
        isAcceptedUploadFile(file, rules),
    ) &&
    (rules.maxTotalBytes === undefined || totalBytes <= rules.maxTotalBytes)
  );
}

export function selectUploadFiles<TFile extends UploadFileLike>(
  currentFiles: readonly TFile[],
  incomingFiles: readonly TFile[],
  rules: FileSelectionRules,
): FileSelectionResult<TFile> {
  const multiple = rules.multiple ?? false;
  const maxFiles = multiple ? (rules.maxFiles ?? Number.POSITIVE_INFINITY) : 1;
  const nextFiles = multiple ? [...currentFiles] : [];
  const rejections: string[] = [];

  for (const file of incomingFiles) {
    if (!isAcceptedUploadFile(file, rules)) {
      rejections.push(`${file.name} is not a supported file type.`);
      continue;
    }
    if (file.size <= 0) {
      rejections.push(`${file.name} is empty and cannot be selected.`);
      continue;
    }
    if (file.size > rules.maxFileBytes) {
      rejections.push(
        `${file.name} is larger than the ${formatFileSize(rules.maxFileBytes)} file limit.`,
      );
      continue;
    }
    if (
      nextFiles.some(
        (selected) =>
          selected.name.trim().toLowerCase() === file.name.trim().toLowerCase(),
      )
    ) {
      rejections.push(`${file.name} is already selected.`);
      continue;
    }
    if (nextFiles.length >= maxFiles) {
      rejections.push(
        multiple
          ? `Only ${maxFiles} file${maxFiles === 1 ? "" : "s"} can be selected.`
          : "Only one file can be selected.",
      );
      continue;
    }

    const nextTotal =
      nextFiles.reduce((sum, selected) => sum + selected.size, 0) + file.size;
    if (
      rules.maxTotalBytes !== undefined &&
      nextTotal > rules.maxTotalBytes
    ) {
      rejections.push(
        `${file.name} would take the combined size over ${formatFileSize(rules.maxTotalBytes)}.`,
      );
      continue;
    }

    nextFiles.push(file);
  }

  return {
    files:
      !multiple && !nextFiles.length && rejections.length
        ? [...currentFiles]
        : nextFiles,
    rejections,
  };
}

export function summarizeFileRejections(rejections: readonly string[]) {
  if (!rejections.length) return "";
  const remaining = rejections.length - 1;
  return remaining
    ? `${rejections[0]} ${remaining} more file${remaining === 1 ? " was" : "s were"} not added.`
    : rejections[0];
}
