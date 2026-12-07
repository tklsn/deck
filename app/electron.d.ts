interface Window {
  electronAPI?: {
    encryptString(plaintext: string): Promise<string>;
    decryptString(ciphertext: string): Promise<string>;
  };
  electronMeta?: { platform: string };
  electronWindow?: {
    minimize(): void;
    toggleMaximize(): void;
    close(): void;
    isMaximized(): Promise<boolean>;
    onMaximized(listener: (value: boolean) => void): () => void;
  };
}
