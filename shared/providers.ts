import type { Point } from "./land";
import type { Shape } from "./planning";

/** Contracts for remote services which require a configured operator. */
export interface Digitizer {
  analyze(
    input: {
      objectKey: string;
      reference: [Point, Point];
      distanceInFeet: number;
      page: number;
    },
    signal: AbortSignal,
  ): Promise<{
    boundary: Point[];
    candidates: { shape: Shape; confidence: number; sourceLabel?: string }[];
    modelVersion: string;
  }>;
}
export interface EvidenceStore {
  start(
    owner: string,
    mime: string,
    length: number,
  ): Promise<{ uploadId: string; chunkBytes: number }>;
  write(
    uploadId: string,
    offset: number,
    chunk: Uint8Array,
  ): Promise<{ offset: number }>;
  scan(uploadId: string): Promise<"pending" | "clean" | "rejected">;
  read(
    key: string,
    actor: string,
    grantId: string,
    expiresInSeconds: number,
  ): Promise<URL>;
}
export interface VerificationReview {
  request(
    actor: string,
    reason: string,
    kind: "identity" | "ownership" | "use" | "location",
    evidenceKeys: string[],
  ): Promise<string>;
  decide(
    caseId: string,
    reviewer: string,
    decision: "verified" | "rejected",
    reason: string,
  ): Promise<void>;
}
export interface DeviceSession {
  exchange(
    challenge: string,
    assertion: string,
  ): Promise<{ accessExpires: number }>;
  rotate(): Promise<void>;
  revoke(): Promise<void>;
}
export interface PartnerPolicy {
  allowed(
    project: string,
    actor: string,
    operation: "read" | "edit" | "book" | "approve" | "finance" | "export",
  ): Promise<boolean>;
}
