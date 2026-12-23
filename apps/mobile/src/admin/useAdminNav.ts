import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AdminStackParamList } from './types';

/** Navigation inside the admin area. */
export const useAdminNav = () => useNavigation<NativeStackNavigationProp<AdminStackParamList>>();
