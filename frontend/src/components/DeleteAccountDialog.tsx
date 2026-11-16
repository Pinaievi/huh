import { TypedConfirmDialog } from "./TypedConfirmDialog";

interface DeleteAccountDialogProps {
  email: string;
  onConfirm(): Promise<string | null>;
  onClose(): void;
}

export function DeleteAccountDialog({ email, onConfirm, onClose }: DeleteAccountDialogProps) {
  return (
    <TypedConfirmDialog
      title="Delete your account?"
      description="This cannot be undone. Boards where you are the only member are deleted with all their tasks. On boards with other people, ownership passes to another member and your tasks stay."
      expected={email}
      confirmLabel="Delete account"
      busyLabel="Deleting…"
      onConfirm={onConfirm}
      onClose={onClose}
    />
  );
}
