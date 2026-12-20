import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { FriendRecord } from '../types/game';

export function buildFriendshipId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export function subscribeFriendships(
  uid: string,
  onChange: (records: FriendRecord[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'friendships'),
    where('userIds', 'array-contains', uid),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as FriendRecord);
      onChange(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'friendships');
    }
  );
}

export async function sendFriendRequest(
  requesterId: string,
  requesterName: string,
  recipientId: string,
  recipientName: string,
  requesterAvatarId?: string,
  recipientAvatarId?: string
): Promise<void> {
  if (!requesterId || !recipientId || requesterId === recipientId) {
    throw new Error('Cannot send a friend request to yourself.');
  }

  const friendshipId = buildFriendshipId(requesterId, recipientId);
  const ref = doc(db, 'friendships', friendshipId);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    throw new Error('Friend request already exists.');
  }

  const userIds = [requesterId, recipientId].sort();
  try {
    const payload: Record<string, unknown> = {
      id: friendshipId,
      userIds,
      requesterId,
      recipientId,
      requesterName: requesterName.slice(0, 24),
      recipientName: recipientName.slice(0, 24),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (requesterAvatarId) payload.requesterAvatarId = requesterAvatarId.slice(0, 64);
    if (recipientAvatarId) payload.recipientAvatarId = recipientAvatarId.slice(0, 64);
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `friendships/${friendshipId}`);
  }
}

export async function acceptFriendRequest(friendshipId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'friendships', friendshipId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `friendships/${friendshipId}`);
  }
}

export async function removeOrDeclineFriend(friendshipId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'friendships', friendshipId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friendships/${friendshipId}`);
  }
}
