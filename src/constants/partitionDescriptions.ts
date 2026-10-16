/**
 * Interface string parameters for MCHAT partition routing architecture.
 * Exact strings as specified by engineering guidelines.
 */
export const INTERFACE_PARTITION_STRINGS = {
  duress_partition_text:
    "Decoy PIN: Bypasses the active messaging system entirely and spins up a functional decoy log of automated AI conversations built from your prompts.",
  standard_partition_text:
    "Standard PIN: Opens standard chats that function like normal messaging apps without hiding text or masking content from over-the-shoulder visibility.",
  secure_enclave_text:
    "Secure PIN: Grants exclusive access to the real-time encrypted messaging interface with active steganographic protection and ephemeral micro-gesture controls.",
};

export const duress_partition_text = INTERFACE_PARTITION_STRINGS.duress_partition_text;
export const standard_partition_text = INTERFACE_PARTITION_STRINGS.standard_partition_text;
export const secure_enclave_text = INTERFACE_PARTITION_STRINGS.secure_enclave_text;
