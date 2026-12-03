export interface MchatUser {
  id?: string | number;
  email: string;
  username?: string;
  display_name?: string;
  created_at?: string;
}

export interface MchatMessage {
  id: string | number;
  sender_email: string;
  recipient_email: string;
  cover_message: string;
  secret_payload: string;
  created_at?: string;
}

export interface MchatContact {
  email: string;
  lastCoverMessage: string;
  lastTimestamp: string;
  lastCreatedAtMs: number;
}
