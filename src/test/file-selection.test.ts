import { describe, expect, it } from "vitest";
import {
  filesMeetUploadRules,
  selectUploadFiles,
  type FileSelectionRules,
  type UploadFileLike,
} from "../lib/file-selection";

const imageRules: FileSelectionRules = {
  multiple: true,
  maxFiles: 2,
  maxFileBytes: 20_000_000,
  maxTotalBytes: 25_000_000,
  acceptedMimeTypes: ["image/png", "application/pdf"],
};

function file(
  name: string,
  type: string,
  size: number,
): UploadFileLike {
  return { name, type, size };
}

describe("shared file selection", () => {
  it("accepts supported files within the configured limits", () => {
    const result = selectUploadFiles(
      [],
      [file("photo.png", "image/png", 2_000_000)],
      imageRules,
    );
    expect(result.files).toHaveLength(1);
    expect(result.rejections).toEqual([]);
    expect(filesMeetUploadRules(result.files, imageRules)).toBe(true);
  });

  it("rejects unsupported, empty and oversized files", () => {
    const result = selectUploadFiles(
      [],
      [
        file("script.exe", "application/octet-stream", 100),
        file("empty.pdf", "application/pdf", 0),
        file("large.png", "image/png", 20_000_001),
      ],
      imageRules,
    );
    expect(result.files).toEqual([]);
    expect(result.rejections).toHaveLength(3);
  });

  it("enforces duplicate names, file count and combined size", () => {
    const current = [file("Proof.PNG", "image/png", 10_000_000)];
    const duplicate = selectUploadFiles(
      current,
      [file("proof.png", "image/png", 2_000_000)],
      imageRules,
    );
    expect(duplicate.rejections[0]).toContain("already selected");

    const combined = selectUploadFiles(
      current,
      [file("invoice.pdf", "application/pdf", 16_000_000)],
      imageRules,
    );
    expect(combined.rejections[0]).toContain("combined size");

    const full = selectUploadFiles(
      [
        file("one.png", "image/png", 1_000),
        file("two.pdf", "application/pdf", 1_000),
      ],
      [file("three.png", "image/png", 1_000)],
      imageRules,
    );
    expect(full.rejections[0]).toContain("Only 2 files");
  });

  it("replaces the current file in single-file mode", () => {
    const singleRules: FileSelectionRules = {
      maxFileBytes: 5_000_000,
      acceptedMimeTypes: ["image/*"],
    };
    const result = selectUploadFiles(
      [file("old.jpg", "image/jpeg", 1_000)],
      [file("new.webp", "image/webp", 2_000)],
      singleRules,
    );
    expect(result.files.map((selected) => selected.name)).toEqual(["new.webp"]);
  });

  it("keeps a valid current file when an invalid replacement is rejected", () => {
    const singleRules: FileSelectionRules = {
      maxFileBytes: 5_000_000,
      acceptedMimeTypes: ["image/*"],
    };
    const current = [file("current.jpg", "image/jpeg", 1_000)];
    const result = selectUploadFiles(
      current,
      [file("malware.exe", "application/octet-stream", 2_000)],
      singleRules,
    );
    expect(result.files).toEqual(current);
    expect(result.rejections).toHaveLength(1);
  });

  it("accepts spreadsheet files by extension when the browser supplies no MIME type", () => {
    const spreadsheetRules: FileSelectionRules = {
      maxFileBytes: 20_000_000,
      acceptedExtensions: [".xlsx", ".csv", ".tsv", ".txt"],
    };
    for (const name of ["register.xlsx", "clients.csv", "rows.tsv", "notes.txt"]) {
      expect(
        selectUploadFiles([], [file(name, "", 1_000)], spreadsheetRules).files,
      ).toHaveLength(1);
    }
  });
});
