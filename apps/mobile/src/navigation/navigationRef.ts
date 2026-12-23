import { createNavigationContainerRef } from '@react-navigation/native';
import type { RootStackParamList } from './types';

/** Module-level ref (the earlier app src/navigation/navigationRef.ts) for push-tap routing. */
export const navigationRef = createNavigationContainerRef<RootStackParamList>();
