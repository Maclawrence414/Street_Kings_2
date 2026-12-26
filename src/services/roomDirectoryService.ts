import { collection, deleteDoc, doc, getDocs, limit, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from '../firebase';
import { MultiplayerRoomState } from '../types/game';

/**
 * Mirrors real host-owned lobby metadata into Cloud Firestore `/rooms/{roomId}`
 * so room records persist in Firestore alongside the real-time WebSocket game server.
 * Best-effort: never blocks live WebSocket gameplay if Firestore is briefly unavailable.
 */
export async function syncRoomCreatedToFirestore(room: MultiplayerRoomState, hostName: string): Promise<void> {
  try {
    const cleanHost = (hostName || 'Host').slice(0, 24);
    const cleanName = (room.settings.name || 'Street Lobby').trim().slice(0, 48);
    await setDoc(doc(db, 'rooms', room.roomId), {
      roomId: room.roomId,
      code: room.code.toUpperCase(),
      name: cleanName.length >= 2 ? cleanName : 'Street Lobby',
      hostId: room.hostId,
      hostName: cleanHost,
      visibility: room.settings.visibility,
      mode: room.settings.mode,
      environmentId: room.settings.environmentId,
      laps: room.settings.laps,
      maxPlayers: room.settings.maxPlayers,
      status: room.status,
      participantIds: room.participants.map((p) => p.uid),
      invitedUids: room.invitedUids || [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking best-effort mirror
  }
}

export async function syncRoomUpdateToFirestore(
  room: MultiplayerRoomState,
  currentUid: string
): Promise<void> {
  try {
    const ref = doc(db, 'rooms', room.roomId);
    const isHost = room.hostId === currentUid;
    if (isHost) {
      await updateDoc(ref, {
        status: room.status,
        participantIds: room.participants.map((p) => p.uid),
        invitedUids: room.invitedUids || [],
        laps: room.settings.laps,
        environmentId: room.settings.environmentId,
        updatedAt: serverTimestamp(),
      });
    } else if (room.status !== 'finished') {
      await updateDoc(ref, {
        participantIds: room.participants.map((p) => p.uid),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking best-effort mirror
  }
}

export async function deleteRoomFromFirestore(roomId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'rooms', roomId));
  } catch {
    // Non-blocking best-effort cleanup
  }
}

export async function fetchFirestorePublicRoomCount(): Promise<number> {
  try {
    const q = query(
      collection(db, 'rooms'),
      where('visibility', '==', 'public'),
      where('status', '==', 'waiting'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.size;
  } catch {
    return 0;
  }
}
