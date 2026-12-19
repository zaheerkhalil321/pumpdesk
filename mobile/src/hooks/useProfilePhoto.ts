import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './useAuth';

// Demo only: kept on the phone until the backend has a profile-photo bucket. One per operator, so the
// next person to sign in on this phone does not get someone else's face.
const STORAGE_KEY = '@pumpdesk/profile_photo';

async function readPhoto(key: string): Promise<string | null> {
  const saved = await AsyncStorage.getItem(key);
  if (saved) return saved;
  // Saved before photos had a name on them: it goes to whoever is signed in now.
  const older = await AsyncStorage.getItem(STORAGE_KEY);
  if (older) {
    await AsyncStorage.setItem(key, older);
    await AsyncStorage.removeItem(STORAGE_KEY);
  }
  return older;
}

export function useProfilePhoto() {
  const { operator } = useAuth();
  const key = operator ? `${STORAGE_KEY}/${operator.employeeId}` : null;
  const [photo, setPhoto] = useState<{ key: string; uri: string | null } | null>(null);

  useEffect(() => {
    if (!key) return;
    let current = true;
    readPhoto(key)
      .then((uri) => current && setPhoto({ key, uri }))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [key]);

  const savePhoto = useCallback(
    (uri: string | null) => {
      if (!key) return;
      setPhoto({ key, uri });
      const op = uri ? AsyncStorage.setItem(key, uri) : AsyncStorage.removeItem(key);
      op.catch(() => {});
    },
    [key]
  );

  return { photoUri: photo && photo.key === key ? photo.uri : null, savePhoto };
}
