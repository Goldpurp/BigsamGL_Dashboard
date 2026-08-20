import {
  CheckCircle2,
  CircleAlert,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo2,
  Paperclip,
  Trash2,
  UploadCloud,
} from "lucide-react";
import {
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";
import {
  formatFileSize,
  selectUploadFiles,
  summarizeFileRejections,
  type FileSelectionRules,
} from "../lib/file-selection";

interface AttachmentUploaderProps extends FileSelectionRules {
  id: string;
  label: string;
  description?: string;
  prompt?: string;
  browseLabel?: string;
  accept: string;
  acceptedLabel: string;
  files: File[];
  onFilesChange: (files: File[]) => void;
  onValidationError?: (message: string) => void;
  disabled?: boolean;
  loading?: boolean;
  preview?: ReactNode;
  existingFileLabel?: string;
  secondaryAction?: ReactNode;
  className?: string;
}

function fileKind(file: File) {
  if (file.type === "application/pdf")
    return { label: "PDF document", icon: <FileText size={18} />, className: "is-pdf" };
  if (file.type.startsWith("video/"))
    return { label: "Video", icon: <FileVideo2 size={18} />, className: "is-video" };
  if (
    file.name.toLowerCase().endsWith(".xlsx") ||
    file.name.toLowerCase().endsWith(".csv") ||
    file.name.toLowerCase().endsWith(".tsv") ||
    file.name.toLowerCase().endsWith(".txt")
  )
    return {
      label: "Data register",
      icon: <FileSpreadsheet size={18} />,
      className: "is-spreadsheet",
    };
  const imageFormat = file.type.split("/")[1]?.toUpperCase().replace("JPEG", "JPG");
  return {
    label: imageFormat ? `${imageFormat} image` : "Image",
    icon: <FileImage size={18} />,
    className: "",
  };
}

export function AttachmentUploader({
  id,
  label,
  description,
  prompt = "Drop a file here",
  browseLabel = "Browse files",
  accept,
  acceptedLabel,
  files,
  onFilesChange,
  onValidationError,
  disabled = false,
  loading = false,
  preview,
  existingFileLabel,
  secondaryAction,
  className = "",
  ...rules
}: AttachmentUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState("");
  const multiple = rules.multiple ?? false;
  const maxFiles = multiple ? (rules.maxFiles ?? files.length) : 1;
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  const totalLimit = rules.maxTotalBytes ?? rules.maxFileBytes;
  const descriptionId = `${id}-description`;
  const errorId = `${id}-error`;

  const chooseFiles = (incoming: FileList | File[]) => {
    if (disabled || loading) return;
    const result = selectUploadFiles(files, Array.from(incoming), {
      ...rules,
      multiple,
    });
    const message = summarizeFileRejections(result.rejections);
    setValidationError(message);
    onValidationError?.(message);
    if (result.files.length !== files.length || !multiple) {
      onFilesChange(result.files);
    }
  };

  const removeFile = (file: File) => {
    onFilesChange(files.filter((selected) => selected !== file));
    setValidationError("");
    onValidationError?.("");
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files.length) chooseFiles(event.dataTransfer.files);
  };

  return (
    <section
      className={`attachment-uploader${className ? ` ${className}` : ""}`}
      aria-labelledby={`${id}-label`}
    >
      <header className="attachment-uploader-head">
        <div>
          <h3 id={`${id}-label`}>{label}</h3>
          {description && <p>{description}</p>}
        </div>
        {existingFileLabel && !files.length && (
          <span className="attachment-existing-file">
            <CheckCircle2 size={13} /> {existingFileLabel}
          </span>
        )}
      </header>

      {preview && <div className="attachment-preview">{preview}</div>}

      <div
        className={`attachment-drop-zone${isDragging ? " is-dragging" : ""}${files.length ? " has-files" : ""}${disabled || loading ? " is-disabled" : ""}`}
        onDragEnter={(event) => {
          event.preventDefault();
          if (!disabled && !loading) setIsDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            setIsDragging(false);
        }}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          className="sr-only"
          id={id}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled || loading}
          aria-labelledby={`${id}-label`}
          aria-describedby={`${descriptionId}${validationError ? ` ${errorId}` : ""}`}
          onChange={(event) => {
            if (event.target.files) chooseFiles(event.target.files);
            event.target.value = "";
          }}
        />
        <div className="attachment-upload-prompt">
          <span className="attachment-upload-icon" aria-hidden="true">
            <UploadCloud size={24} />
          </span>
          <div>
            <strong>
              {loading
                ? "Reading the selected file…"
                : isDragging
                  ? "Drop to add the file"
                  : prompt}
            </strong>
            <span>
              {loading ? "Please keep this window open" : "or choose from this device"}
            </span>
          </div>
          <button
            className="button button-secondary attachment-upload-button"
            type="button"
            disabled={disabled || loading}
            onClick={() => inputRef.current?.click()}
          >
            <Paperclip size={15} />
            {loading ? "Reading…" : browseLabel}
          </button>
        </div>
        <div
          className="attachment-upload-rules"
          id={descriptionId}
          aria-label="File selection limits"
        >
          <span><CheckCircle2 size={13} /> {acceptedLabel}</span>
          <span>
            <CheckCircle2 size={13} /> Up to {formatFileSize(rules.maxFileBytes)} per file
          </span>
          {multiple && rules.maxFiles !== undefined && (
            <span>
              <CheckCircle2 size={13} /> {rules.maxFiles} files maximum
            </span>
          )}
          {rules.maxTotalBytes !== undefined && (
            <span>
              <CheckCircle2 size={13} /> {formatFileSize(rules.maxTotalBytes)} combined
            </span>
          )}
        </div>
      </div>

      <div className="attachment-upload-summary" aria-live="polite">
        <div>
          <strong>{files.length}{multiple ? ` of ${maxFiles}` : ""}</strong>
          <span>
            {existingFileLabel && !files.length ? "new " : ""}
            file{files.length === 1 ? "" : "s"} selected
          </span>
        </div>
        <div className="attachment-upload-meter" aria-hidden="true">
          <span
            style={{
              width: `${Math.min(100, totalLimit ? (totalBytes / totalLimit) * 100 : 0)}%`,
            }}
          />
        </div>
        <strong>{formatFileSize(totalBytes)} of {formatFileSize(totalLimit)}</strong>
      </div>

      {files.length > 0 && (
        <div className="attachment-file-list" aria-label="Selected files">
          {files.map((file) => {
            const kind = fileKind(file);
            return (
              <div
                className="attachment-file-row"
                key={`${file.name}-${file.size}-${file.lastModified}`}
              >
                <span
                  className={`attachment-file-icon${kind.className ? ` ${kind.className}` : ""}`}
                  aria-hidden="true"
                >
                  {kind.icon}
                </span>
                <div className="attachment-file-copy">
                  <strong title={file.name}>{file.name}</strong>
                  <span>{kind.label} · {formatFileSize(file.size)}</span>
                </div>
                <span className="attachment-file-ready">
                  <CheckCircle2 size={12} /> Ready
                </span>
                <button
                  className="row-action danger attachment-file-remove"
                  type="button"
                  onClick={() => removeFile(file)}
                  aria-label={`Remove ${file.name}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {secondaryAction && (
        <div className="attachment-secondary-action">{secondaryAction}</div>
      )}

      {validationError && (
        <div className="attachment-upload-error" id={errorId} role="alert">
          <CircleAlert size={15} />
          <p>{validationError}</p>
        </div>
      )}
    </section>
  );
}
