import { type DragEvent, type ReactNode } from "react";
import { UploadIcon } from "lucide-react";
import { isMobile } from "@/shared/platform/platforms";
import { t } from "@/translations/translation-store";
import { UploadStatementStore } from "./upload-statement-store";

export function StatementDropZone({
  store,
  accountId,
  children,
}: {
  store: UploadStatementStore;
  accountId: string | null;
  children: ReactNode;
}) {
  const acceptsDrop = (event: DragEvent) =>
    accountId !== null &&
    !isMobile() &&
    !store.uploadMutation.isPending &&
    event.dataTransfer.types.includes("Files");

  return (
    <div
      className="relative h-full"
      onDragEnter={(event) => {
        if (!acceptsDrop(event)) return;
        event.preventDefault();
        store.dragEnter();
      }}
      onDragOver={(event) => {
        if (!acceptsDrop(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={(event) => {
        if (!acceptsDrop(event)) return;
        store.dragLeave();
      }}
      onDrop={(event) => {
        if (!acceptsDrop(event) || !accountId) return;
        event.preventDefault();
        store.dragEnd();
        const file = event.dataTransfer.files[0];
        if (file) {
          store.upload(file, accountId);
        }
      }}
    >
      {children}

      {store.isDraggingFile ? (
        <div className="pointer-events-none absolute inset-0 z-50 flex bg-muted/90 p-3 backdrop-blur-sm">
          <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-primary text-center">
            <UploadIcon className="size-8 text-primary" />
            <span className="text-lg font-medium">
              {t("uploadStatementDropHint")}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
