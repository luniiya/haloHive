import type { Server, Socket } from 'socket.io';
import type { ClientConnection } from '@/app/events/eventPayloadTypes';
import { db } from '@/storage/db';
import { oppositeVoiceRole, parseVoiceAction, parseVoicePcm, parseVoiceRole, parseVoiceSession, voiceRoom, type VoiceRole } from './voiceRelayModel';

type Ack = (result: { ok: boolean }) => void;
export function registerVoiceRelayHandler(io: Server, socket: Socket, userId: string, connection: ClientConnection): void {
    const memberships = new Map<string, VoiceRole>();
    const owns = async (sessionId: string) => {
        if (connection.connectionType === 'session-scoped' && connection.sessionId !== sessionId) return false;
        return !!await db.session.findFirst({ where: { id: sessionId, accountId: userId }, select: { id: true } });
    };
    const status = async (sessionId: string) => {
        const [agents, clients] = await Promise.all([
            io.in(voiceRoom(sessionId, 'agent')).fetchSockets(),
            io.in(voiceRoom(sessionId, 'client')).fetchSockets(),
        ]);
        const payload = { sessionId, agentReady: agents.length > 0, clientConnected: clients.length > 0 };
        io.to(voiceRoom(sessionId, 'agent')).to(voiceRoom(sessionId, 'client')).emit('voice-relay:status', payload);
        if (!clients.length) io.to(voiceRoom(sessionId, 'agent')).emit('voice-relay:control', { sessionId, action: 'stop' });
    };
    socket.on('voice-relay:join', (raw: unknown, ack?: Ack) => { void (async () => {
        const sessionId = parseVoiceSession(raw), role = parseVoiceRole(raw);
        if (!sessionId || !role || (role === 'agent' ? connection.connectionType !== 'session-scoped' : connection.connectionType !== 'user-scoped') || !await owns(sessionId) || !socket.connected) { ack?.({ ok: false }); return; }
        const oldRole = memberships.get(sessionId);
        if (oldRole && oldRole !== role) await socket.leave(voiceRoom(sessionId, oldRole));
        memberships.set(sessionId, role); await socket.join(voiceRoom(sessionId, role));
        ack?.({ ok: true }); await status(sessionId);
    })().catch(() => ack?.({ ok: false })); });
    socket.on('voice-relay:leave', (raw: unknown, ack?: Ack) => { void (async () => {
        const sessionId = parseVoiceSession(raw);
        const role = sessionId ? memberships.get(sessionId) : undefined;
        if (!sessionId || !role || !await owns(sessionId)) { ack?.({ ok: false }); return; }
        memberships.delete(sessionId); await socket.leave(voiceRoom(sessionId, role)); ack?.({ ok: true }); await status(sessionId);
    })().catch(() => ack?.({ ok: false })); });
    socket.on('voice-relay:audio', (raw: unknown) => {
        const sessionId = parseVoiceSession(raw);
        const role = sessionId ? memberships.get(sessionId) : undefined;
        const pcm = parseVoicePcm(raw && typeof raw === 'object' ? (raw as { pcm?: unknown }).pcm : null);
        if (!sessionId || !role || !pcm) return;
        socket.to(voiceRoom(sessionId, oppositeVoiceRole(role))).emit('voice-relay:audio', { sessionId, pcm });
    });
    socket.on('voice-relay:control', (raw: unknown, ack?: Ack) => {
        const sessionId = parseVoiceSession(raw), action = parseVoiceAction(raw);
        if (action === 'clear') {
            if (!sessionId || memberships.get(sessionId) !== 'agent' || !socket.connected) { ack?.({ ok: false }); return; }
            socket.to(voiceRoom(sessionId, 'client')).emit('voice-relay:control', { sessionId, action });
            ack?.({ ok: true }); return;
        }
        void (async () => {
        const sessionId = parseVoiceSession(raw), action = parseVoiceAction(raw);
        if (!sessionId || !action || memberships.get(sessionId) !== 'client' || !await owns(sessionId) || memberships.get(sessionId) !== 'client' || !socket.connected) { ack?.({ ok: false }); return; }
        if (action === 'start' && (await io.in(voiceRoom(sessionId, 'agent')).fetchSockets()).length === 0) { ack?.({ ok: false }); return; }
        if (memberships.get(sessionId) !== 'client' || !socket.connected) { ack?.({ ok: false }); return; }
        socket.to(voiceRoom(sessionId, 'agent')).emit('voice-relay:control', { sessionId, action }); ack?.({ ok: true });
    })().catch(() => ack?.({ ok: false })); });
    socket.on('disconnect', () => {
        const sessions = [...memberships.keys()]; memberships.clear();
        for (const id of sessions) void status(id).catch(() => {});
    });
}
