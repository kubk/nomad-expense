import { PlusIcon } from "lucide-react";
import { LoadingSwap } from "@/components/ui/loading-swap";
import { useRef } from "react";
import { t } from "@/translations/translation-store";
import { UploadStatementStore } from "./upload-statement-store";

export function UploadStatementButton({
  store,
  accountId,
}: {
  store: UploadStatementStore;
  accountId: string;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isUploading = store.uploadMutation.isPending;

  const handleFileSelect = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    await store.upload(file, accountId);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        onChange={handleFileSelect}
        className="hidden"
      />
      <button
        className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border bg-background px-3 text-sm font-medium shadow-xs transition-transform active:scale-95 disabled:opacity-50"
        onClick={handleClick}
        disabled={isUploading}
        type="button"
      >
        <LoadingSwap isLoading={isUploading}>
          <span className="inline-flex items-center gap-1.5">
            <PlusIcon className="size-4" />
            <span>{t("uploadStatement")}</span>
          </span>
        </LoadingSwap>
      </button>
    </>
  );
}
