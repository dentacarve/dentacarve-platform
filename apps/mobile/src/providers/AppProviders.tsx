import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '../lib/queryClient';
import { AuthProvider } from './AuthProvider';
import { AdminAuthProvider } from '../admin/AdminAuthProvider';
import { LocaleProfileSync } from '../i18n/LocaleProfileSync';
import { color } from '../theme';

/** Provider stack from the earlier app src/providers/AppProviders.tsx. */
export function AppProviders({ children }: PropsWithChildren) {
  return (
    <View style={styles.root}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <LocaleProfileSync />
            <AdminAuthProvider>{children}</AdminAuthProvider>
          </AuthProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: color.bg } });
