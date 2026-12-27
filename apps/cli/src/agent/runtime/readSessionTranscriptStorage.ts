export function readSessionTranscriptStorage(): 'direct' | 'persisted' {
    return process.env.HALOHIVE_TRANSCRIPT_STORAGE?.trim().toLowerCase() === 'direct' ? 'direct' : 'persisted';
}
