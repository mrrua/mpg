export function backup(kind: "daily" | "before", file?: string, now?: Date): string;
export function purge(file?: string, now?: number): void;
export function daily(file?: string, now?: Date): string | null;
