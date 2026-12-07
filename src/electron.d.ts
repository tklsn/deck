interface Window {
  electronAPI: {
    encryptString(plaintext: string): Promise<string>;
    decryptString(ciphertext: string): Promise<string>;
  };
}
